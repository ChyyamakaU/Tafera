'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')

const { createPostService } = require('../src/services/postService')
const { createNotificationService } = require('../src/services/notificationService')
const {
  createNotificationCreationService,
} = require('../src/services/notificationCreationService')

const AUTHOR_ID = '11111111-1111-4111-8111-111111111111'
const LIKER_ID = '22222222-2222-4222-8222-222222222222'
const POST_ID = '33333333-3333-4333-8333-333333333333'

const createHarness = () => {
  const users = new Map([
    [
      AUTHOR_ID,
      {
        id: AUTHOR_ID,
        fullName: 'Adaeze Nwosu',
        username: 'adaeze',
        profileImage: 'https://example.com/adaeze.jpg',
        status: 'active',
        identityVerificationStatus: 'verified',
        preferences: {},
      },
    ],
    [
      LIKER_ID,
      {
        id: LIKER_ID,
        fullName: 'Chinedu Okafor',
        username: 'chinedu',
        profileImage: 'https://example.com/chinedu.jpg',
        status: 'active',
        identityVerificationStatus: 'verified',
        preferences: {},
      },
    ],
  ])

  const posts = new Map([
    [
      POST_ID,
      {
        id: POST_ID,
        userId: AUTHOR_ID,
        author: users.get(AUTHOR_ID),
        content: 'Sunrise over Yankari Game Reserve',
      },
    ],
  ])

  const postLikes = new Map()
  const notifications = []

  const wrapNotification = (row) => ({
    ...row,
    get() {
      return {
        ...row,
        actor: users.get(row.actorId) || null,
      }
    },
    async update(patch) {
      Object.assign(row, patch)
      return this
    },
  })

  const User = {
    async findByPk(id) {
      return users.get(id) || null
    },
  }

  const Post = {
    async findOne({ where }) {
      return posts.get(where.id) || null
    },
  }

  const PostLike = {
    async findOrCreate({ where }) {
      const key = `${where.userId}:${where.postId}`
      if (postLikes.has(key)) {
        return [postLikes.get(key), false]
      }
      const record = { id: crypto.randomUUID(), ...where }
      postLikes.set(key, record)
      return [record, true]
    },
    async destroy({ where }) {
      const key = `${where.userId}:${where.postId}`
      return postLikes.delete(key) ? 1 : 0
    },
    async count({ where }) {
      let total = 0
      for (const like of postLikes.values()) {
        if (like.postId === where.postId) total += 1
      }
      return total
    },
  }

  const Notification = {
    async findOne({ where }) {
      const matches = notifications.filter((row) =>
        Object.entries(where).every(([key, value]) => row[key] === value),
      )
      if (!matches.length) return null
      matches.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      return wrapNotification(matches[0])
    },
    async create(values) {
      const now = new Date()
      const row = {
        id: crypto.randomUUID(),
        isRead: false,
        readAt: null,
        createdAt: now,
        updatedAt: now,
        ...values,
      }
      notifications.push(row)
      return wrapNotification(row)
    },
    async count({ where }) {
      return notifications.filter((row) =>
        Object.entries(where).every(([key, value]) => row[key] === value),
      ).length
    },
    async findAndCountAll({ where, limit = 20, offset = 0 }) {
      const filtered = notifications
        .filter((row) =>
          Object.entries(where).every(([key, value]) => row[key] === value),
        )
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      return {
        count: filtered.length,
        rows: filtered.slice(offset, offset + limit).map(wrapNotification),
      }
    },
  }

  const notificationCreationService = createNotificationCreationService({
    Notification,
  })

  const postService = createPostService({
    Post,
    User,
    Destination: {},
    DestinationImage: {},
    PostImage: null,
    PostLike,
    SavedPost: {},
    Follow: {},
    Notification,
    notificationCreationService,
  })

  const notificationService = createNotificationService({
    Notification,
    User,
    TourGuideProfile: null,
  })

  return { notifications, postService, notificationService }
}

describe('Post like notifications', () => {
  it('creates a post_like notification with post reference and updates unread count when liking another user post', async () => {
    const { notifications, postService, notificationService } = createHarness()

    const result = await postService.likePost(LIKER_ID, POST_ID)
    assert.equal(result.liked, true)
    assert.equal(result.likeCount, 1)
    assert.equal(notifications.length, 1)

    const { unreadCount } = await notificationService.getUnreadCount(AUTHOR_ID)
    assert.equal(unreadCount, 1)

    const listed = await notificationService.listNotifications(AUTHOR_ID)
    assert.equal(listed.notifications.length, 1)
    assert.equal(listed.notifications[0].type, 'post_like')
    assert.equal(listed.notifications[0].referenceType, 'post')
    assert.equal(listed.notifications[0].referenceId, POST_ID)
    assert.equal(listed.notifications[0].message, 'Chinedu Okafor liked your post.')
    assert.equal(listed.notifications[0].actor.fullName, 'Chinedu Okafor')
    assert.equal(listed.notifications[0].actor.isIdentityVerified, true)
  })

  it('does NOT create a notification when a user likes their own post', async () => {
    const { notifications, postService, notificationService } = createHarness()

    const result = await postService.likePost(AUTHOR_ID, POST_ID)
    assert.equal(result.liked, true)
    assert.equal(notifications.length, 0)

    const { unreadCount } = await notificationService.getUnreadCount(AUTHOR_ID)
    assert.equal(unreadCount, 0)
  })

  it('prevents toggle spam by updating the existing like notification instead of inserting duplicates on unlike + re-like', async () => {
    const { notifications, postService, notificationService } = createHarness()

    await postService.likePost(LIKER_ID, POST_ID)
    assert.equal(notifications.length, 1)
    const firstId = notifications[0].id

    await postService.unlikePost(LIKER_ID, POST_ID)
    await postService.likePost(LIKER_ID, POST_ID)
    await postService.unlikePost(LIKER_ID, POST_ID)
    await postService.likePost(LIKER_ID, POST_ID)

    assert.equal(notifications.length, 1)
    assert.equal(notifications[0].id, firstId)

    const { unreadCount } = await notificationService.getUnreadCount(AUTHOR_ID)
    assert.equal(unreadCount, 1)
  })
})
