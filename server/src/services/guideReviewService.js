'use strict'

const { Op } = require('sequelize')
const { createPagination } = require('../utils/pagination')
const {
  PUBLIC_PROFILE_QUERY_ATTRIBUTES,
  toPublicProfile,
} = require('../utils/safeUser')
const { OFFICIAL_SYSTEM_USERNAME } = require('../utils/safeMessage')
const { SYSTEM_USER_EMAIL } = require('./welcomeMessageService')
const { getBlockedUserIds, isBlockedBetween } = require('./blockService')

class GuideReviewError extends Error {
  constructor(message, { status = 400, code = 'GUIDE_REVIEW_ERROR' } = {}) {
    super(message)
    this.name = this.constructor.name
    this.status = status
    this.code = code
    this.expose = true
  }
}

class GuideNotVerifiedError extends GuideReviewError {
  constructor(message = 'Verified tour guide not found.') {
    super(message, { status: 404, code: 'GUIDE_NOT_FOUND' })
  }
}

class GuideReviewNotFoundError extends GuideReviewError {
  constructor(message = 'Tour guide review not found.') {
    super(message, { status: 404, code: 'GUIDE_REVIEW_NOT_FOUND' })
  }
}

class SelfGuideReviewError extends GuideReviewError {
  constructor(message = 'You cannot review your own tour guide profile.') {
    super(message, { status: 403, code: 'GUIDE_SELF_REVIEW_FORBIDDEN' })
  }
}

class GuideReviewForbiddenError extends GuideReviewError {
  constructor(message = 'You cannot review this tour guide.') {
    super(message, { status: 403, code: 'GUIDE_REVIEW_FORBIDDEN' })
  }
}

const roundOneDecimal = (sum, count) => {
  if (!count || count <= 0) return null
  return Math.round((sum / count) * 10) / 10
}

const serializeGuideReview = (row, fallbackReviewer = null) => {
  if (!row) return null
  const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row
  const reviewerSource = plain.reviewer || fallbackReviewer || null
  if (reviewerSource && reviewerSource.status && reviewerSource.status !== 'active') {
    return null
  }
  return {
    id: plain.id,
    guideUserId: plain.guideUserId,
    rating: Number(plain.rating),
    tripLocation: plain.tripLocation ?? null,
    comment: plain.comment ?? null,
    createdAt: plain.createdAt,
    updatedAt: plain.updatedAt,
    reviewer: reviewerSource ? toPublicProfile(reviewerSource) : null,
  }
}

const getGuideRatingSummaries = async (
  guideUserIds,
  { TourGuideReview, User, excludeReviewerIds = null } = {},
) => {
  const resultMap = new Map()
  const uniqueIds = [...new Set((guideUserIds || []).filter(Boolean))]
  for (const id of uniqueIds) {
    resultMap.set(id, { averageRating: null, reviewCount: 0 })
  }

  if (uniqueIds.length === 0) return resultMap

  const reviewModel =
    TourGuideReview !== undefined
      ? TourGuideReview
      : require('../models').TourGuideReview
  const userModel =
    User !== undefined ? User : TourGuideReview ? null : require('../models').User

  if (!reviewModel || typeof reviewModel.findAll !== 'function') {
    return resultMap
  }

  const where = {
    guideUserId: { [Op.in]: uniqueIds },
  }
  if (excludeReviewerIds && excludeReviewerIds.size > 0) {
    where.reviewerId = { [Op.notIn]: [...excludeReviewerIds] }
  }

  const include =
    userModel && reviewModel.associations?.reviewer
      ? [
          {
            model: userModel,
            as: 'reviewer',
            attributes: ['id', 'status'],
            where: { status: 'active' },
            required: true,
          },
        ]
      : []

  const rows = await reviewModel.findAll({
    where,
    attributes: ['guideUserId', 'reviewerId', 'rating'],
    ...(include.length > 0 ? { include } : {}),
  })

  const buckets = new Map()
  for (const row of rows || []) {
    const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row
    if (!plain || !plain.guideUserId) continue
    if (plain.reviewer && plain.reviewer.status && plain.reviewer.status !== 'active') {
      continue
    }
    if (excludeReviewerIds && plain.reviewerId && excludeReviewerIds.has(plain.reviewerId)) {
      continue
    }
    const ratingNum = Number(plain.rating)
    if (!Number.isFinite(ratingNum) || ratingNum < 1 || ratingNum > 5) continue
    const bucket = buckets.get(plain.guideUserId) || { sum: 0, count: 0 }
    bucket.sum += ratingNum
    bucket.count += 1
    buckets.set(plain.guideUserId, bucket)
  }

  for (const [id, bucket] of buckets.entries()) {
    resultMap.set(id, {
      averageRating: roundOneDecimal(bucket.sum, bucket.count),
      reviewCount: bucket.count,
    })
  }

  return resultMap
}

const getGuideRatingSummary = async (guideUserId, options = {}) => {
  const map = await getGuideRatingSummaries([guideUserId], options)
  return map.get(guideUserId) || { averageRating: null, reviewCount: 0 }
}

const createGuideReviewService = ({
  TourGuideReview,
  TourGuideProfile,
  User,
  UserBlock,
} = {}) => {
  const modelsProvided = Boolean(TourGuideReview || TourGuideProfile || User)
  const loadModel = (name) => (modelsProvided ? null : require('../models')[name])

  const reviewModel = TourGuideReview || loadModel('TourGuideReview')
  const guideProfileModel =
    TourGuideProfile !== undefined ? TourGuideProfile : loadModel('TourGuideProfile')
  const userModel = User || loadModel('User')
  const userBlockModel =
    UserBlock !== undefined ? UserBlock : loadModel('UserBlock')

  const buildReviewerInclude = () => {
    if (!userModel) return []
    const nested = []
    if (guideProfileModel && userModel.associations?.tourGuideProfile) {
      nested.push({
        model: guideProfileModel,
        as: 'tourGuideProfile',
        attributes: ['verificationStatus'],
        required: false,
      })
    }
    return [
      {
        model: userModel,
        as: 'reviewer',
        attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES, 'status'],
        where: { status: 'active' },
        required: true,
        ...(nested.length > 0 ? { include: nested } : {}),
      },
    ]
  }

  const assertVerifiedGuide = async (guideUserId) => {
    const [guideUser, guideProfile] = await Promise.all([
      userModel.findOne({
        where: { id: guideUserId, status: 'active' },
        attributes: ['id', 'status', 'username', 'email'],
      }),
      guideProfileModel.findOne({
        where: { userId: guideUserId, verificationStatus: 'verified' },
        attributes: ['id', 'userId', 'verificationStatus'],
      }),
    ])

    if (
      !guideUser ||
      guideUser.status !== 'active' ||
      guideUser.username === OFFICIAL_SYSTEM_USERNAME ||
      guideUser.email === SYSTEM_USER_EMAIL ||
      !guideProfile ||
      guideProfile.verificationStatus !== 'verified'
    ) {
      throw new GuideNotVerifiedError()
    }

    return { guideUser, guideProfile }
  }

  const loadReviewerProfile = async (reviewerId) => {
    if (!userModel || !reviewerId) return null
    const nested =
      guideProfileModel && userModel.associations?.tourGuideProfile
        ? [
            {
              model: guideProfileModel,
              as: 'tourGuideProfile',
              attributes: ['verificationStatus'],
              required: false,
            },
          ]
        : []
    return userModel.findOne({
      where: { id: reviewerId, status: 'active' },
      attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES, 'status'],
      ...(nested.length > 0 ? { include: nested } : {}),
    })
  }

  const listGuideReviews = async (
    guideUserId,
    { page = 1, limit = 20 } = {},
    viewerUserId = null,
  ) => {
    await assertVerifiedGuide(guideUserId)

    if (
      viewerUserId &&
      viewerUserId !== guideUserId &&
      (await isBlockedBetween(viewerUserId, guideUserId, { UserBlock: userBlockModel }))
    ) {
      throw new GuideNotVerifiedError()
    }

    const blockedIds = viewerUserId
      ? await getBlockedUserIds(viewerUserId, { UserBlock: userBlockModel })
      : new Set()

    const where = { guideUserId }
    if (blockedIds.size > 0) {
      where.reviewerId = { [Op.notIn]: [...blockedIds] }
    }

    const reviewerInclude = buildReviewerInclude()
    const [summary, pageResult, myReviewRow] = await Promise.all([
      getGuideRatingSummary(guideUserId, {
        TourGuideReview: reviewModel,
        User: userModel,
        excludeReviewerIds: blockedIds,
      }),
      reviewModel.findAndCountAll({
        where,
        include: reviewerInclude,
        order: [
          ['createdAt', 'DESC'],
          ['id', 'DESC'],
        ],
        limit,
        offset: (page - 1) * limit,
        distinct: true,
      }),
      viewerUserId && viewerUserId !== guideUserId
        ? reviewModel.findOne({
            where: { guideUserId, reviewerId: viewerUserId },
            include: reviewerInclude,
          })
        : Promise.resolve(null),
    ])

    const visibleRows = (pageResult?.rows || [])
      .filter((row) => {
        const reviewerId = row?.reviewerId || row?.reviewer?.id
        if (reviewerId && blockedIds.has(reviewerId)) return false
        if (row?.reviewer && row.reviewer.status && row.reviewer.status !== 'active') {
          return false
        }
        return true
      })
      .map((row) => serializeGuideReview(row))
      .filter(Boolean)

    const myReview = myReviewRow ? serializeGuideReview(myReviewRow) : null

    return {
      reviews: visibleRows,
      pagination: createPagination({
        page,
        limit,
        total: Number(pageResult?.count) || 0,
      }),
      averageRating: summary.averageRating,
      reviewCount: summary.reviewCount,
      myReview,
    }
  }

  const upsertGuideReview = async (
    guideUserId,
    reviewerId,
    { rating, tripLocation = null, comment = null },
  ) => {
    if (guideUserId === reviewerId) {
      throw new SelfGuideReviewError()
    }

    await assertVerifiedGuide(guideUserId)

    if (await isBlockedBetween(reviewerId, guideUserId, { UserBlock: userBlockModel })) {
      throw new GuideReviewForbiddenError()
    }

    let reviewRow = await reviewModel.findOne({
      where: { guideUserId, reviewerId },
    })

    let created = false
    if (reviewRow) {
      reviewRow.rating = rating
      reviewRow.tripLocation = tripLocation
      reviewRow.comment = comment
      if (typeof reviewRow.save === 'function') {
        await reviewRow.save()
      } else if (typeof reviewRow.update === 'function') {
        await reviewRow.update({ rating, tripLocation, comment })
      }
    } else {
      try {
        reviewRow = await reviewModel.create({
          guideUserId,
          reviewerId,
          rating,
          tripLocation,
          comment,
        })
        created = true
      } catch (err) {
        if (err && err.name === 'SequelizeUniqueConstraintError') {
          reviewRow = await reviewModel.findOne({
            where: { guideUserId, reviewerId },
          })
          if (reviewRow) {
            reviewRow.rating = rating
            reviewRow.tripLocation = tripLocation
            reviewRow.comment = comment
            if (typeof reviewRow.save === 'function') {
              await reviewRow.save()
            } else if (typeof reviewRow.update === 'function') {
              await reviewRow.update({ rating, tripLocation, comment })
            }
          } else {
            throw err
          }
        } else {
          throw err
        }
      }
    }

    const [reviewerProfile, summary] = await Promise.all([
      loadReviewerProfile(reviewerId),
      getGuideRatingSummary(guideUserId, {
        TourGuideReview: reviewModel,
        User: userModel,
      }),
    ])

    return {
      review: serializeGuideReview(reviewRow, reviewerProfile),
      averageRating: summary.averageRating,
      reviewCount: summary.reviewCount,
      created,
    }
  }

  const deleteMyGuideReview = async (guideUserId, reviewerId) => {
    await assertVerifiedGuide(guideUserId)

    const existing = await reviewModel.findOne({
      where: { guideUserId, reviewerId },
    })

    if (!existing) {
      throw new GuideReviewNotFoundError()
    }

    await existing.destroy()

    const summary = await getGuideRatingSummary(guideUserId, {
      TourGuideReview: reviewModel,
      User: userModel,
    })

    return {
      deleted: true,
      averageRating: summary.averageRating,
      reviewCount: summary.reviewCount,
    }
  }

  return {
    listGuideReviews,
    upsertGuideReview,
    deleteMyGuideReview,
  }
}

const guideReviewService = createGuideReviewService()

module.exports = {
  GuideNotVerifiedError,
  GuideReviewError,
  GuideReviewForbiddenError,
  GuideReviewNotFoundError,
  SelfGuideReviewError,
  createGuideReviewService,
  getGuideRatingSummaries,
  getGuideRatingSummary,
  guideReviewService,
  serializeGuideReview,
}
