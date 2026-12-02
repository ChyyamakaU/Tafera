'use strict'

const { Op } = require('sequelize')
const { DestinationNotFoundError } = require('../utils/destinationErrors')
const { createPagination } = require('../utils/pagination')
const {
  PUBLIC_DESTINATION_FIELDS,
} = require('../utils/safeDestination')
const { PUBLIC_POST_FIELDS, toPost } = require('../utils/safePost')
const { PUBLIC_PROFILE_QUERY_ATTRIBUTES } = require('../utils/safeUser')
const { OFFICIAL_SYSTEM_USERNAME } = require('../utils/safeMessage')
const { SYSTEM_USER_EMAIL } = require('./welcomeMessageService')
const { getBlockedUserIds, isBlockedBetween } = require('./blockService')
const {
  createNotificationCreationService,
} = require('./notificationCreationService')
const cloudinary = require('../config/cloudinary')
const { CloudinaryUploadError } = require('../utils/destinationErrors')
const { logSecurityEvent } = require('../utils/securityLog')
const { ValidationError } = require('../utils/authErrors')
const { uploadBuffer } = require('../utils/cloudinaryUpload')
const {
  PostAccessDeniedError,
  PostImageNotFoundError,
  PostNotFoundError,
  ProfileNotFoundError,
} = require('../utils/socialErrors')

const createPostService = ({
  Post,
  User,
  TourGuideProfile,
  Destination,
  DestinationImage,
  PostImage,
  PostLike,
  SavedPost,
  Follow,
  UserBlock,
  Notification,
  notificationCreationService,
} = {}) => {
  const postModel = Post || require('../models').Post
  const userModel = User || require('../models').User
  const tourGuideModel =
    TourGuideProfile !== undefined
      ? TourGuideProfile
      : Post
        ? null
        : require('../models').TourGuideProfile
  const destinationModel =
    Destination || require('../models').Destination
  const imageModel =
    DestinationImage || require('../models').DestinationImage
  const postImageModel = PostImage || (Post ? null : require('../models').PostImage)
  const postLikeModel = PostLike || (Post ? null : require('../models').PostLike)
  const savedPostModel = SavedPost || (Post ? null : require('../models').SavedPost)
  const followModel = Follow || require('../models').Follow
  const userBlockModel =
    UserBlock !== undefined ? UserBlock : Post ? null : require('../models').UserBlock
  const notifications =
    notificationCreationService ||
    (Notification
      ? createNotificationCreationService({ Notification })
      : Post
        ? null
        : createNotificationCreationService())

  const destinationImagesInclude = {
    model: imageModel,
    as: 'images',
    attributes: ['id', 'imageUrl', 'altText', 'displayOrder', 'isCover'],
    required: false,
    separate: true,
    order: [
      ['displayOrder', 'ASC'],
      ['id', 'ASC'],
    ],
  }

  // Status is selected for the serializer's defence-in-depth check but is
  // never part of the public destination payload.
  const destinationInclude = {
    model: destinationModel,
    as: 'destination',
    attributes: [...PUBLIC_DESTINATION_FIELDS, 'status'],
    required: false,
    include: [destinationImagesInclude],
  }

  const postImagesInclude = postImageModel && postModel.associations?.images ? {
    model: postImageModel,
    as: 'images',
    attributes: ['id', 'imageUrl', 'altText', 'displayOrder'],
    required: false,
    separate: true,
    order: [['displayOrder', 'ASC'], ['id', 'ASC']],
  } : null

  const authorTourGuideInclude =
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

  // Suspended authors are filtered at the query level so pagination totals and
  // public detail lookups never include hidden content.
  const authorInclude = {
    model: userModel,
    as: 'author',
    attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES, 'status'],
    where: { status: 'active' },
    required: true,
    ...(authorTourGuideInclude.length > 0 ? { include: authorTourGuideInclude } : {}),
  }

  // Discover feed excludes official @tafera system account posts as well.
  const discoverAuthorInclude = {
    ...authorInclude,
    where: {
      status: 'active',
      username: {
        [Op.or]: [{ [Op.is]: null }, { [Op.ne]: OFFICIAL_SYSTEM_USERNAME }],
      },
      email: { [Op.ne]: SYSTEM_USER_EMAIL },
    },
  }

  const assertDestinationAvailable = async (destinationId) => {
    if (destinationId === undefined || destinationId === null) return

    const destination = await destinationModel.findOne({
      where: { id: destinationId, status: 'published' },
      attributes: ['id'],
    })

    if (!destination) {
      throw new DestinationNotFoundError()
    }
  }

  const enrichPosts = async (rows, viewerUserId = null, { followedAuthorIds = null } = {}) => {
    const serializedPosts = rows.map((row) => toPost(row)).filter(Boolean)

    if (serializedPosts.length === 0) {
      return []
    }

    const postIds = serializedPosts.map((post) => post.id)

    const likeCountsPromise = postLikeModel
      ? postLikeModel.sequelize
        ? postLikeModel.findAll({
            where: { postId: { [Op.in]: postIds } },
            attributes: [
              'postId',
              [
                postLikeModel.sequelize.fn(
                  'COUNT',
                  postLikeModel.sequelize.col('id'),
                ),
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
      viewerUserId && postLikeModel
        ? postLikeModel.findAll({
            where: {
              userId: viewerUserId,
              postId: { [Op.in]: postIds },
            },
            attributes: ['postId'],
            raw: true,
          })
        : Promise.resolve([])

    const viewerSavesPromise =
      viewerUserId && savedPostModel
        ? savedPostModel.findAll({
            where: {
              userId: viewerUserId,
              postId: { [Op.in]: postIds },
            },
            attributes: ['postId'],
            raw: true,
          })
        : Promise.resolve([])

    const [likeCountRows, viewerLikeRows, viewerSaveRows] =
      await Promise.all([
        likeCountsPromise,
        viewerLikesPromise,
        viewerSavesPromise,
      ])

    const likeCountByPostId = new Map()
    for (const row of likeCountRows || []) {
      const id = row.postId
      if (!id) continue
      if (row.count !== undefined) {
        likeCountByPostId.set(id, Number(row.count) || 0)
      } else {
        likeCountByPostId.set(id, (likeCountByPostId.get(id) || 0) + 1)
      }
    }

    const likedPostIds = new Set(
      (viewerLikeRows || []).map((row) => row.postId).filter(Boolean),
    )
    const savedPostIds = new Set(
      (viewerSaveRows || []).map((row) => row.postId).filter(Boolean),
    )

    return serializedPosts.map((post) => ({
      ...post,
      likeCount: likeCountByPostId.get(post.id) ?? post.likeCount,
      isLiked: likedPostIds.has(post.id),
      isSaved: savedPostIds.has(post.id),
      ...(followedAuthorIds !== null
        ? {
            isFollowingAuthor: Boolean(
              post.author?.id && followedAuthorIds.has(post.author.id),
            ),
          }
        : {}),
    }))
  }

  const assertVisiblePostExists = async (postId) => {
    const post = await postModel.findOne({
      where: { id: postId },
      attributes: ['id', 'userId'],
      include: [authorInclude],
    })

    if (!post) {
      throw new PostNotFoundError()
    }

    return post
  }

  const findVisiblePost = async (postId) =>
    postModel.findOne({
      where: { id: postId },
      attributes: [...PUBLIC_POST_FIELDS],
      include: [authorInclude, destinationInclude, ...(postImagesInclude ? [postImagesInclude] : [])],
    })

  const getPost = async (postId, viewerUserId = null) => {
    const post = await findVisiblePost(postId)
    const authorId = post?.author?.id || post?.userId || null

    const followedAuthorIds = new Set()
    if (viewerUserId && authorId && authorId !== viewerUserId && followModel) {
      if (typeof followModel.findOne === 'function') {
        const match = await followModel.findOne({
          where: { followerId: viewerUserId, followingId: authorId },
          attributes: ['id'],
        })
        if (match) followedAuthorIds.add(authorId)
      } else if (typeof followModel.findAll === 'function') {
        const rows = await followModel.findAll({
          where: { followerId: viewerUserId, followingId: authorId },
          attributes: ['followingId'],
        })
        for (const row of rows || []) {
          if (row?.followingId === authorId) followedAuthorIds.add(authorId)
        }
      }
    }

    const [serialized] = await enrichPosts(
      post ? [post] : [],
      viewerUserId,
      { followedAuthorIds },
    )

    if (!serialized) {
      throw new PostNotFoundError()
    }

    if (
      viewerUserId &&
      serialized.author?.id &&
      serialized.author.id !== viewerUserId &&
      (await isBlockedBetween(viewerUserId, serialized.author.id, { UserBlock: userBlockModel }))
    ) {
      throw new PostNotFoundError()
    }

    return serialized
  }

  const escapeLikePattern = (value) =>
    String(value).replace(/[\\%_]/g, (ch) => `\\${ch}`)

  const buildLocationWhere = (locationFilter) => {
    if (!locationFilter) return {}
    const dialect =
      typeof postModel?.sequelize?.getDialect === 'function'
        ? postModel.sequelize.getDialect()
        : 'postgres'
    const likeOp = dialect === 'sqlite' ? Op.like : Op.iLike
    return {
      location: {
        [likeOp]: `%${escapeLikePattern(locationFilter)}%`,
      },
    }
  }

  const listVisiblePosts = async ({
    where,
    filters,
    viewerUserId = null,
    authorIncludeOverride = authorInclude,
    followedAuthorIds = null,
    excludeSystemAuthor = false,
    locationFilter = null,
    blockedUserIds = null,
  }) => {
    const effectiveWhere = { ...where }
    if (blockedUserIds && blockedUserIds.size > 0 && !effectiveWhere.userId) {
      effectiveWhere.userId = { [Op.notIn]: [...blockedUserIds] }
    }

    const { count, rows } = await postModel.findAndCountAll({
      where: effectiveWhere,
      attributes: [...PUBLIC_POST_FIELDS],
      include: [
        authorIncludeOverride,
        destinationInclude,
        ...(postImagesInclude ? [postImagesInclude] : []),
      ],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: filters.limit,
      offset: (filters.page - 1) * filters.limit,
      distinct: true,
    })

    let filteredRows = excludeSystemAuthor
      ? rows.filter((row) => {
          const author = row?.author
          return (
            author?.username !== OFFICIAL_SYSTEM_USERNAME &&
            author?.email !== SYSTEM_USER_EMAIL
          )
        })
      : rows

    if (blockedUserIds && blockedUserIds.size > 0) {
      filteredRows = filteredRows.filter((row) => {
        const authorId = row?.author?.id || row?.userId
        return !authorId || !blockedUserIds.has(authorId)
      })
    }

    if (locationFilter) {
      const needle = locationFilter.toLowerCase()
      filteredRows = filteredRows.filter((row) =>
        String(row?.location || '').toLowerCase().includes(needle),
      )
    }

    return {
      posts: await enrichPosts(filteredRows, viewerUserId, { followedAuthorIds }),
      pagination: createPagination({
        page: filters.page,
        limit: filters.limit,
        total: count,
      }),
    }
  }

  const getActiveFollowedIds = async (followerId) => {
    // Resolve only active followed accounts. Suspended accounts are excluded
    // here as well as by the active-author filter used for the posts.
    const follows = await followModel.findAll({
      where: { followerId },
      attributes: ['followingId'],
      include: [
        {
          model: userModel,
          as: 'followingUser',
          attributes: ['id'],
          where: { status: 'active' },
          required: true,
        },
      ],
    })

    return follows.map((follow) => follow.followingId).filter(Boolean)
  }

  const listPosts = async (filters, viewerUserId = null) => {
    const blockedUserIds = viewerUserId
      ? await getBlockedUserIds(viewerUserId, { UserBlock: userBlockModel })
      : null
    return listVisiblePosts({ where: {}, filters, viewerUserId, blockedUserIds })
  }

  const listUserPosts = async (userId, filters, viewerUserId = null) => {
    if (
      viewerUserId &&
      viewerUserId !== userId &&
      (await isBlockedBetween(viewerUserId, userId, { UserBlock: userBlockModel }))
    ) {
      throw new ProfileNotFoundError()
    }

    const user = await userModel.findOne({
      where: { id: userId, status: 'active' },
      attributes: ['id', 'username', 'email'],
    })

    if (
      !user ||
      user.username === OFFICIAL_SYSTEM_USERNAME ||
      user.email === SYSTEM_USER_EMAIL
    ) {
      throw new ProfileNotFoundError()
    }

    return listVisiblePosts({ where: { userId }, filters, viewerUserId })
  }

  const listFollowingPosts = async (followerId, filters) => {
    const [rawFollowedIds, blockedUserIds] = await Promise.all([
      getActiveFollowedIds(followerId),
      getBlockedUserIds(followerId, { UserBlock: userBlockModel }),
    ])
    const followedIds = rawFollowedIds.filter((id) => !blockedUserIds.has(id))

    if (followedIds.length === 0) {
      return {
        posts: [],
        pagination: createPagination({
          page: filters.page,
          limit: filters.limit,
          total: 0,
        }),
      }
    }

    return listVisiblePosts({
      where: { userId: { [Op.in]: followedIds } },
      filters,
      viewerUserId: followerId,
      followedAuthorIds: new Set(followedIds),
      blockedUserIds,
    })
  }

  const listFeedPosts = async (viewerUserId, filters = {}) => {
    const tab = filters.tab === 'discover' ? 'discover' : 'following'
    const locationFilter = filters.location || null
    const paginationFilters = {
      page: filters.page || 1,
      limit: filters.limit || 20,
    }
    const [rawFollowedIds, blockedUserIds] = await Promise.all([
      getActiveFollowedIds(viewerUserId),
      getBlockedUserIds(viewerUserId, { UserBlock: userBlockModel }),
    ])
    const followedIds = rawFollowedIds.filter((id) => !blockedUserIds.has(id))
    const followedAuthorIds = new Set(followedIds)
    const locationWhere = buildLocationWhere(locationFilter)

    if (tab === 'discover') {
      return listVisiblePosts({
        where: { ...locationWhere },
        filters: paginationFilters,
        viewerUserId,
        authorIncludeOverride: discoverAuthorInclude,
        followedAuthorIds,
        excludeSystemAuthor: true,
        locationFilter,
        blockedUserIds,
      })
    }

    const authorIds = [...new Set([...followedIds, viewerUserId])].filter(
      (id) => !blockedUserIds.has(id),
    )
    return listVisiblePosts({
      where: { userId: { [Op.in]: authorIds }, ...locationWhere },
      filters: paginationFilters,
      viewerUserId,
      followedAuthorIds,
      locationFilter,
      blockedUserIds,
    })
  }

  const listSavedPosts = async (userId, filters) => {
    const { count, rows } = await savedPostModel.findAndCountAll({
      where: { userId },
      attributes: ['id', 'postId', 'createdAt'],
      include: [
        {
          model: postModel,
          as: 'post',
          attributes: [...PUBLIC_POST_FIELDS],
          required: true,
          include: [
            authorInclude,
            destinationInclude,
            ...(postImagesInclude ? [postImagesInclude] : []),
          ],
        },
      ],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit: filters.limit,
      offset: (filters.page - 1) * filters.limit,
      distinct: true,
    })

    const postRows = rows.map((row) => row.post).filter(Boolean)

    return {
      posts: await enrichPosts(postRows, userId),
      pagination: createPagination({
        page: filters.page,
        limit: filters.limit,
        total: count,
      }),
    }
  }

  const likePost = async (userId, postId) => {
    const post = await assertVisiblePostExists(postId)
    const recipientId = post.userId || post.author?.id || null

    if (
      recipientId &&
      recipientId !== userId &&
      (await isBlockedBetween(userId, recipientId, { UserBlock: userBlockModel }))
    ) {
      throw new PostNotFoundError()
    }

    try {
      await postLikeModel.findOrCreate({
        where: { userId, postId },
        defaults: { userId, postId },
      })
    } catch (error) {
      if (error?.name !== 'SequelizeUniqueConstraintError') {
        throw error
      }
    }

    // Notify post author when liked by another traveller (skip self-likes;
    // deduplication inside notificationCreationService prevents toggle spam).
    if (notifications && recipientId && recipientId !== userId) {
      try {
        const actor =
          userModel && typeof userModel.findByPk === 'function'
            ? await userModel.findByPk(userId, {
                attributes: ['id', 'fullName'],
              })
            : null
        const actorName = actor?.fullName?.trim() || 'Someone'
        await notifications.createNotification({
          recipientId,
          actorId: userId,
          type: 'post_like',
          message: `${actorName} liked your post.`,
          referenceType: 'post',
          referenceId: postId,
        })
      } catch {
        // Notification failure should never break liking a post.
      }
    }

    const likeCount = await postLikeModel.count({ where: { postId } })

    return {
      postId,
      liked: true,
      likeCount: Number(likeCount) || 0,
    }
  }

  const unlikePost = async (userId, postId) => {
    await assertVisiblePostExists(postId)

    await postLikeModel.destroy({ where: { userId, postId } })
    const likeCount = await postLikeModel.count({ where: { postId } })

    return {
      postId,
      liked: false,
      likeCount: Number(likeCount) || 0,
    }
  }

  const savePost = async (userId, postId) => {
    const post = await assertVisiblePostExists(postId)
    const authorId = post.userId || post.author?.id || null
    if (
      authorId &&
      authorId !== userId &&
      (await isBlockedBetween(userId, authorId, { UserBlock: userBlockModel }))
    ) {
      throw new PostNotFoundError()
    }

    try {
      await savedPostModel.findOrCreate({
        where: { userId, postId },
        defaults: { userId, postId },
      })
    } catch (error) {
      if (error?.name !== 'SequelizeUniqueConstraintError') {
        throw error
      }
    }

    return {
      postId,
      saved: true,
    }
  }

  const unsavePost = async (userId, postId) => {
    await assertVisiblePostExists(postId)

    await savedPostModel.destroy({ where: { userId, postId } })

    return {
      postId,
      saved: false,
    }
  }

  const createPost = async (userId, input) => {
    await assertDestinationAvailable(input.destinationId)

    // auth owns the userId value; validated input can only contain content and
    // destinationId.
    const post = await postModel.create({
      ...input,
      userId,
    })

    return getPost(post.id, userId)
  }

  const findMutablePost = async (userId, postId) => {
    const post = await postModel.findOne({
      where: { id: postId },
      attributes: [...PUBLIC_POST_FIELDS, 'userId'],
      include: [authorInclude],
    })

    if (!post) {
      throw new PostNotFoundError()
    }

    // Posts are public, so a different author can be told that the resource
    // exists without revealing anything that is not already public.
    if (post.userId !== userId) {
      throw new PostAccessDeniedError()
    }

    return post
  }

  const updatePost = async (userId, postId, input) => {
    const post = await findMutablePost(userId, postId)

    await assertDestinationAvailable(input.destinationId)
    await post.update(input)

    return getPost(postId, userId)
  }

  const deletePost = async (userId, postId) => {
    const post = await findMutablePost(userId, postId)
    const images = postImageModel
      ? await postImageModel.findAll({ where: { postId }, attributes: ['publicId'] })
      : []
    for (const image of images) {
      try {
        await cloudinary.uploader.destroy(image.publicId, { resource_type: 'image' })
      } catch (error) {
        logSecurityEvent('post_image_cleanup_failed', { error: error.message, postId })
      }
    }
    await post.destroy()
  }

  const addPostImage = async (userId, postId, file, altText) => {
    const post = await postModel.findOne({ where: { id: postId, userId }, attributes: ['id', 'content'] })
    if (!post) throw new PostNotFoundError()
    const count = await postImageModel.count({ where: { postId } })
    if (count >= 10) throw new ValidationError([{ field: 'image', message: 'A post can contain at most 10 photos.' }])
    let uploaded
    try {
      uploaded = await uploadBuffer(cloudinary, file.buffer, { resource_type: 'image', folder: 'tafera/posts' })
    } catch (error) {
      logSecurityEvent('post_image_upload_failed', { error: error.message, postId })
      throw new CloudinaryUploadError()
    }
    try {
      const image = await postImageModel.create({
        postId,
        imageUrl: uploaded.secure_url,
        publicId: uploaded.public_id,
        altText: altText || null,
        displayOrder: count,
      })
      return { id: image.id, imageUrl: image.imageUrl, altText: image.altText, displayOrder: image.displayOrder, createdAt: image.createdAt, post: { id: post.id, content: post.content } }
    } catch (error) {
      try { await cloudinary.uploader.destroy(uploaded.public_id, { resource_type: 'image' }) } catch {}
      throw error
    }
  }

  const updatePostImage = async (userId, postId, imageId, input) => {
    await findMutablePost(userId, postId)
    const image = await postImageModel.findOne({
      where: { id: imageId, postId },
    })

    if (!image) {
      throw new PostImageNotFoundError()
    }

    const updates = {}
    if (input.altText !== undefined) updates.altText = input.altText
    if (input.displayOrder !== undefined) updates.displayOrder = input.displayOrder

    await image.update(updates)

    return {
      id: image.id,
      imageUrl: image.imageUrl,
      altText: image.altText ?? null,
      displayOrder: Number(image.displayOrder) || 0,
      createdAt: image.createdAt,
    }
  }

  const deletePostImage = async (userId, postId, imageId) => {
    await findMutablePost(userId, postId)
    const image = await postImageModel.findOne({
      where: { id: imageId, postId },
    })

    if (!image) {
      throw new PostImageNotFoundError()
    }

    if (image.publicId) {
      try {
        await cloudinary.uploader.destroy(image.publicId, { resource_type: 'image' })
      } catch (error) {
        logSecurityEvent('post_image_cleanup_failed', { error: error.message, postId, imageId })
      }
    }

    await image.destroy()
  }

  const listUserMedia = async (userId, filters) => {
    const { count, rows } = await postImageModel.findAndCountAll({
      attributes: ['id', 'imageUrl', 'altText', 'displayOrder', 'createdAt'],
      include: [{
        model: postModel,
        as: 'post',
        attributes: ['id', 'content', 'createdAt'],
        where: { userId },
        required: true,
        include: [authorInclude],
      }],
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: filters.limit,
      offset: (filters.page - 1) * filters.limit,
      distinct: true,
    })
    return {
      media: rows.map((row) => {
        const item = row.get({ plain: true })
        return { id: item.id, imageUrl: item.imageUrl, altText: item.altText, displayOrder: item.displayOrder, createdAt: item.createdAt, post: { id: item.post.id, content: item.post.content, createdAt: item.post.createdAt } }
      }),
      pagination: createPagination({ page: filters.page, limit: filters.limit, total: count }),
    }
  }

  return {
    createPost,
    deletePost,
    getPost,
    likePost,
    listFeedPosts,
    listFollowingPosts,
    listPosts,
    listSavedPosts,
    listUserPosts,
    addPostImage,
    deletePostImage,
    listUserMedia,
    savePost,
    unlikePost,
    unsavePost,
    updatePost,
    updatePostImage,
  }
}

const postService = createPostService()

module.exports = {
  createPostService,
  postService,
}
