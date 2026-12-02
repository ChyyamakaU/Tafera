'use strict'

process.env.NODE_ENV = 'test'
process.env.SESSION_SECRET = 'test-only-session-secret-0123456789abcdef'

const http = require('node:http')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')

const { createBlockService, getBlockedUserIds } = require('../src/services/blockService')
const { createPostService } = require('../src/services/postService')
const { createCommentService } = require('../src/services/commentService')
const { createProfileService } = require('../src/services/profileService')
const { createFollowService } = require('../src/services/followService')
const { createSearchService } = require('../src/services/searchService')
const { createMessagingService } = require('../src/services/messagingService')
const { createReportService } = require('../src/services/reportService')
const { createBlocksRouter } = require('../src/routes/blocks')
const { createReportsRouter } = require('../src/routes/reports')
const {
  CannotBlockSelfError,
  CannotBlockSystemAccountError,
} = require('../src/utils/blockErrors')
const { ProfileNotFoundError } = require('../src/utils/profileErrors')
const { PostNotFoundError } = require('../src/utils/socialErrors')
const { UserBlockedMessagingError } = require('../src/utils/messageErrors')
const { ReportDuplicateError, ReportSelfReportError } = require('../src/utils/reportErrors')
const { parseCreateReport } = require('../src/validators/report')
const { getCsrfToken } = require('../src/utils/csrf')
const errorHandler = require('../src/middlewares/errorHandler')

const ALICE_ID = '11111111-1111-4111-8111-111111111111'
const BOB_ID = '22222222-2222-4222-8222-222222222222'
const CAROL_ID = '33333333-3333-4333-8333-333333333333'
const SYSTEM_ID = '44444444-4444-4444-8444-444444444444'
const POST_BY_BOB_ID = '55555555-5555-4555-8555-555555555551'
const POST_BY_CAROL_ID = '55555555-5555-4555-8555-555555555552'
const CONV_ALICE_BOB_ID = '66666666-6666-4666-8666-666666666661'

const makeUser = (id, fullName, overrides = {}) => ({
  id,
  fullName,
  username: fullName.toLowerCase().replace(/\s+/g, '_'),
  email: `${fullName.toLowerCase().replace(/\s+/g, '.')}@example.com`,
  profileImage: null,
  bio: `${fullName} bio Lagos`,
  city: 'Lagos',
  state: 'Lagos',
  status: 'active',
  role: 'user',
  authVersion: 1,
  emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
  identityVerificationStatus: 'verified',
  preferences: { allowPrivateMessages: true, showOnlineStatus: true },
  lastActiveAt: new Date(),
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  ...overrides,
})

const createInMemoryBlockModel = () => {
  const rows = []
  return {
    rows,
    async findOrCreate({ where }) {
      const found = rows.find(
        (r) => r.blockerId === where.blockerId && r.blockedId === where.blockedId,
      )
      if (found) return [found, false]
      const created = {
        id: `blk-${rows.length + 1}`,
        blockerId: where.blockerId,
        blockedId: where.blockedId,
        createdAt: new Date(),
      }
      rows.push(created)
      return [created, true]
    },
    async findOne({ where }) {
      const conds = where[require('sequelize').Op.or]
      if (Array.isArray(conds)) {
        return (
          rows.find((r) =>
            conds.some((c) => r.blockerId === c.blockerId && r.blockedId === c.blockedId),
          ) || null
        )
      }
      return (
        rows.find(
          (r) => r.blockerId === where.blockerId && r.blockedId === where.blockedId,
        ) || null
      )
    },
    async findAll({ where }) {
      const conds = where[require('sequelize').Op.or]
      if (Array.isArray(conds)) {
        return rows.filter((r) =>
          conds.some(
            (c) =>
              (c.blockerId && r.blockerId === c.blockerId) ||
              (c.blockedId && r.blockedId === c.blockedId),
          ),
        )
      }
      return rows.filter((r) => r.blockerId === where.blockerId)
    },
    async destroy({ where }) {
      const before = rows.length
      for (let i = rows.length - 1; i >= 0; i -= 1) {
        if (
          rows[i].blockerId === where.blockerId &&
          rows[i].blockedId === where.blockedId
        ) {
          rows.splice(i, 1)
        }
      }
      return before - rows.length
    },
  }
}

test('blockService rejects self-blocking and @tafera, severs bidirectional follows, and lists/unblocks cleanly', async () => {
  const UserBlock = createInMemoryBlockModel()
  const follows = [
    { followerId: ALICE_ID, followingId: BOB_ID },
    { followerId: BOB_ID, followingId: ALICE_ID },
    { followerId: ALICE_ID, followingId: CAROL_ID },
  ]
  const usersById = new Map([
    [ALICE_ID, makeUser(ALICE_ID, 'Alice')],
    [BOB_ID, makeUser(BOB_ID, 'Bob')],
    [CAROL_ID, makeUser(CAROL_ID, 'Carol')],
    [
      SYSTEM_ID,
      makeUser(SYSTEM_ID, 'Tafera Team', {
        username: 'tafera',
        email: 'welcome@tafera.app',
      }),
    ],
  ])

  const User = {
    async findOne({ where }) {
      const u = usersById.get(where.id)
      return u && u.status === 'active' ? u : null
    },
  }
  const Follow = {
    async destroy({ where }) {
      const pairs = where[require('sequelize').Op.or] || []
      let removed = 0
      for (let i = follows.length - 1; i >= 0; i -= 1) {
        if (
          pairs.some(
            (p) =>
              follows[i].followerId === p.followerId &&
              follows[i].followingId === p.followingId,
          )
        ) {
          follows.splice(i, 1)
          removed += 1
        }
      }
      return removed
    },
  }

  // Hydrate blockedUser for listBlockedUsers
  const originalFindAll = UserBlock.findAll.bind(UserBlock)
  UserBlock.findAll = async (options) => {
    const matched = await originalFindAll(options)
    return matched.map((r) => ({ ...r, blockedUser: usersById.get(r.blockedId) }))
  }

  const service = createBlockService({ UserBlock, User, Follow })

  await assert.rejects(service.blockUser(ALICE_ID, ALICE_ID), CannotBlockSelfError)
  await assert.rejects(service.blockUser(ALICE_ID, SYSTEM_ID), CannotBlockSystemAccountError)

  const blocked = await service.blockUser(ALICE_ID, BOB_ID)
  assert.equal(blocked.blocked, true)
  assert.equal(blocked.user.id, BOB_ID)
  assert.equal(blocked.user.email, undefined)

  // Both Alice->Bob and Bob->Alice follows were removed; Alice->Carol stays intact
  assert.deepEqual(follows, [{ followerId: ALICE_ID, followingId: CAROL_ID }])

  // Bidirectional helper sees the block from both sides
  assert.deepEqual([...(await getBlockedUserIds(ALICE_ID, { UserBlock }))], [BOB_ID])
  assert.deepEqual([...(await getBlockedUserIds(BOB_ID, { UserBlock }))], [ALICE_ID])

  const listed = await service.listBlockedUsers(ALICE_ID)
  assert.equal(listed.length, 1)
  assert.equal(listed[0].id, BOB_ID)
  assert.ok(listed[0].blockedAt instanceof Date)

  await service.unblockUser(ALICE_ID, BOB_ID)
  assert.equal((await service.listBlockedUsers(ALICE_ID)).length, 0)
  assert.equal((await getBlockedUserIds(BOB_ID, { UserBlock })).size, 0)
})

test('bidirectional blocking hides users across feed, posts, comments, profiles, follows, search, and messaging — and unblocking restores access', async () => {
  const UserBlock = createInMemoryBlockModel()
  await UserBlock.findOrCreate({ where: { blockerId: ALICE_ID, blockedId: BOB_ID } })

  const alice = makeUser(ALICE_ID, 'Alice Lagos')
  const bob = makeUser(BOB_ID, 'Bob Lagos')
  const carol = makeUser(CAROL_ID, 'Carol Lagos')
  const usersById = new Map([
    [ALICE_ID, alice],
    [BOB_ID, bob],
    [CAROL_ID, carol],
  ])

  const bobPost = {
    id: POST_BY_BOB_ID,
    userId: BOB_ID,
    content: 'Bob post in Lagos',
    location: 'Lagos',
    author: bob,
    destination: null,
    images: [],
    createdAt: '2026-11-25T10:00:00.000Z',
    updatedAt: '2026-11-25T10:00:00.000Z',
  }
  const carolPost = {
    id: POST_BY_CAROL_ID,
    userId: CAROL_ID,
    content: 'Carol post in Lagos',
    location: 'Lagos',
    author: carol,
    destination: null,
    images: [],
    createdAt: '2026-11-25T11:00:00.000Z',
    updatedAt: '2026-11-25T11:00:00.000Z',
  }

  const User = {
    async findByPk(id) { return usersById.get(id) || null },
    async findOne({ where }) { return usersById.get(where.id) || null },
    async findAll() { return [alice, bob, carol] },
  }
  const Post = {
    async findOne({ where }) {
      return where.id === POST_BY_BOB_ID ? bobPost : where.id === POST_BY_CAROL_ID ? carolPost : null
    },
    async findAndCountAll() { return { count: 2, rows: [carolPost, bobPost] } },
    async findAll() { return [carolPost, bobPost] },
  }

  // 1. Feed, post detail, likes
  const postService = createPostService({
    Post,
    User,
    Destination: {},
    DestinationImage: {},
    Follow: { async findAll() { return [{ followingId: CAROL_ID }, { followingId: BOB_ID }] } },
    PostLike: { async findAll() { return [] }, async findOrCreate() { return [{}, true] }, async count() { return 1 } },
    SavedPost: { async findAll() { return [] } },
    UserBlock,
  })

  const aliceDiscover = await postService.listFeedPosts(ALICE_ID, { tab: 'discover', page: 1, limit: 20 })
  assert.deepEqual(aliceDiscover.posts.map((p) => p.id), [POST_BY_CAROL_ID])
  await assert.rejects(postService.getPost(POST_BY_BOB_ID, ALICE_ID), PostNotFoundError)
  await assert.rejects(postService.likePost(ALICE_ID, POST_BY_BOB_ID), PostNotFoundError)
  await assert.rejects(postService.listUserPosts(BOB_ID, { page: 1, limit: 20 }, ALICE_ID), ProfileNotFoundError)

  // 2. Comments
  const commentService = createCommentService({
    Comment: {
      async findAndCountAll() {
        return {
          count: 2,
          rows: [
            { id: 'c1', content: 'Bob comment', userId: BOB_ID, author: bob, createdAt: '2026-11-25T12:00:00.000Z', updatedAt: '2026-11-25T12:00:00.000Z' },
            { id: 'c2', content: 'Carol comment', userId: CAROL_ID, author: carol, createdAt: '2026-11-25T12:01:00.000Z', updatedAt: '2026-11-25T12:01:00.000Z' },
          ],
        }
      },
    },
    Post,
    User,
    UserBlock,
    Notification: {},
    sequelize: { async transaction(cb) { return cb({}) } },
  })
  const carolComments = await commentService.listComments(POST_BY_CAROL_ID, { page: 1, limit: 20 }, ALICE_ID)
  assert.deepEqual(carolComments.comments.map((c) => c.id), ['c2'])
  await assert.rejects(commentService.listComments(POST_BY_BOB_ID, { page: 1, limit: 20 }, ALICE_ID), PostNotFoundError)
  await assert.rejects(commentService.createComment(ALICE_ID, POST_BY_BOB_ID, { content: 'Hi' }), PostNotFoundError)

  // 3. Profiles & Discovery
  const profileService = createProfileService({ User, Follow: { async findAll() { return [] } }, UserBlock })
  await assert.rejects(profileService.getPublicProfile(BOB_ID, ALICE_ID), ProfileNotFoundError)
  await assert.rejects(profileService.getPublicProfile(ALICE_ID, BOB_ID), ProfileNotFoundError)
  const discoveredByBob = await profileService.discoverTravellers({ viewerUserId: BOB_ID, limit: 20 })
  assert.deepEqual(discoveredByBob.map((u) => u.id), [CAROL_ID])

  // 4. Follows
  const followService = createFollowService({
    Follow: { async findOne() { return null } },
    User,
    UserBlock,
    Notification: {},
    sequelize: { async transaction(cb) { return cb({}) } },
  })
  await assert.rejects(followService.createFollow(BOB_ID, ALICE_ID), ProfileNotFoundError)

  // 5. Search
  const searchService = createSearchService({
    User,
    Post,
    UserBlock,
    Follow: { async findAll() { return [] } },
    TourGuideProfile: {
      async findAll() {
        return [
          { id: 'g-bob', userId: BOB_ID, city: 'Lagos', state: 'Lagos', bio: 'Lagos guide', specialties: ['Tours'], languages: ['English'], verificationStatus: 'verified', user: bob },
          { id: 'g-carol', userId: CAROL_ID, city: 'Lagos', state: 'Lagos', bio: 'Lagos guide', specialties: ['Tours'], languages: ['English'], verificationStatus: 'verified', user: carol },
        ]
      },
    },
  })
  const searchRes = await searchService.search({ q: 'Lagos', type: 'all', limit: 10, viewerUserId: ALICE_ID })
  assert.deepEqual(searchRes.travellers.map((u) => u.id), [CAROL_ID])
  assert.deepEqual(searchRes.posts.map((p) => p.id), [POST_BY_CAROL_ID])
  assert.deepEqual(searchRes.guides.map((g) => g.userId), [CAROL_ID])

  // 6. Messaging
  const convRecord = {
    id: CONV_ALICE_BOB_ID,
    participantOneId: ALICE_ID,
    participantTwoId: BOB_ID,
    participantOne: alice,
    participantTwo: bob,
    isSystemConversation: false,
    status: 'accepted',
  }
  const messagingService = createMessagingService({
    User,
    UserBlock,
    Conversation: {
      async findByPk(id) { return id === CONV_ALICE_BOB_ID ? convRecord : null },
      async findAll() { return [convRecord] },
      async findOne() { return convRecord },
    },
    DirectMessage: {
      async findAll() { return [] },
      async findAndCountAll() { return { count: 0, rows: [] } },
      async update() { return [0] },
    },
  })
  await assert.rejects(
    messagingService.startOrGetConversation(BOB_ID, { recipientId: ALICE_ID, body: 'Hey' }),
    UserBlockedMessagingError,
  )
  await assert.rejects(
    messagingService.sendMessage(ALICE_ID, CONV_ALICE_BOB_ID, { body: 'Hey' }),
    UserBlockedMessagingError,
  )
  const bobInbox = await messagingService.listConversations(BOB_ID)
  assert.equal(bobInbox.conversations.length, 0)
  const bobRecipients = await messagingService.searchRecipients(BOB_ID, { search: '' })
  assert.deepEqual(bobRecipients.recipients.map((r) => r.id), [CAROL_ID])
  const threadView = await messagingService.getConversationMessages(ALICE_ID, CONV_ALICE_BOB_ID)
  assert.equal(threadView.conversation.isBlocked, true)

  // Unblocking restores access cleanly
  await UserBlock.destroy({ where: { blockerId: ALICE_ID, blockedId: BOB_ID } })
  const restoredPost = await postService.getPost(POST_BY_BOB_ID, ALICE_ID)
  assert.equal(restoredPost.id, POST_BY_BOB_ID)
  const restoredProfile = await profileService.getPublicProfile(ALICE_ID, BOB_ID)
  assert.equal(restoredProfile.id, ALICE_ID)
})

test('reports accept new reasons (hate_speech, scam_fraud) + details alias, prevent self-reporting posts & duplicates, and enforce admin auth', async () => {
  const parsed = parseCreateReport({
    targetType: 'post',
    targetId: POST_BY_BOB_ID,
    reason: 'scam_fraud',
    details: '  Suspicious tour payment link  ',
  })
  assert.equal(parsed.reason, 'scam_fraud')
  assert.equal(parsed.description, 'Suspicious tour payment link')

  let createdOnce = false
  const reportService = createReportService({
    User: { async findOne({ where }) { return { id: where.id } } },
    Post: {
      async findOne({ where }) {
        if (where.id === POST_BY_BOB_ID) return { id: POST_BY_BOB_ID, userId: BOB_ID }
        if (where.id === POST_BY_CAROL_ID) return { id: POST_BY_CAROL_ID, userId: ALICE_ID }
        return null
      },
    },
    Comment: { async findOne() { return null } },
    Trip: { async findOne() { return null } },
    Report: {
      async create(values) {
        if (createdOnce) {
          const dupErr = new Error('duplicate')
          dupErr.name = 'SequelizeUniqueConstraintError'
          dupErr.parent = { code: '23505', constraint: 'reports_reporter_target_active_idx' }
          throw dupErr
        }
        createdOnce = true
        return { id: '99999999-9999-4999-8999-999999999999', ...values, createdAt: new Date(), updatedAt: new Date() }
      },
      async findAndCountAll() { return { count: 0, rows: [] } },
    },
    sequelize: { async transaction(cb) { return cb({}) } },
  })

  // Self-reporting own post is blocked
  await assert.rejects(
    reportService.createReport(ALICE_ID, {
      targetType: 'post',
      targetId: POST_BY_CAROL_ID,
      reason: 'hate_speech',
    }),
    ReportSelfReportError,
  )

  // First report succeeds; duplicate pending report returns ReportDuplicateError (409)
  const first = await reportService.createReport(ALICE_ID, parsed)
  assert.equal(first.reason, 'scam_fraud')
  assert.equal(first.status, 'pending')
  await assert.rejects(reportService.createReport(ALICE_ID, parsed), ReportDuplicateError)

  // Router check: blocks router + reports admin authorization
  const csrfSecret = 'c'.repeat(64)
  const csrfToken = getCsrfToken({ csrfSecret })
  const alice = makeUser(ALICE_ID, 'Alice')
  const bob = makeUser(BOB_ID, 'Bob')
  const UserBlock = createInMemoryBlockModel()
  const blockService = createBlockService({
    UserBlock,
    User: { async findOne({ where }) { return where.id === BOB_ID ? bob : null } },
    Follow: { async destroy() { return 0 } },
  })
  const blocksRouter = createBlocksRouter({
    blockService,
    User: { async findByPk(id) { return id === ALICE_ID ? alice : null } },
    sessions: { async destroySession() { return { destroyed: true } } },
    nodeEnv: 'test',
  })
  const reportsRouter = createReportsRouter({
    reportService,
    User: { async findByPk(id) { return id === ALICE_ID ? alice : null } },
    sessions: { async destroySession() { return { destroyed: true } } },
    nodeEnv: 'test',
  })

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    const now = Date.now()
    req.session = {
      userId: ALICE_ID,
      roleAtLogin: 'user',
      authVersion: 1,
      createdAt: now,
      lastSeenAt: now,
      absoluteExpiresAt: now + 60_000,
      csrfSecret,
    }
    next()
  })
  app.use('/api/blocks', blocksRouter)
  app.use('/api/reports', reportsRouter)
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
    const blockRes = await send('POST', `/api/blocks/${BOB_ID}`, { 'X-CSRF-Token': csrfToken })
    assert.equal(blockRes.status, 200)
    assert.equal(blockRes.json.data.blocked, true)

    const unblockRes = await send('DELETE', `/api/blocks/${BOB_ID}`, { 'X-CSRF-Token': csrfToken })
    assert.equal(unblockRes.status, 200)
    assert.equal(unblockRes.json.data.blocked, false)

    // Non-admin cannot view admin report queue
    const forbiddenAdminRes = await send('GET', '/api/reports')
    assert.equal(forbiddenAdminRes.status, 403)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
