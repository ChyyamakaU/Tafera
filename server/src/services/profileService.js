'use strict'

const { Op } = require('sequelize')
const { ProfileNotFoundError } = require('../utils/profileErrors')
const { ValidationError } = require('../utils/authErrors')
const {
  getCapitalForState,
  getStateCapitalMismatch,
  normalizeStateName,
} = require('../constants/nigeriaStates')
const {
  PUBLIC_PROFILE_FIELDS,
  PUBLIC_PROFILE_QUERY_ATTRIBUTES,
  resolveIsOnline,
  toPublicProfile,
} = require('../utils/safeUser')
const { OFFICIAL_SYSTEM_USERNAME } = require('../utils/safeMessage')
const { SYSTEM_USER_EMAIL } = require('./welcomeMessageService')
const { touchUserPresence } = require('../utils/presenceTracker')
const { getBlockedUserIds, isBlockedBetween } = require('./blockService')
const { getGuideRatingSummary } = require('./guideReviewService')

const createProfileService = ({
  User,
  TourGuideProfile,
  Follow,
  UserBlock,
  TourGuideReview,
} = {}) => {
  const userModel = User || require('../models').User
  const tourGuideModel =
    TourGuideProfile !== undefined
      ? TourGuideProfile
      : User
        ? null
        : require('../models').TourGuideProfile
  const followModel =
    Follow !== undefined
      ? Follow
      : User
        ? null
        : require('../models').Follow
  const userBlockModel =
    UserBlock !== undefined
      ? UserBlock
      : User
        ? null
        : require('../models').UserBlock
  const tourGuideReviewModel =
    TourGuideReview !== undefined
      ? TourGuideReview
      : User
        ? null
        : require('../models').TourGuideReview

  const getPublicProfile = async (userId, viewerUserId = null) => {
    if (
      viewerUserId &&
      viewerUserId !== userId &&
      (await isBlockedBetween(viewerUserId, userId, { UserBlock: userBlockModel }))
    ) {
      throw new ProfileNotFoundError()
    }

    // Suspended accounts are treated as missing so public lookups cannot be
    // used to enumerate moderation state.
    const include =
      tourGuideModel && userModel.associations?.tourGuideProfile
        ? [
            {
              model: tourGuideModel,
              as: 'tourGuideProfile',
              attributes: ['verificationStatus'],
              required: false,
            },
          ]
        : []

    const user = await userModel.findOne({
      where: { id: userId, status: 'active' },
      attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES],
      ...(include.length > 0 ? { include } : {}),
    })

    if (
      !user ||
      user.username === OFFICIAL_SYSTEM_USERNAME ||
      user.email === SYSTEM_USER_EMAIL
    ) {
      throw new ProfileNotFoundError()
    }

    const publicProfile = toPublicProfile(user)
    if (publicProfile?.isVerifiedTourGuide && tourGuideReviewModel) {
      publicProfile.guideRating = await getGuideRatingSummary(user.id, {
        TourGuideReview: tourGuideReviewModel,
        User: userModel,
      })
    }

    return publicProfile
  }

  const discoverTravellers = async ({ viewerUserId = null, limit = 20 } = {}) => {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 50)
    const excludedIds = new Set()
    if (viewerUserId) {
      excludedIds.add(viewerUserId)
      const [followRows, blockedIds] = await Promise.all([
        followModel && typeof followModel.findAll === 'function'
          ? followModel.findAll({
              where: { followerId: viewerUserId },
              attributes: ['followingId'],
              raw: true,
            })
          : Promise.resolve([]),
        getBlockedUserIds(viewerUserId, { UserBlock: userBlockModel }),
      ])
      for (const row of followRows || []) {
        if (row?.followingId) excludedIds.add(row.followingId)
      }
      for (const blockedId of blockedIds) {
        excludedIds.add(blockedId)
      }
    }

    const where = {
      status: 'active',
      username: {
        [Op.or]: [{ [Op.is]: null }, { [Op.ne]: OFFICIAL_SYSTEM_USERNAME }],
      },
      email: { [Op.ne]: SYSTEM_USER_EMAIL },
    }
    if (excludedIds.size > 0) {
      where.id = { [Op.notIn]: [...excludedIds] }
    }

    const include = tourGuideModel
      ? [
          {
            model: tourGuideModel,
            as: 'tourGuideProfile',
            attributes: ['verificationStatus'],
            required: false,
          },
        ]
      : []

    const rows = await userModel.findAll({
      where,
      attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES],
      include,
      order: [['createdAt', 'DESC']],
      limit: safeLimit,
    })

    return rows
      .filter(
        (row) =>
          row &&
          (!row.status || row.status === 'active') &&
          !excludedIds.has(row.id) &&
          row.username !== OFFICIAL_SYSTEM_USERNAME &&
          row.email !== SYSTEM_USER_EMAIL,
      )
      .map((row) => toPublicProfile(row))
      .sort(
        (a, b) =>
          Number(Boolean(b.isVerifiedTourGuide)) -
            Number(Boolean(a.isVerifiedTourGuide)) ||
          Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline)),
      )
      .slice(0, safeLimit)
  }

  const getOnboardingSuggestions = async ({ viewerUserId = null, limit = 10 } = {}) => {
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 10)
    return discoverTravellers({ viewerUserId, limit: safeLimit })
  }

  const completeOnboarding = async (user) => {
    if (!user) throw new ProfileNotFoundError()
    if (user.onboardingCompleted !== true) {
      await user.update({ onboardingCompleted: true })
    }
    return user
  }

  const touchPresence = async (user) => {
    const nowMs = Date.now()
    await touchUserPresence({ user, userModel, force: true, nowMs })
    const source =
      typeof user?.get === 'function' ? user.get({ plain: true }) : { ...user }
    return {
      isOnline: resolveIsOnline({ ...source, lastActiveAt: new Date(nowMs) }, nowMs),
    }
  }

  // Authentication middleware is authoritative for the current account ID.
  // Resolve by that ID when a controller needs the model instance but a
  // middleware/test adapter has not attached req.user.
  const getUserById = async (userId) => {
    const user = await userModel.findByPk(userId)
    if (!user) throw new ProfileNotFoundError()
    return user
  }

  const updateOwnProfile = async (user, input) => {
    // The validator has already stripped every field outside the profile
    // allowlist. Never spread req.body into update().
    const updates = { ...input }
    const prevState = normalizeStateName(user?.state)

    if (updates.state !== undefined && updates.state !== null) {
      const canonical = normalizeStateName(updates.state)
      if (!canonical) {
        throw new ValidationError([
          {
            field: 'state',
            message: 'Select a valid Nigerian state or Federal Capital Territory.',
          },
        ])
      }
      updates.state = canonical
    }

    const nextState =
      updates.state !== undefined ? updates.state : prevState

    if (
      updates.city !== undefined &&
      typeof updates.city === 'string' &&
      nextState
    ) {
      const mismatch = getStateCapitalMismatch(nextState, updates.city)
      if (mismatch) {
        throw new ValidationError([
          { field: 'city', message: mismatch.message },
        ])
      }
    }

    if (
      updates.state !== undefined &&
      nextState &&
      nextState !== prevState &&
      updates.city === undefined
    ) {
      updates.city = getCapitalForState(nextState)
    }

    try {
      await user.update(updates)
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError') {
        throw new ValidationError([{ field: 'username', message: 'That username is already in use.' }])
      }
      throw error
    }

    return user
  }

  return {
    getPublicProfile,
    discoverTravellers,
    getOnboardingSuggestions,
    completeOnboarding,
    touchPresence,
    getUserById,
    updateOwnProfile,
  }
}

const profileService = createProfileService()

module.exports = {
  createProfileService,
  profileService,
}
