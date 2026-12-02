'use strict'

const { Op } = require('sequelize')
const {
  PUBLIC_PROFILE_QUERY_ATTRIBUTES,
  resolveIsOnline,
  toPublicProfile,
} = require('../utils/safeUser')
const { PUBLIC_POST_FIELDS, toPost } = require('../utils/safePost')
const { PUBLIC_DESTINATION_FIELDS } = require('../utils/safeDestination')
const { toPublicTourGuide } = require('../utils/safeTourGuide')
const { OFFICIAL_SYSTEM_USERNAME } = require('../utils/safeMessage')
const { SYSTEM_USER_EMAIL } = require('./welcomeMessageService')
const { getBlockedUserIds } = require('./blockService')
const { getGuideRatingSummaries } = require('./guideReviewService')

const escapeLikePattern = (value) =>
  String(value).replace(/[\\%_]/g, (ch) => `\\${ch}`)

const getLikeOperator = (model) => {
  const dialect =
    typeof model?.sequelize?.getDialect === 'function'
      ? model.sequelize.getDialect()
      : 'postgres'
  return dialect === 'sqlite' ? Op.like : Op.iLike
}

const isNonSystemActiveUser = (user) => {
  if (!user) return false
  if (user.status && user.status !== 'active') return false
  if (user.username === OFFICIAL_SYSTEM_USERNAME) return false
  if (user.email === SYSTEM_USER_EMAIL) return false
  return true
}

const includesIgnoreCase = (value, needle) =>
  typeof value === 'string' && value.toLowerCase().includes(needle)

const createSearchService = ({
  User,
  Post,
  PostLike,
  SavedPost,
  PostImage,
  Destination,
  DestinationImage,
  Follow,
  UserBlock,
  TourGuideProfile,
  TourGuideReview,
} = {}) => {
  const modelsProvided = Boolean(User || Post || TourGuideProfile)
  const loadModel = (name) => (modelsProvided ? null : require('../models')[name])

  const userModel = User || loadModel('User')
  const postModel = Post || loadModel('Post')
  const postLikeModel = PostLike !== undefined ? PostLike : loadModel('PostLike')
  const savedPostModel = SavedPost !== undefined ? SavedPost : loadModel('SavedPost')
  const postImageModel = PostImage !== undefined ? PostImage : loadModel('PostImage')
  const destinationModel = Destination !== undefined ? Destination : loadModel('Destination')
  const destinationImageModel =
    DestinationImage !== undefined ? DestinationImage : loadModel('DestinationImage')
  const followModel = Follow !== undefined ? Follow : loadModel('Follow')
  const userBlockModel = UserBlock !== undefined ? UserBlock : loadModel('UserBlock')
  const tourGuideModel =
    TourGuideProfile !== undefined ? TourGuideProfile : loadModel('TourGuideProfile')
  const tourGuideReviewModel =
    TourGuideReview !== undefined ? TourGuideReview : loadModel('TourGuideReview')

  const activeNonSystemUserWhere = {
    status: 'active',
    username: {
      [Op.or]: [{ [Op.is]: null }, { [Op.ne]: OFFICIAL_SYSTEM_USERNAME }],
    },
    email: { [Op.ne]: SYSTEM_USER_EMAIL },
  }

  const getFollowedUserIds = async (viewerUserId) => {
    if (!viewerUserId || !followModel || typeof followModel.findAll !== 'function') {
      return new Set()
    }
    const rows = await followModel.findAll({
      where: { followerId: viewerUserId },
      attributes: ['followingId'],
      raw: true,
    })
    return new Set((rows || []).map((row) => row?.followingId).filter(Boolean))
  }

  const getPopularDestinations = async ({ limit = 10 } = {}) => {
    if (!postModel || typeof postModel.findAll !== 'function') {
      return []
    }
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 20)
    const seq = postModel.sequelize

    const authorInclude = userModel
      ? [
          {
            model: userModel,
            as: 'author',
            attributes: [],
            where: activeNonSystemUserWhere,
            required: true,
          },
        ]
      : []

    if (seq && typeof seq.fn === 'function' && typeof seq.col === 'function') {
      const countExpr = seq.fn('COUNT', seq.col('Post.id'))
      const rows = await postModel.findAll({
        where: {
          location: {
            [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }],
          },
        },
        attributes: ['location', [countExpr, 'postCount']],
        include: authorInclude,
        group: ['Post.location'],
        order: [
          [countExpr, 'DESC'],
          ['location', 'ASC'],
        ],
        limit: safeLimit,
        raw: true,
      })

      return (rows || [])
        .map((row) => ({
          location: typeof row.location === 'string' ? row.location.trim() : '',
          postCount: Number(row.postCount) || 0,
        }))
        .filter((item) => item.location.length > 0 && item.postCount > 0)
        .slice(0, safeLimit)
    }

    // Fallback aggregation for lightweight unit-test mocks without a live Sequelize instance.
    const rows = await postModel.findAll({
      where: {
        location: {
          [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }],
        },
      },
      attributes: ['id', 'location'],
      include: authorInclude,
    })

    const counts = new Map()
    for (const row of rows || []) {
      if (row?.author && !isNonSystemActiveUser(row.author)) continue
      const loc = typeof row?.location === 'string' ? row.location.trim() : ''
      if (!loc) continue
      const key = loc.toLowerCase()
      const existing = counts.get(key)
      if (existing) {
        existing.postCount += 1
      } else {
        counts.set(key, { location: loc, postCount: 1 })
      }
    }

    return [...counts.values()]
      .sort((a, b) => b.postCount - a.postCount || a.location.localeCompare(b.location))
      .slice(0, safeLimit)
  }

  const searchTravellers = async ({ query, limit, viewerUserId, followedIds, blockedIds = new Set() }) => {
    if (!userModel || typeof userModel.findAll !== 'function') return []

    const likeOp = getLikeOperator(userModel)
    const pattern = `%${escapeLikePattern(query)}%`
    const needle = query.toLowerCase()

    const excludedUserIds = new Set(blockedIds)
    if (viewerUserId) excludedUserIds.add(viewerUserId)

    const where = {
      ...activeNonSystemUserWhere,
      [Op.or]: [
        { fullName: { [likeOp]: pattern } },
        { username: { [likeOp]: pattern } },
        { bio: { [likeOp]: pattern } },
        { city: { [likeOp]: pattern } },
        { state: { [likeOp]: pattern } },
      ],
    }

    if (excludedUserIds.size > 0) {
      where.id = { [Op.notIn]: [...excludedUserIds] }
    }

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

    const rows = await userModel.findAll({
      where,
      attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES, 'status', 'email'],
      include,
      order: [['createdAt', 'DESC']],
      limit: Math.min(limit * 2, 50),
    })

    return (rows || [])
      .filter((row) => {
        if (!isNonSystemActiveUser(row)) return false
        if (excludedUserIds.has(row.id)) return false
        return (
          includesIgnoreCase(row.fullName, needle) ||
          includesIgnoreCase(row.username, needle) ||
          includesIgnoreCase(row.bio, needle) ||
          includesIgnoreCase(row.city, needle) ||
          includesIgnoreCase(row.state, needle)
        )
      })
      .map((row) => ({
        ...toPublicProfile(row),
        isFollowing: followedIds.has(row.id),
      }))
      .sort((a, b) => {
        const aExact =
          a.fullName?.toLowerCase().startsWith(needle) ||
          a.username?.toLowerCase().startsWith(needle)
        const bExact =
          b.fullName?.toLowerCase().startsWith(needle) ||
          b.username?.toLowerCase().startsWith(needle)
        if (aExact !== bExact) return Number(bExact) - Number(aExact)
        return Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline))
      })
      .slice(0, limit)
  }

  const enrichPostEngagement = async (posts, viewerUserId) => {
    if (!posts.length) return []
    const postIds = posts.map((post) => post.id)

    const likeCountsPromise = postLikeModel && typeof postLikeModel.findAll === 'function'
      ? postLikeModel.sequelize
        ? postLikeModel.findAll({
            where: { postId: { [Op.in]: postIds } },
            attributes: [
              'postId',
              [
                postLikeModel.sequelize.fn('COUNT', postLikeModel.sequelize.col('id')),
                'count',
              ],
            ],
            group: ['postId'],
            raw: true,
          })
        : postLikeModel.findAll({
            where: { postId: { [Op.in]: postIds } },
            attributes: ['postId'],
            raw: true,
          })
      : Promise.resolve([])

    const viewerLikesPromise =
      viewerUserId && postLikeModel && typeof postLikeModel.findAll === 'function'
        ? postLikeModel.findAll({
            where: { userId: viewerUserId, postId: { [Op.in]: postIds } },
            attributes: ['postId'],
            raw: true,
          })
        : Promise.resolve([])

    const viewerSavesPromise =
      viewerUserId && savedPostModel && typeof savedPostModel.findAll === 'function'
        ? savedPostModel.findAll({
            where: { userId: viewerUserId, postId: { [Op.in]: postIds } },
            attributes: ['postId'],
            raw: true,
          })
        : Promise.resolve([])

    const [likeCountRows, viewerLikeRows, viewerSaveRows] = await Promise.all([
      likeCountsPromise,
      viewerLikesPromise,
      viewerSavesPromise,
    ])

    const likeCountByPostId = new Map()
    for (const row of likeCountRows || []) {
      const id = row?.postId
      if (!id) continue
      if (row.count !== undefined) {
        likeCountByPostId.set(id, Number(row.count) || 0)
      } else {
        likeCountByPostId.set(id, (likeCountByPostId.get(id) || 0) + 1)
      }
    }

    const likedIds = new Set((viewerLikeRows || []).map((r) => r?.postId).filter(Boolean))
    const savedIds = new Set((viewerSaveRows || []).map((r) => r?.postId).filter(Boolean))

    return posts.map((post) => ({
      ...post,
      likeCount: likeCountByPostId.get(post.id) ?? post.likeCount,
      isLiked: likedIds.has(post.id),
      isSaved: savedIds.has(post.id),
    }))
  }

  const searchPosts = async ({ query, limit, viewerUserId, blockedIds = new Set() }) => {
    if (!postModel || typeof postModel.findAll !== 'function') return []

    const likeOp = getLikeOperator(postModel)
    const pattern = `%${escapeLikePattern(query)}%`
    const needle = query.toLowerCase()

    const authorTourGuideInclude =
      tourGuideModel && userModel?.associations?.tourGuideProfile
        ? [
            {
              model: tourGuideModel,
              as: 'tourGuideProfile',
              attributes: ['verificationStatus'],
              required: false,
            },
          ]
        : []

    const include = []
    if (userModel) {
      include.push({
        model: userModel,
        as: 'author',
        attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES, 'status'],
        where: activeNonSystemUserWhere,
        required: true,
        ...(authorTourGuideInclude.length > 0 ? { include: authorTourGuideInclude } : {}),
      })
    }
    if (destinationModel) {
      const destInclude = {
        model: destinationModel,
        as: 'destination',
        attributes: [...PUBLIC_DESTINATION_FIELDS, 'status'],
        required: false,
      }
      if (destinationImageModel) {
        destInclude.include = [
          {
            model: destinationImageModel,
            as: 'images',
            attributes: ['id', 'imageUrl', 'altText', 'displayOrder', 'isCover'],
            required: false,
            separate: true,
            order: [
              ['displayOrder', 'ASC'],
              ['id', 'ASC'],
            ],
          },
        ]
      }
      include.push(destInclude)
    }
    if (postImageModel && postModel.associations?.images) {
      include.push({
        model: postImageModel,
        as: 'images',
        attributes: ['id', 'imageUrl', 'altText', 'displayOrder'],
        required: false,
        separate: true,
        order: [
          ['displayOrder', 'ASC'],
          ['id', 'ASC'],
        ],
      })
    }

    const postWhere = {
      [Op.or]: [
        { location: { [likeOp]: pattern } },
        { content: { [likeOp]: pattern } },
      ],
    }
    if (blockedIds.size > 0) {
      postWhere.userId = { [Op.notIn]: [...blockedIds] }
    }

    const rows = await postModel.findAll({
      where: postWhere,
      attributes: [...PUBLIC_POST_FIELDS],
      include,
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: Math.min(limit * 2, 50),
    })

    const matched = (rows || [])
      .filter((row) => {
        if (!row) return false
        if (row.author && !isNonSystemActiveUser(row.author)) return false
        const authorId = row.author?.id || row.userId
        if (authorId && blockedIds.has(authorId)) return false
        return (
          includesIgnoreCase(row.location, needle) ||
          includesIgnoreCase(row.content, needle)
        )
      })
      .map((row) => toPost(row))
      .filter(Boolean)
      .sort((a, b) => {
        const aLoc = (a.location || '').toLowerCase()
        const bLoc = (b.location || '').toLowerCase()
        const aScore = aLoc === needle ? 2 : aLoc.includes(needle) ? 1 : 0
        const bScore = bLoc === needle ? 2 : bLoc.includes(needle) ? 1 : 0
        if (aScore !== bScore) return bScore - aScore
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
      .slice(0, limit)

    return enrichPostEngagement(matched, viewerUserId)
  }

  const searchGuides = async ({ query, limit, blockedIds = new Set() }) => {
    if (!tourGuideModel || typeof tourGuideModel.findAll !== 'function') return []

    const likeOp = getLikeOperator(tourGuideModel)
    const pattern = `%${escapeLikePattern(query)}%`
    const needle = query.toLowerCase()
    const seq = tourGuideModel.sequelize

    const orConditions = [
      { city: { [likeOp]: pattern } },
      { state: { [likeOp]: pattern } },
      { bio: { [likeOp]: pattern } },
      { '$user.full_name$': { [likeOp]: pattern } },
      { '$user.username$': { [likeOp]: pattern } },
    ]

    if (seq && typeof seq.where === 'function' && typeof seq.cast === 'function' && typeof seq.col === 'function') {
      orConditions.push(
        seq.where(seq.cast(seq.col('TourGuideProfile.specialties'), 'TEXT'), {
          [likeOp]: pattern,
        }),
        seq.where(seq.cast(seq.col('TourGuideProfile.languages'), 'TEXT'), {
          [likeOp]: pattern,
        }),
      )
    }

    const include = userModel
      ? [
          {
            model: userModel,
            as: 'user',
            where: activeNonSystemUserWhere,
            attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES, 'status'],
            required: true,
          },
        ]
      : []

    const guideWhere = {
      verificationStatus: 'verified',
      [Op.or]: orConditions,
    }
    if (blockedIds.size > 0) {
      guideWhere.userId = { [Op.notIn]: [...blockedIds] }
    }

    const rows = await tourGuideModel.findAll({
      where: guideWhere,
      include,
      order: [
        ['verifiedAt', 'DESC'],
        ['createdAt', 'DESC'],
      ],
      limit: Math.min(limit * 2, 50),
      subQuery: false,
    })

    const matchedGuides = (rows || [])
      .filter((row) => {
        if (!row || row.verificationStatus !== 'verified') return false
        if (row.user && !isNonSystemActiveUser(row.user)) return false
        const guideUserId = row.userId || row.user?.id
        if (guideUserId && blockedIds.has(guideUserId)) return false
        const specialties = Array.isArray(row.specialties) ? row.specialties : []
        const languages = Array.isArray(row.languages) ? row.languages : []
        return (
          includesIgnoreCase(row.city, needle) ||
          includesIgnoreCase(row.state, needle) ||
          includesIgnoreCase(row.bio, needle) ||
          includesIgnoreCase(row.user?.fullName, needle) ||
          includesIgnoreCase(row.user?.username, needle) ||
          specialties.some((item) => includesIgnoreCase(item, needle)) ||
          languages.some((item) => includesIgnoreCase(item, needle))
        )
      })
      .map((row) => {
        const serialized = toPublicTourGuide(row)
        if (!serialized) return null
        if (serialized.user) {
          serialized.user = {
            ...serialized.user,
            isOnline: resolveIsOnline(row.user),
          }
        }
        return serialized
      })
      .filter(Boolean)
      .slice(0, limit)

    if (matchedGuides.length > 0 && tourGuideReviewModel) {
      const ratingMap = await getGuideRatingSummaries(
        matchedGuides.map((g) => g.userId),
        { TourGuideReview: tourGuideReviewModel, User: userModel },
      )
      for (const guide of matchedGuides) {
        const summary = ratingMap.get(guide.userId) || {
          averageRating: null,
          reviewCount: 0,
        }
        guide.guideRating = summary
        guide.averageRating = summary.averageRating
        guide.reviewCount = summary.reviewCount
      }
    }

    return matchedGuides
  }

  const search = async ({ q = '', type = 'all', limit = 10, viewerUserId = null } = {}) => {
    const query = String(q || '').trim()
    const safeType = ['all', 'travellers', 'posts', 'guides'].includes(type) ? type : 'all'
    const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 25)

    if (query.length < 2) {
      const popularDestinations = await getPopularDestinations({ limit: 10 })
      return {
        query,
        type: safeType,
        travellers: [],
        posts: [],
        guides: [],
        popularDestinations,
      }
    }

    const includeTravellers = safeType === 'all' || safeType === 'travellers'
    const includePosts = safeType === 'all' || safeType === 'posts'
    const includeGuides = safeType === 'all' || safeType === 'guides'

    const [followedIds, blockedIds] = await Promise.all([
      includeTravellers ? getFollowedUserIds(viewerUserId) : Promise.resolve(new Set()),
      getBlockedUserIds(viewerUserId, { UserBlock: userBlockModel }),
    ])

    const [travellers, posts, guides] = await Promise.all([
      includeTravellers
        ? searchTravellers({ query, limit: safeLimit, viewerUserId, followedIds, blockedIds })
        : Promise.resolve([]),
      includePosts
        ? searchPosts({ query, limit: safeLimit, viewerUserId, blockedIds })
        : Promise.resolve([]),
      includeGuides
        ? searchGuides({ query, limit: safeLimit, blockedIds })
        : Promise.resolve([]),
    ])

    return {
      query,
      type: safeType,
      travellers,
      posts,
      guides,
    }
  }

  return {
    getPopularDestinations,
    search,
  }
}

const searchService = createSearchService()

module.exports = {
  createSearchService,
  escapeLikePattern,
  searchService,
}
