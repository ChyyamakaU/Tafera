'use strict'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const { Op } = require('sequelize')

const { DestinationNotFoundError } = require('../src/utils/destinationErrors')
const { createPostService } = require('../src/services/postService')
const {
  PostAccessDeniedError,
  PostImageNotFoundError,
  PostNotFoundError,
  ProfileNotFoundError,
} = require('../src/utils/socialErrors')
const {
  parsePostImageParams,
  parseUpdatePostImage,
} = require('../src/validators/social')
const cloudinary = require('../src/config/cloudinary')

const OWNER_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ID = '22222222-2222-4222-8222-222222222222'
const DESTINATION_ID = '33333333-3333-4333-8333-333333333333'

const author = {
  id: OWNER_ID,
  fullName: 'Ada Lovelace',
  profileImage: null,
  bio: null,
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
}

const destination = {
  id: DESTINATION_ID,
  name: 'Kyoto',
  slug: 'kyoto',
  country: 'Japan',
  state: 'Kyoto',
  location: 'Kyoto, Japan',
  latitude: '35.0116000',
  longitude: '135.7681000',
  description: 'Former imperial capital.',
  featured: false,
  status: 'published',
  createdAt: '2026-01-01T00:00:00.000Z',
  images: [],
}

const createPostRecord = (overrides = {}) => ({
  id: '44444444-4444-4444-8444-444444444444',
  userId: OWNER_ID,
  content: 'A post',
  author,
  destination: null,
  createdAt: '2026-01-02T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  updates: [],
  async update(values) {
    this.updates.push(values)
    Object.assign(this, values)
  },
  async destroy() {
    this.destroyed = true
  },
  ...overrides,
})

const createService = ({ post, postsResult, user, follows } = {}) => {
  const calls = {
    destinationFindOne: [],
    followFindAll: [],
    postCreate: [],
    postFindOne: [],
    postFindAndCountAll: [],
    userFindOne: [],
  }

  const postRecord = post === undefined ? createPostRecord() : post

  const service = createPostService({
    Post: {
      async create(values) {
        calls.postCreate.push(values)
        return postRecord
      },
      async findOne(options) {
        calls.postFindOne.push(options)
        return postRecord
      },
      async findAndCountAll(options) {
        calls.postFindAndCountAll.push(options)
        return postsResult || { count: 0, rows: [] }
      },
    },
    Follow: {
      async findAll(options) {
        calls.followFindAll.push(options)
        return follows || []
      },
    },
    User: {
      async findOne(options) {
        calls.userFindOne.push(options)
        return user === undefined ? { id: OWNER_ID } : user
      },
    },
    Destination: {
      async findOne(options) {
        calls.destinationFindOne.push(options)
        return options.where.status === 'published' &&
          options.where.id === DESTINATION_ID
          ? { id: DESTINATION_ID }
          : null
      },
    },
    DestinationImage: {},
  })

  return { service, calls, postRecord }
}

test('createPost validates the destination and assigns the authenticated author', async () => {
  const { service, calls, postRecord } = createService()
  const post = await service.createPost(OWNER_ID, {
    content: 'A post',
    destinationId: DESTINATION_ID,
  })

  assert.deepEqual(calls.destinationFindOne[0].where, {
    id: DESTINATION_ID,
    status: 'published',
  })
  assert.deepEqual(calls.postCreate[0], {
    content: 'A post',
    destinationId: DESTINATION_ID,
    userId: OWNER_ID,
  })
  assert.equal(post.id, postRecord.id)
  assert.equal(post.userId, undefined)
  assert.equal(post.author.id, OWNER_ID)
  assert.equal(post.author.email, undefined)
})

test('createPost rejects missing, draft and unpublished destinations', async () => {
  const { service, calls } = createService()
  const missing = '55555555-5555-4555-8555-555555555555'

  await assert.rejects(
    service.createPost(OWNER_ID, {
      content: 'A post',
      destinationId: missing,
    }),
    (error) => {
      assert.ok(error instanceof DestinationNotFoundError)
      assert.equal(error.code, 'DESTINATION_NOT_FOUND')
      assert.equal(error.status, 404)
      return true
    },
  )
  assert.equal(calls.postCreate.length, 0)
})

test('listPosts uses newest-first deterministic ordering and pagination', async () => {
  const post = createPostRecord({
    destination,
  })
  const { service, calls } = createService({
    post,
    postsResult: { count: 3, rows: [post] },
  })

  const result = await service.listPosts({ page: 2, limit: 1 })

  assert.equal(calls.postFindAndCountAll[0].order[0][0], 'createdAt')
  assert.equal(calls.postFindAndCountAll[0].order[0][1], 'DESC')
  assert.deepEqual(calls.postFindAndCountAll[0].order[1], ['id', 'DESC'])
  assert.equal(calls.postFindAndCountAll[0].limit, 1)
  assert.equal(calls.postFindAndCountAll[0].offset, 1)
  assert.equal(calls.postFindAndCountAll[0].distinct, true)

  const authorInclude = calls.postFindAndCountAll[0].include.find(
    (include) => include.as === 'author',
  )
  assert.equal(authorInclude.required, true)
  assert.deepEqual(authorInclude.where, { status: 'active' })

  assert.equal(result.posts.length, 1)
  assert.deepEqual(result.pagination, {
    page: 2,
    limit: 1,
    total: 3,
    totalPages: 3,
    hasNextPage: true,
    hasPreviousPage: true,
  })
})

test('getPost returns not found when the visible-author query has no row', async () => {
  const { service } = createService({ post: null })

  await assert.rejects(
    service.getPost('44444444-4444-4444-8444-444444444444'),
    (error) => {
      assert.ok(error instanceof PostNotFoundError)
      assert.equal(error.code, 'POST_NOT_FOUND')
      assert.equal(error.status, 404)
      return true
    },
  )
})

test('listUserPosts rejects missing and suspended profiles', async () => {
  const { service, calls } = createService({ user: null })

  await assert.rejects(
    service.listUserPosts(OWNER_ID, { page: 1, limit: 20 }),
    (error) => {
      assert.ok(error instanceof ProfileNotFoundError)
      assert.equal(error.code, 'PROFILE_NOT_FOUND')
      assert.equal(error.status, 404)
      return true
    },
  )
  assert.equal(calls.postFindAndCountAll.length, 0)
})

test('listUserPosts scopes the feed to the requested user', async () => {
  const { service, calls } = createService({
    postsResult: { count: 0, rows: [] },
  })

  await service.listUserPosts(OWNER_ID, { page: 1, limit: 20 })

  assert.deepEqual(calls.userFindOne[0].where, {
    id: OWNER_ID,
    status: 'active',
  })
  assert.deepEqual(calls.postFindAndCountAll[0].where, {
    userId: OWNER_ID,
  })
})

test('listFollowingPosts queries only active followed accounts', async () => {
  const post = createPostRecord({ destination })
  const { service, calls } = createService({
    follows: [
      { followingId: OWNER_ID },
      { followingId: OTHER_ID },
    ],
    postsResult: { count: 3, rows: [post] },
  })

  const result = await service.listFollowingPosts(OWNER_ID, {
    page: 2,
    limit: 1,
  })

  assert.deepEqual(calls.followFindAll[0].where, {
    followerId: OWNER_ID,
  })
  const followingInclude = calls.followFindAll[0].include.find(
    (include) => include.as === 'followingUser',
  )
  assert.equal(followingInclude.required, true)
  assert.deepEqual(followingInclude.where, { status: 'active' })

  assert.deepEqual(
    calls.postFindAndCountAll[0].where.userId[Op.in],
    [OWNER_ID, OTHER_ID],
  )
  assert.deepEqual(calls.postFindAndCountAll[0].order, [
    ['createdAt', 'DESC'],
    ['id', 'DESC'],
  ])
  assert.equal(calls.postFindAndCountAll[0].limit, 1)
  assert.equal(calls.postFindAndCountAll[0].offset, 1)
  assert.equal(calls.postFindAndCountAll[0].distinct, true)

  const authorInclude = calls.postFindAndCountAll[0].include.find(
    (include) => include.as === 'author',
  )
  assert.equal(authorInclude.required, true)
  assert.deepEqual(authorInclude.where, { status: 'active' })

  assert.equal(result.posts.length, 1)
  assert.equal(result.posts[0].userId, undefined)
  assert.equal(result.posts[0].destination.status, undefined)
  assert.equal(result.posts[0].destination.id, DESTINATION_ID)
  assert.deepEqual(result.pagination, {
    page: 2,
    limit: 1,
    total: 3,
    totalPages: 3,
    hasNextPage: true,
    hasPreviousPage: true,
  })
})

test('listFollowingPosts returns an empty paginated result when following nobody', async () => {
  const { service, calls } = createService({ follows: [] })

  const result = await service.listFollowingPosts(OWNER_ID, {
    page: 1,
    limit: 20,
  })

  assert.deepEqual(result.posts, [])
  assert.deepEqual(result.pagination, {
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  })
  assert.equal(calls.postFindAndCountAll.length, 0)
})

test('updatePost rejects a different author with POST_ACCESS_DENIED', async () => {
  const { service, postRecord } = createService({
    post: createPostRecord({ userId: OWNER_ID }),
  })

  await assert.rejects(
    service.updatePost(OTHER_ID, postRecord.id, { content: 'Nope' }),
    (error) => {
      assert.ok(error instanceof PostAccessDeniedError)
      assert.equal(error.code, 'POST_ACCESS_DENIED')
      assert.equal(error.status, 403)
      return true
    },
  )
  assert.equal(postRecord.updates.length, 0)
})

test('updatePost lets the author assign and clear a destination', async () => {
  const { service, postRecord } = createService({
    post: createPostRecord({ userId: OWNER_ID }),
  })

  await service.updatePost(OWNER_ID, postRecord.id, {
    destinationId: DESTINATION_ID,
  })
  assert.deepEqual(postRecord.updates[0], {
    destinationId: DESTINATION_ID,
  })

  await service.updatePost(OWNER_ID, postRecord.id, {
    destinationId: null,
  })
  assert.deepEqual(postRecord.updates[1], { destinationId: null })
})

test('updatePost validates a supplied destination before updating', async () => {
  const { service, calls, postRecord } = createService({
    post: createPostRecord({ userId: OWNER_ID }),
  })

  await assert.rejects(
    service.updatePost(OWNER_ID, postRecord.id, {
      destinationId: '66666666-6666-4666-8666-666666666666',
    }),
    DestinationNotFoundError,
  )
  assert.equal(postRecord.updates.length, 0)
  assert.equal(calls.postCreate.length, 0)
})

test('deletePost rejects non-authors and hard-deletes for the author', async () => {
  const nonAuthor = createService({ post: createPostRecord() })
  await assert.rejects(
    nonAuthor.service.deletePost(OTHER_ID, nonAuthor.postRecord.id),
    PostAccessDeniedError,
  )
  assert.equal(nonAuthor.postRecord.destroyed, undefined)

  const author = createService({ post: createPostRecord() })
  await author.service.deletePost(OWNER_ID, author.postRecord.id)
  assert.equal(author.postRecord.destroyed, true)
})

test('deletePost returns not found for a missing or hidden post', async () => {
  const { service } = createService({ post: null })

  await assert.rejects(
    service.deletePost(OWNER_ID, '44444444-4444-4444-8444-444444444444'),
    PostNotFoundError,
  )
})

test('listPosts batch-enriches likeCount, isLiked, and isSaved without N+1 queries', async () => {
  const postOne = createPostRecord({ id: '44444444-4444-4444-8444-444444444441' })
  const postTwo = createPostRecord({ id: '44444444-4444-4444-8444-444444444442' })
  const likeFindAllCalls = []
  const saveFindAllCalls = []

  const service = createPostService({
    Post: {
      async findAndCountAll() {
        return { count: 2, rows: [postOne, postTwo] }
      },
    },
    PostLike: {
      async findAll(options) {
        likeFindAllCalls.push(options)
        if (options.where.userId === OTHER_ID) {
          return [{ postId: postOne.id }]
        }
        return [
          { postId: postOne.id, count: '3' },
          { postId: postTwo.id, count: '1' },
        ]
      },
    },
    SavedPost: {
      async findAll(options) {
        saveFindAllCalls.push(options)
        return [{ postId: postTwo.id }]
      },
    },
    Follow: {},
    User: {},
    Destination: {},
    DestinationImage: {},
  })

  const authenticated = await service.listPosts({ page: 1, limit: 20 }, OTHER_ID)
  assert.equal(likeFindAllCalls.length, 2)
  assert.equal(saveFindAllCalls.length, 1)
  assert.deepEqual(likeFindAllCalls[0].where.postId[Op.in], [postOne.id, postTwo.id])
  assert.equal(authenticated.posts[0].likeCount, 3)
  assert.equal(authenticated.posts[0].isLiked, true)
  assert.equal(authenticated.posts[0].isSaved, false)
  assert.equal(authenticated.posts[1].likeCount, 1)
  assert.equal(authenticated.posts[1].isLiked, false)
  assert.equal(authenticated.posts[1].isSaved, true)

  likeFindAllCalls.length = 0
  saveFindAllCalls.length = 0
  const guest = await service.listPosts({ page: 1, limit: 20 }, null)
  assert.equal(likeFindAllCalls.length, 1)
  assert.equal(saveFindAllCalls.length, 0)
  assert.equal(guest.posts[0].likeCount, 3)
  assert.equal(guest.posts[0].isLiked, false)
  assert.equal(guest.posts[0].isSaved, false)
})

test('likePost and unlikePost are idempotent and return authoritative counts', async () => {
  const postRecord = createPostRecord()
  const likedUsers = new Set()

  const service = createPostService({
    Post: {
      async findOne({ where }) {
        return where.id === postRecord.id ? postRecord : null
      },
    },
    PostLike: {
      async findOrCreate({ where }) {
        const existed = likedUsers.has(where.userId)
        likedUsers.add(where.userId)
        return [{ ...where }, !existed]
      },
      async destroy({ where }) {
        return likedUsers.delete(where.userId) ? 1 : 0
      },
      async count() {
        return likedUsers.size
      },
    },
    SavedPost: {},
    Follow: {},
    User: {},
    Destination: {},
    DestinationImage: {},
  })

  assert.deepEqual(await service.likePost(OTHER_ID, postRecord.id), {
    postId: postRecord.id,
    liked: true,
    likeCount: 1,
  })
  assert.deepEqual(await service.likePost(OTHER_ID, postRecord.id), {
    postId: postRecord.id,
    liked: true,
    likeCount: 1,
  })
  assert.deepEqual(await service.unlikePost(OTHER_ID, postRecord.id), {
    postId: postRecord.id,
    liked: false,
    likeCount: 0,
  })
  await assert.rejects(
    service.likePost(OTHER_ID, '99999999-9999-4999-8999-999999999999'),
    PostNotFoundError,
  )
})

test('savePost, unsavePost, and listSavedPosts manage bookmarks cleanly', async () => {
  const postRecord = createPostRecord()
  const savedUsers = new Set()
  const savedQueries = []

  const service = createPostService({
    Post: {
      async findOne({ where }) {
        return where.id === postRecord.id ? postRecord : null
      },
    },
    PostLike: {
      async findAll() {
        return []
      },
    },
    SavedPost: {
      async findOrCreate({ where }) {
        const existed = savedUsers.has(where.userId)
        savedUsers.add(where.userId)
        return [{ ...where }, !existed]
      },
      async destroy({ where }) {
        return savedUsers.delete(where.userId) ? 1 : 0
      },
      async findAll({ where }) {
        return savedUsers.has(where.userId) ? [{ postId: postRecord.id }] : []
      },
      async findAndCountAll(options) {
        savedQueries.push(options)
        return {
          count: 1,
          rows: [{ id: 'save-1', postId: postRecord.id, post: postRecord }],
        }
      },
    },
    Follow: {},
    User: {},
    Destination: {},
    DestinationImage: {},
  })

  assert.deepEqual(await service.savePost(OTHER_ID, postRecord.id), {
    postId: postRecord.id,
    saved: true,
  })

  const listed = await service.listSavedPosts(OTHER_ID, { page: 1, limit: 20 })
  assert.deepEqual(savedQueries[0].where, { userId: OTHER_ID })
  assert.deepEqual(savedQueries[0].order, [
    ['createdAt', 'DESC'],
    ['id', 'DESC'],
  ])
  assert.equal(listed.posts.length, 1)
  assert.equal(listed.posts[0].id, postRecord.id)
  assert.equal(listed.posts[0].isSaved, true)
  assert.equal(listed.pagination.total, 1)

  assert.deepEqual(await service.unsavePost(OTHER_ID, postRecord.id), {
    postId: postRecord.id,
    saved: false,
  })
  await assert.rejects(
    service.savePost(OTHER_ID, '99999999-9999-4999-8999-999999999999'),
    PostNotFoundError,
  )
})

test('updatePostImage and deletePostImage enforce ownership, validate payloads, and clean up Cloudinary', async () => {
  const postRecord = createPostRecord()
  const imageId = '77777777-7777-4777-8777-777777777777'
  const imageRecord = {
    id: imageId,
    postId: postRecord.id,
    imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/tafera/posts/pic.jpg',
    publicId: 'tafera/posts/pic',
    altText: 'Original alt',
    displayOrder: 0,
    createdAt: '2026-01-03T00:00:00.000Z',
    updates: [],
    async update(values) {
      this.updates.push(values)
      Object.assign(this, values)
    },
    async destroy() {
      this.destroyed = true
    },
  }

  const parsedParams = parsePostImageParams({
    postId: postRecord.id.toUpperCase(),
    imageId: imageId.toUpperCase(),
  })
  assert.deepEqual(parsedParams, { postId: postRecord.id, imageId })
  assert.deepEqual(
    parseUpdatePostImage({ altText: '  Sunset over Lagos  ', displayOrder: 2 }),
    { altText: 'Sunset over Lagos', displayOrder: 2 },
  )

  const destroyedPublicIds = []
  const originalDestroy = cloudinary.uploader.destroy
  cloudinary.uploader.destroy = async (publicId) => {
    destroyedPublicIds.push(publicId)
    return { result: 'ok' }
  }

  try {
    const service = createPostService({
      Post: {
        async findOne({ where }) {
          return where.id === postRecord.id ? postRecord : null
        },
      },
      PostImage: {
        async findOne({ where }) {
          return where.id === imageId && where.postId === postRecord.id ? imageRecord : null
        },
      },
      PostLike: {},
      SavedPost: {},
      Follow: {},
      User: {},
      Destination: {},
      DestinationImage: {},
    })

    await assert.rejects(
      service.updatePostImage(OTHER_ID, postRecord.id, imageId, { altText: 'Nope' }),
      PostAccessDeniedError,
    )

    const updated = await service.updatePostImage(OWNER_ID, postRecord.id, imageId, {
      altText: 'Sunset over Lagos',
      displayOrder: 2,
    })
    assert.equal(updated.altText, 'Sunset over Lagos')
    assert.equal(updated.displayOrder, 2)

    await assert.rejects(
      service.deletePostImage(OWNER_ID, postRecord.id, '88888888-8888-4888-8888-888888888888'),
      PostImageNotFoundError,
    )

    await service.deletePostImage(OWNER_ID, postRecord.id, imageId)
    assert.deepEqual(destroyedPublicIds, ['tafera/posts/pic'])
    assert.equal(imageRecord.destroyed, true)
  } finally {
    cloudinary.uploader.destroy = originalDestroy
  }
})

test('listFeedPosts tab=following returns followed users plus viewer own posts with full author presence/badges', async () => {
  const recent = new Date(Date.now() - 60 * 1000)
  const followedAuthor = {
    ...author,
    id: OTHER_ID,
    fullName: 'Chinedu Okafor',
    username: 'chinedu',
    identityVerificationStatus: 'verified',
    lastActiveAt: recent,
    preferences: { showOnlineStatus: true },
  }
  const ownPost = createPostRecord({
    id: '44444444-4444-4444-8444-444444444451',
    userId: OWNER_ID,
    author: { ...author, lastActiveAt: null },
  })
  const followedPost = createPostRecord({
    id: '44444444-4444-4444-8444-444444444452',
    userId: OTHER_ID,
    author: followedAuthor,
  })
  const { service, calls } = createService({
    follows: [{ followingId: OTHER_ID }],
    postsResult: { count: 2, rows: [followedPost, ownPost] },
  })

  const result = await service.listFeedPosts(OWNER_ID, {
    tab: 'following',
    page: 1,
    limit: 20,
  })

  assert.deepEqual(
    calls.postFindAndCountAll[0].where.userId[Op.in].sort(),
    [OWNER_ID, OTHER_ID].sort(),
  )
  assert.equal(result.posts.length, 2)
  assert.equal(result.posts[0].isFollowingAuthor, true)
  assert.equal(result.posts[0].author.isOnline, true)
  assert.equal(result.posts[0].author.isIdentityVerified, true)
  assert.equal(result.posts[1].isFollowingAuthor, false)
  assert.equal(result.posts[1].author.isOnline, false)
})

test('listFeedPosts tab=discover returns community public posts excluding @tafera with isFollowingAuthor and isOnline', async () => {
  const recent = new Date(Date.now() - 30 * 1000)
  const UNFOLLOWED_ID = '99999999-9999-4999-8999-999999999999'
  const SYSTEM_ID = '88888888-8888-4888-8888-888888888888'

  const followedPost = createPostRecord({
    id: '44444444-4444-4444-8444-444444444461',
    userId: OTHER_ID,
    author: {
      ...author,
      id: OTHER_ID,
      fullName: 'Followed Writer',
      username: 'followed_writer',
      lastActiveAt: recent,
    },
  })
  const communityPost = createPostRecord({
    id: '44444444-4444-4444-8444-444444444462',
    userId: UNFOLLOWED_ID,
    author: {
      ...author,
      id: UNFOLLOWED_ID,
      fullName: 'New Explorer',
      username: 'new_explorer',
      identityVerificationStatus: 'verified',
      lastActiveAt: recent,
    },
  })
  const systemPost = createPostRecord({
    id: '44444444-4444-4444-8444-444444444463',
    userId: SYSTEM_ID,
    author: {
      ...author,
      id: SYSTEM_ID,
      fullName: 'Tafera Team',
      username: 'tafera',
      email: 'welcome@tafera.app',
      lastActiveAt: recent,
    },
  })

  const { service, calls } = createService({
    follows: [{ followingId: OTHER_ID }],
    postsResult: { count: 2, rows: [communityPost, followedPost, systemPost] },
  })

  const result = await service.listFeedPosts(OWNER_ID, {
    tab: 'discover',
    page: 1,
    limit: 20,
  })

  assert.deepEqual(calls.postFindAndCountAll[0].where, {})
  const authorInclude = calls.postFindAndCountAll[0].include.find(
    (inc) => inc.as === 'author',
  )
  assert.equal(authorInclude.where.status, 'active')
  assert.ok(authorInclude.where.username)
  assert.equal(result.posts.length, 2)
  assert.equal(result.posts[0].author.fullName, 'New Explorer')
  assert.equal(result.posts[0].isFollowingAuthor, false)
  assert.equal(result.posts[0].author.isOnline, true)
  assert.equal(result.posts[0].author.isIdentityVerified, true)
  assert.equal(result.posts[1].author.fullName, 'Followed Writer')
  assert.equal(result.posts[1].isFollowingAuthor, true)
  assert.equal(result.posts[1].author.isOnline, true)
})

test('GET /api/posts/feed routes tab=following, tab=discover, defaults to following, and validates tab', async () => {
  const http = require('node:http')
  const express = require('express')
  const { createPostsRouter } = require('../src/routes/posts')
  const errorHandler = require('../src/middlewares/errorHandler')

  const feedCalls = []
  const fakeUser = {
    id: OWNER_ID,
    role: 'user',
    status: 'active',
    authVersion: 1,
    emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
  }
  const router = createPostsRouter({
    User: {
      async findByPk(id) {
        return id === OWNER_ID ? fakeUser : null
      },
    },
    postService: {
      async listFeedPosts(userId, filters) {
        feedCalls.push({ userId, filters })
        return {
          posts: [
            {
              id: '44444444-4444-4444-8444-444444444444',
              content: `Post for ${filters.tab}`,
              author: { id: OTHER_ID, fullName: 'Ada', isOnline: true },
              isLiked: false,
              isSaved: false,
              likeCount: 0,
              isFollowingAuthor: filters.tab === 'following',
            },
          ],
          pagination: { page: filters.page, limit: filters.limit, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
        }
      },
    },
    commentService: {},
    sessions: { async destroySession() { return { destroyed: true } } },
    nodeEnv: 'test',
  })

  const app = express()
  app.use((req, _res, next) => {
    const now = Date.now()
    req.session = {
      userId: OWNER_ID,
      roleAtLogin: 'user',
      authVersion: 1,
      createdAt: now,
      lastSeenAt: now,
      absoluteExpiresAt: now + 60_000,
      csrfSecret: 'a'.repeat(64),
    }
    next()
  })
  app.use('/api/posts', router)
  app.use(errorHandler)

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })

  const get = (path) =>
    new Promise((resolve, reject) => {
      const { port } = server.address()
      http.get({ hostname: '127.0.0.1', port, path }, (res) => {
        let raw = ''
        res.on('data', (chunk) => { raw += chunk })
        res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(raw) }))
      }).on('error', reject)
    })

  try {
    const defaultRes = await get('/api/posts/feed')
    assert.equal(defaultRes.status, 200)
    assert.equal(defaultRes.json.data.tab, 'following')
    assert.equal(feedCalls[0].filters.tab, 'following')

    const discoverRes = await get('/api/posts/feed?tab=discover&page=2&limit=10')
    assert.equal(discoverRes.status, 200)
    assert.equal(discoverRes.json.data.tab, 'discover')
    assert.equal(discoverRes.json.data.posts[0].isFollowingAuthor, false)
    assert.equal(feedCalls[1].filters.tab, 'discover')
    assert.equal(feedCalls[1].filters.page, 2)
    assert.equal(feedCalls[1].filters.limit, 10)

    const invalidRes = await get('/api/posts/feed?tab=unknown')
    assert.equal(invalidRes.status, 400)
    assert.equal(invalidRes.json.error.code, 'VALIDATION_ERROR')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('post location validation trims strings, normalizes empty to null, rejects >100 chars, and persists cleanly', async () => {
  const {
    parseCreatePost,
    parseUpdatePost,
    parseFeedQuery,
  } = require('../src/validators/social')
  const { ValidationError } = require('../src/utils/authErrors')

  assert.deepEqual(
    parseCreatePost({ content: 'Sunrise at Lekki', location: '  Lagos, Nigeria  ' }),
    { content: 'Sunrise at Lekki', location: 'Lagos, Nigeria' },
  )
  assert.deepEqual(
    parseCreatePost({ content: 'No tag', location: '   ' }),
    { content: 'No tag', location: null },
  )
  assert.deepEqual(
    parseUpdatePost({ location: '  Obudu Mountain Resort  ' }),
    { location: 'Obudu Mountain Resort' },
  )
  assert.deepEqual(
    parseFeedQuery({ tab: 'discover', location: '  Zanzibar  ' }),
    { page: 1, limit: 20, tab: 'discover', location: 'Zanzibar' },
  )
  assert.throws(
    () => parseCreatePost({ content: 'Too long', location: 'a'.repeat(101) }),
    ValidationError,
  )

  const createdRecord = createPostRecord({ location: 'Lagos, Nigeria' })
  const { service, calls } = createService({ post: createdRecord })
  const created = await service.createPost(OWNER_ID, {
    content: 'Sunrise at Lekki',
    location: 'Lagos, Nigeria',
  })

  assert.equal(calls.postCreate[0].location, 'Lagos, Nigeria')
  assert.equal(created.location, 'Lagos, Nigeria')
})

test('listFeedPosts filters case-insensitively by location on Discover (Postgres iLike and SQLite like)', async () => {
  const lagosPost = createPostRecord({
    id: '44444444-4444-4444-8444-444444444471',
    location: 'Lagos, Nigeria',
  })
  const abujaPost = createPostRecord({
    id: '44444444-4444-4444-8444-444444444472',
    location: 'Abuja',
  })

  const { service, calls } = createService({
    postsResult: { count: 1, rows: [lagosPost, abujaPost] },
  })

  const pgResult = await service.listFeedPosts(OWNER_ID, {
    tab: 'discover',
    location: 'lagos',
    page: 1,
    limit: 20,
  })
  assert.equal(calls.postFindAndCountAll[0].where.location[Op.iLike], '%lagos%')
  assert.equal(pgResult.posts.length, 1)
  assert.equal(pgResult.posts[0].location, 'Lagos, Nigeria')

  // Verify SQLite dialect fallback uses Op.like
  const sqliteCalls = []
  const sqliteService = createPostService({
    Post: {
      sequelize: { getDialect: () => 'sqlite' },
      async findAndCountAll(options) {
        sqliteCalls.push(options)
        return { count: 1, rows: [lagosPost] }
      },
    },
    Follow: { async findAll() { return [] } },
    User: {},
    Destination: {},
    DestinationImage: {},
  })
  const sqliteResult = await sqliteService.listFeedPosts(OWNER_ID, {
    tab: 'discover',
    location: 'Lagos',
    page: 1,
    limit: 20,
  })
  assert.equal(sqliteCalls[0].where.location[Op.like], '%Lagos%')
  assert.equal(sqliteResult.posts.length, 1)
})

test('authenticated non-identity-verified users can save, list saved posts with location, and unsave posts', async () => {
  const http = require('node:http')
  const express = require('express')
  const { createPostsRouter } = require('../src/routes/posts')
  const { getCsrfToken } = require('../src/utils/csrf')
  const errorHandler = require('../src/middlewares/errorHandler')

  const savedPostId = '44444444-4444-4444-8444-444444444444'
  const savedSet = new Set()
  const postRecord = createPostRecord({
    id: savedPostId,
    location: 'Zanzibar',
  })
  const unverifiedIdentityUser = {
    id: OWNER_ID,
    role: 'user',
    status: 'active',
    authVersion: 1,
    emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
    identityVerificationStatus: 'unverified',
  }

  const realPostService = createPostService({
    Post: {
      async findOne({ where }) {
        return where.id === savedPostId ? postRecord : null
      },
    },
    PostLike: { async findAll() { return [] } },
    SavedPost: {
      async findOrCreate({ where }) {
        savedSet.add(where.postId)
        return [where, true]
      },
      async destroy({ where }) {
        return savedSet.delete(where.postId) ? 1 : 0
      },
      async findAll() {
        return [...savedSet].map((id) => ({ postId: id }))
      },
      async findAndCountAll() {
        const rows = savedSet.has(savedPostId)
          ? [{ id: 'save-row-1', postId: savedPostId, post: postRecord }]
          : []
        return { count: rows.length, rows }
      },
    },
    Follow: {},
    User: {},
    Destination: {},
    DestinationImage: {},
  })

  const csrfSecret = 'b'.repeat(64)
  const csrfToken = getCsrfToken({ csrfSecret })
  const router = createPostsRouter({
    User: {
      async findByPk(id) {
        return id === OWNER_ID ? unverifiedIdentityUser : null
      },
    },
    postService: realPostService,
    commentService: {},
    sessions: { async destroySession() { return { destroyed: true } } },
    nodeEnv: 'test',
  })

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    const now = Date.now()
    req.session = {
      userId: OWNER_ID,
      roleAtLogin: 'user',
      authVersion: 1,
      createdAt: now,
      lastSeenAt: now,
      absoluteExpiresAt: now + 60_000,
      csrfSecret,
    }
    next()
  })
  app.use('/api/posts', router)
  app.use(errorHandler)

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })

  const send = (method, path, headers = {}) =>
    new Promise((resolve, reject) => {
      const { port } = server.address()
      const req = http.request({ hostname: '127.0.0.1', port, path, method, headers }, (res) => {
        let raw = ''
        res.on('data', (chunk) => { raw += chunk })
        res.on('end', () => resolve({ status: res.statusCode, json: raw ? JSON.parse(raw) : null }))
      })
      req.on('error', reject)
      req.end()
    })

  try {
    const saveRes = await send('POST', `/api/posts/${savedPostId}/save`, { 'X-CSRF-Token': csrfToken })
    assert.equal(saveRes.status, 200)
    assert.equal(saveRes.json.data.saved, true)

    const listRes = await send('GET', '/api/posts/saved')
    assert.equal(listRes.status, 200)
    assert.equal(listRes.json.data.posts.length, 1)
    assert.equal(listRes.json.data.posts[0].location, 'Zanzibar')
    assert.equal(listRes.json.data.posts[0].isSaved, true)

    const unsaveRes = await send('DELETE', `/api/posts/${savedPostId}/save`, { 'X-CSRF-Token': csrfToken })
    assert.equal(unsaveRes.status, 200)
    assert.equal(unsaveRes.json.data.saved, false)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
