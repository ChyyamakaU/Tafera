'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const crypto = require('node:crypto')
const express = require('express')
const { Op } = require('sequelize')

const {
  extractFirstName,
  buildWelcomeMessageBody,
  createWelcomeMessageService,
  SYSTEM_USER_EMAIL,
  SYSTEM_UNUSABLE_PASSWORD_HASH,
} = require('../src/services/welcomeMessageService')
const { createMessagingService } = require('../src/services/messagingService')
const { createMessagesRouter } = require('../src/routes/messages')
const { createAuthService } = require('../src/services/authService')
const { createAuthController } = require('../src/controllers/authController')
const passwordService = require('../src/services/passwordService')
const errorHandler = require('../src/middlewares/errorHandler')
const { getCsrfToken } = require('../src/utils/csrf')

const USER_A_ID = '11111111-1111-4111-8111-111111111111'
const USER_B_ID = '22222222-2222-4222-8222-222222222222'
const USER_C_ID = '33333333-3333-4333-8333-333333333333'
const USER_D_ID = '44444444-4444-4444-8444-444444444444'

const createInMemoryStore = (initialUsers = []) => {
  const users = new Map()
  const conversations = new Map()
  const directMessages = new Map()

  for (const u of initialUsers) {
    users.set(u.id, { ...u })
  }

  const wrapConversation = (record) => ({
    ...record,
    get() {
      return {
        ...record,
        participantOne: users.get(record.participantOneId) || null,
        participantTwo: users.get(record.participantTwoId) || null,
      }
    },
    async save() {
      record.status = this.status
      record.requestedById = this.requestedById
      record.respondedAt = this.respondedAt
      record.lastMessageAt = this.lastMessageAt
      record.lastMessagePreview = this.lastMessagePreview
      record.updatedAt = new Date()
      return this
    },
  })

  const User = {
    async findByPk(id) {
      const u = users.get(id)
      return u ? { ...u } : null
    },
    async findOne({ where = {} } = {}) {
      for (const u of users.values()) {
        if (where.username && u.username === where.username) return { ...u }
        if (where.email && u.email === where.email) return { ...u }
        if (where.id && u.id === where.id) return { ...u }
      }
      return null
    },
    async findAll({ where = {} } = {}) {
      let list = [...users.values()]
      if (where.id && where.id[Op.ne]) {
        list = list.filter((u) => u.id !== where.id[Op.ne])
      }
      if (where.status) {
        list = list.filter((u) => u.status === where.status)
      }
      return list.map((u) => ({ ...u }))
    },
    async create(payload) {
      const record = {
        id: payload.id || crypto.randomUUID(),
        fullName: payload.fullName,
        username: payload.username ?? null,
        email: payload.email,
        passwordHash: payload.passwordHash,
        bio: payload.bio ?? null,
        profileImage: payload.profileImage ?? null,
        role: payload.role || 'user',
        status: payload.status || 'active',
        authVersion: payload.authVersion || 1,
        emailVerifiedAt: payload.emailVerifiedAt ?? null,
        identityVerificationStatus:
          payload.identityVerificationStatus || 'unverified',
        preferences: payload.preferences || {},
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      users.set(record.id, record)
      return {
        ...record,
        async destroy() {
          users.delete(record.id)
        },
      }
    },
  }

  const Conversation = {
    async findByPk(id) {
      const rec = conversations.get(id)
      return rec ? wrapConversation(rec) : null
    },
    async findOne({ where = {} } = {}) {
      for (const rec of conversations.values()) {
        if (
          where.participantOneId &&
          where.participantTwoId &&
          rec.participantOneId === where.participantOneId &&
          rec.participantTwoId === where.participantTwoId
        ) {
          return wrapConversation(rec)
        }
      }
      return null
    },
    async findAll({ where = {} } = {}) {
      const orClauses = where[Op.or] || []
      const matched = [...conversations.values()].filter((rec) => {
        if (!orClauses.length) return true
        return orClauses.some(
          (clause) =>
            (clause.participantOneId &&
              rec.participantOneId === clause.participantOneId) ||
            (clause.participantTwoId &&
              rec.participantTwoId === clause.participantTwoId),
        )
      })
      matched.sort((a, b) => {
        const tA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0
        const tB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0
        return tB - tA
      })
      return matched.map(wrapConversation)
    },
    async create(payload) {
      for (const rec of conversations.values()) {
        if (
          rec.participantOneId === payload.participantOneId &&
          rec.participantTwoId === payload.participantTwoId
        ) {
          const err = new Error('Unique constraint')
          err.name = 'SequelizeUniqueConstraintError'
          throw err
        }
      }
      const record = {
        id: payload.id || crypto.randomUUID(),
        participantOneId: payload.participantOneId,
        participantTwoId: payload.participantTwoId,
        isSystemConversation: Boolean(payload.isSystemConversation),
        status: payload.status || 'accepted',
        requestedById: payload.requestedById ?? null,
        respondedAt: payload.respondedAt ?? null,
        lastMessageAt: payload.lastMessageAt ?? null,
        lastMessagePreview: payload.lastMessagePreview ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      conversations.set(record.id, record)
      return wrapConversation(record)
    },
  }

  const matchesMessageWhere = (msg, where = {}) => {
    if (where.conversationId) {
      if (typeof where.conversationId === 'string') {
        if (msg.conversationId !== where.conversationId) return false
      } else if (where.conversationId[Op.in]) {
        if (!where.conversationId[Op.in].includes(msg.conversationId)) return false
      }
    }
    if (where.senderId && where.senderId[Op.ne]) {
      if (msg.senderId === where.senderId[Op.ne]) return false
    }
    if (where.readAt && Object.prototype.hasOwnProperty.call(where.readAt, Op.is)) {
      if (where.readAt[Op.is] === null && msg.readAt !== null) return false
    }
    return true
  }

  let seq = 0
  const DirectMessage = {
    async create(payload) {
      seq += 1
      const record = {
        id: payload.id || crypto.randomUUID(),
        conversationId: payload.conversationId,
        senderId: payload.senderId,
        body: payload.body,
        readAt: payload.readAt ?? null,
        createdAt: new Date(Date.now() + seq * 1000),
        updatedAt: new Date(Date.now() + seq * 1000),
      }
      directMessages.set(record.id, record)
      return {
        ...record,
        get() {
          return { ...record, sender: users.get(record.senderId) || null }
        },
      }
    },
    async findAll({ where = {} } = {}) {
      return [...directMessages.values()]
        .filter((m) => matchesMessageWhere(m, where))
        .map((m) => ({
          ...m,
          sender: users.get(m.senderId) || null,
        }))
    },
    async count({ where = {} } = {}) {
      return [...directMessages.values()].filter((m) =>
        matchesMessageWhere(m, where),
      ).length
    },
    async update(values, { where = {} } = {}) {
      let updated = 0
      for (const m of directMessages.values()) {
        if (matchesMessageWhere(m, where)) {
          Object.assign(m, values)
          updated += 1
        }
      }
      return [updated]
    },
    async findAndCountAll({ where = {}, limit = 50, offset = 0 } = {}) {
      const matched = [...directMessages.values()]
        .filter((m) => matchesMessageWhere(m, where))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
      const sliced = matched.slice(offset, offset + limit).map((m) => ({
        ...m,
        sender: users.get(m.senderId) || null,
      }))
      return { rows: sliced, count: matched.length }
    },
  }

  return { users, conversations, directMessages, User, Conversation, DirectMessage }
}

const createHttpHarness = ({ store, activeUserIdRef }) => {
  const csrfSecret = 'd'.repeat(64)
  const csrfToken = getCsrfToken({ csrfSecret })

  const sessions = {
    async destroySession() {
      return { destroyed: true }
    },
  }

  const messagingService = createMessagingService({
    User: store.User,
    Conversation: store.Conversation,
    DirectMessage: store.DirectMessage,
    TourGuideProfile: null,
  })

  const router = createMessagesRouter({
    messagingService,
    sessions,
    User: store.User,
    nodeEnv: 'test',
  })

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    const uid = activeUserIdRef.current
    if (uid) {
      const nowMs = Date.now()
      req.session = {
        userId: uid,
        roleAtLogin: 'user',
        authVersion: 1,
        createdAt: nowMs,
        lastSeenAt: nowMs,
        absoluteExpiresAt: nowMs + 60_000,
        csrfSecret,
      }
    }
    next()
  })
  app.use('/api/messages', router)
  app.use(errorHandler)

  return { app, csrfToken }
}

const sendRequest = (server, method, path, { body, csrfToken } = {}) =>
  new Promise((resolve, reject) => {
    const payload = body !== undefined ? JSON.stringify(body) : null
    const headers = {}
    if (payload !== null) {
      headers['Content-Type'] = 'application/json'
      headers['Content-Length'] = Buffer.byteLength(payload)
    }
    if (csrfToken) {
      headers['X-CSRF-Token'] = csrfToken
    }
    const { port } = server.address()
    const req = http.request(
      { hostname: '127.0.0.1', port, path, method, headers },
      (res) => {
        let raw = ''
        res.on('data', (chunk) => {
          raw += chunk
        })
        res.on('end', () => {
          let json = null
          try {
            json = raw ? JSON.parse(raw) : null
          } catch {
            json = null
          }
          resolve({ status: res.statusCode, json })
        })
      },
    )
    req.on('error', reject)
    if (payload !== null) req.write(payload)
    req.end()
  })

describe('Welcome message personalization & idempotency', () => {
  it('extracts first name cleanly and falls back to Traveler', () => {
    assert.equal(extractFirstName('Chinedu Okafor'), 'Chinedu')
    assert.equal(extractFirstName('  Amina Bello-Sule  '), 'Amina')
    assert.equal(extractFirstName('   '), 'Traveler')
    assert.equal(extractFirstName(null), 'Traveler')
  })

  it('builds the exact official welcome message body with personalized first name', () => {
    const body = buildWelcomeMessageBody('Adaeze Nwosu')
    assert.equal(
      body,
      [
        'Welcome to Tafera, Adaeze!',
        '',
        'We’re glad to have you here. Tafera is built to help you discover Nigeria, plan memorable trips, and connect with a trusted community of travelers.',
        '',
        'Here’s how to get started:',
        '- Explore & Plan: Browse destinations across Nigeria, create your own personal trips, and document your journeys in Scrapbooks.',
        '- Get Verified: Complete your NIN & Selfie verification in your Profile to earn your Verified Member badge, organize Group Trips, and share City Safety Updates.',
        '- Travel with Confidence: Connect with verified local Tour Guides and check live Safety Alerts before you head out.',
        '',
        'If you ever need help, check your Settings or reach out to our team. Safe travels, and welcome to the community, adventurer!',
        '',
        '— The Tafera Team',
      ].join('\n'),
    )
  })

  it('delivers the welcome message exactly once from a non-loginable @tafera account', async () => {
    const store = createInMemoryStore([
      {
        id: USER_A_ID,
        fullName: 'Tunde Bakare',
        username: 'tundeb',
        email: 'tunde@example.com',
        status: 'active',
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'unverified',
        preferences: {},
      },
    ])

    const welcomeService = createWelcomeMessageService({
      User: store.User,
      Conversation: store.Conversation,
      DirectMessage: store.DirectMessage,
    })

    const first = await welcomeService.sendWelcomeMessageIfNeeded({
      id: USER_A_ID,
      fullName: 'Tunde Bakare',
      username: 'tundeb',
    })
    assert.equal(first.created, true)
    assert.equal(first.conversation.isSystemConversation, true)
    assert.match(first.message.body, /^Welcome to Tafera, Tunde!/)

    const systemAccount = await store.User.findOne({ where: { username: 'tafera' } })
    assert.ok(systemAccount)
    assert.equal(systemAccount.fullName, 'Tafera Team')
    assert.equal(systemAccount.email, SYSTEM_USER_EMAIL)
    assert.equal(systemAccount.passwordHash, SYSTEM_UNUSABLE_PASSWORD_HASH)
    // Verify the sentinel password hash can never authenticate via passwordService
    const canLogin = await passwordService.verifyPassword(
      'anything123!',
      systemAccount.passwordHash,
    )
    assert.equal(canLogin, false)

    // Calling again is strictly idempotent
    const second = await welcomeService.sendWelcomeMessageIfNeeded({
      id: USER_A_ID,
      fullName: 'Tunde Bakare',
      username: 'tundeb',
    })
    assert.equal(second.created, false)
    assert.equal(store.conversations.size, 1)
    assert.equal(store.directMessages.size, 1)
  })

  it('automatically triggers welcome message on register and verifyEmail without duplicating', async () => {
    const store = createInMemoryStore([])
    const welcomeService = createWelcomeMessageService({
      User: store.User,
      Conversation: store.Conversation,
      DirectMessage: store.DirectMessage,
    })

    const authService = createAuthService({
      User: store.User,
      TourGuideProfile: null,
      passwords: { hashPassword: async () => 'hashed', verifyPassword: async () => true },
      sessions: {
        createAuthenticatedSession: async (req) => {
          req.session = { csrfSecret: 'sec' }
        },
      },
      verifications: { sendInitialVerification: async () => ({ sent: true }) },
      welcomeMessages: welcomeService,
    })

    const req = { session: {} }
    const res = {}
    const registered = await authService.register(
      {
        fullName: 'Zainab Musa',
        email: 'zainab@example.com',
        password: 'Password123!',
      },
      { req, res },
    )
    assert.equal(store.conversations.size, 1)
    assert.equal(store.directMessages.size, 1)
    const [welcomeMsg] = [...store.directMessages.values()]
    assert.match(welcomeMsg.body, /^Welcome to Tafera, Zainab!/)

    // Now run verifyEmail via authController — idempotency guarantees still 1 message
    const controller = createAuthController({
      authService,
      verifications: {
        verify: async () => ({
          user: await store.User.findByPk(registered.user.id),
        }),
      },
      welcomeMessages: welcomeService,
      TourGuideProfile: null,
    })

    let statusCode = 0
    await new Promise((resolve, reject) => {
      const mockRes = {
        set() { return this },
        status(code) { statusCode = code; return this },
        json() { resolve(); return this },
      }
      controller.verifyEmail(
        { body: { token: 'a'.repeat(32) } },
        mockRes,
        (err) => (err ? reject(err) : resolve()),
      )
    })
    assert.equal(statusCode, 200)
    assert.equal(store.conversations.size, 1)
    assert.equal(store.directMessages.size, 1)
  })
})

describe('Direct Messages API (/api/messages)', () => {
  it('supports 1-on-1 conversations, unread counts, read-only system thread, and verified-only privacy gate', async () => {
    const store = createInMemoryStore([
      {
        id: USER_A_ID,
        fullName: 'Adaeze Nwosu',
        username: 'adaeze',
        email: 'adaeze@example.com',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'unverified',
        preferences: { allowRequestsFromVerifiedOnly: false },
      },
      {
        id: USER_B_ID,
        fullName: 'Kemi Adeyemi',
        username: 'kemi',
        email: 'kemi@example.com',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'verified',
        preferences: { allowRequestsFromVerifiedOnly: true },
      },
      {
        id: USER_C_ID,
        fullName: 'Ibrahim Danjuma',
        username: 'ibrahim',
        email: 'ibrahim@example.com',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'verified',
        preferences: { allowRequestsFromVerifiedOnly: false },
      },
      {
        id: USER_D_ID,
        fullName: 'Bola Tinubu-Travel',
        username: 'bola',
        email: 'bola@example.com',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'unverified',
        preferences: { allowRequestsFromVerifiedOnly: false },
      },
    ])

    const welcomeService = createWelcomeMessageService({
      User: store.User,
      Conversation: store.Conversation,
      DirectMessage: store.DirectMessage,
    })
    const { conversation: welcomeConv } =
      await welcomeService.sendWelcomeMessageIfNeeded(store.users.get(USER_A_ID))

    const activeUserIdRef = { current: USER_A_ID }
    const { app, csrfToken } = createHttpHarness({ store, activeUserIdRef })
    const server = await new Promise((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s))
    })

    try {
      // 1. User A sees 1 unread welcome message from Tafera Team
      const unreadBefore = await sendRequest(server, 'GET', '/api/messages/unread-count')
      assert.equal(unreadBefore.status, 200)
      assert.equal(unreadBefore.json.data.unreadCount, 1)

      const listRes = await sendRequest(server, 'GET', '/api/messages/conversations')
      assert.equal(listRes.status, 200)
      assert.equal(listRes.json.data.totalUnreadCount, 1)
      assert.equal(listRes.json.data.conversations.length, 1)
      assert.equal(listRes.json.data.conversations[0].isSystemConversation, true)
      assert.equal(listRes.json.data.conversations[0].otherParticipant.isOfficialSystem, true)
      assert.equal(listRes.json.data.conversations[0].otherParticipant.isOnline, false)
      assert.equal(Object.hasOwn(listRes.json.data.conversations[0].otherParticipant, 'lastActiveAt'), false)
      assert.equal(listRes.json.data.conversations[0].otherParticipant.fullName, 'Tafera Team')

      // 2. Opening the welcome thread marks it read
      const threadRes = await sendRequest(
        server,
        'GET',
        `/api/messages/conversations/${welcomeConv.id}`,
      )
      assert.equal(threadRes.status, 200)
      assert.equal(threadRes.json.data.messages.length, 1)
      assert.match(threadRes.json.data.messages[0].body, /^Welcome to Tafera, Adaeze!/)

      const unreadAfterWelcome = await sendRequest(server, 'GET', '/api/messages/unread-count')
      assert.equal(unreadAfterWelcome.json.data.unreadCount, 0)

      // 3. Replying to official read-only Tafera Team thread returns 403
      const replySystem = await sendRequest(
        server,
        'POST',
        `/api/messages/conversations/${welcomeConv.id}/messages`,
        { body: { body: 'Thanks!' }, csrfToken },
      )
      assert.equal(replySystem.status, 403)
      assert.equal(replySystem.json.error.code, 'SYSTEM_CONVERSATION_READ_ONLY')

      // 4. Messaging oneself returns 400
      const selfRes = await sendRequest(server, 'POST', '/api/messages/conversations', {
        body: { recipientId: USER_A_ID, body: 'Hello me' },
        csrfToken,
      })
      assert.equal(selfRes.status, 400)
      assert.equal(selfRes.json.error.code, 'CANNOT_MESSAGE_SELF')

      // 5. Unverified User A cannot message User B (allowRequestsFromVerifiedOnly: true)
      const blockedRes = await sendRequest(server, 'POST', '/api/messages/conversations', {
        body: { recipientId: USER_B_ID, body: 'Hi Kemi!' },
        csrfToken,
      })
      assert.equal(blockedRes.status, 403)
      assert.equal(blockedRes.json.error.code, 'VERIFIED_MEMBERS_ONLY')
      assert.equal(
        blockedRes.json.error.message,
        'This member only accepts messages from identity-verified members.',
      )

      // 6. Verified User C sends an intro chat request to User B -> starts as pending
      activeUserIdRef.current = USER_C_ID
      const missingIntro = await sendRequest(server, 'POST', '/api/messages/conversations', {
        body: { recipientId: USER_B_ID },
        csrfToken,
      })
      assert.equal(missingIntro.status, 400)
      assert.equal(missingIntro.json.error.code, 'VALIDATION_ERROR')

      const startCB = await sendRequest(server, 'POST', '/api/messages/conversations', {
        body: { recipientId: USER_B_ID, body: 'Hello Kemi, excited for the Yankari trip!' },
        csrfToken,
      })
      assert.equal(startCB.status, 201)
      const cbConvId = startCB.json.data.conversation.id
      assert.equal(startCB.json.data.conversation.status, 'pending')
      assert.equal(startCB.json.data.conversation.requestedById, USER_C_ID)
      assert.equal(
        startCB.json.data.message.body,
        'Hello Kemi, excited for the Yankari trip!',
      )

      // Initiator cannot send follow-ups while pending
      const followUpWhilePending = await sendRequest(
        server,
        'POST',
        `/api/messages/conversations/${cbConvId}/messages`,
        { body: { body: 'Ping again!' }, csrfToken },
      )
      assert.equal(followUpWhilePending.status, 403)
      assert.equal(followUpWhilePending.json.error.code, 'CHAT_REQUEST_PENDING')

      // Initiator cannot accept their own request
      const selfAccept = await sendRequest(
        server,
        'POST',
        `/api/messages/conversations/${cbConvId}/accept`,
        { csrfToken },
      )
      assert.equal(selfAccept.status, 403)
      assert.equal(selfAccept.json.error.code, 'CHAT_REQUEST_ACTION_FORBIDDEN')

      // 7. User B sees 1 pending incoming request in unread-count & conversations list
      activeUserIdRef.current = USER_B_ID
      const unreadB = await sendRequest(server, 'GET', '/api/messages/unread-count')
      assert.equal(unreadB.json.data.unreadCount, 1)
      assert.equal(unreadB.json.data.pendingRequestCount, 1)

      const listB = await sendRequest(server, 'GET', '/api/messages/conversations')
      assert.equal(listB.status, 200)
      assert.equal(listB.json.data.pendingRequestCount, 1)
      assert.equal(listB.json.data.incomingRequests.length, 1)
      assert.equal(listB.json.data.incomingRequests[0].id, cbConvId)

      // Recipient cannot reply before accepting
      const replyBeforeAccept = await sendRequest(
        server,
        'POST',
        `/api/messages/conversations/${cbConvId}/messages`,
        { body: { body: 'Hi!' }, csrfToken },
      )
      assert.equal(replyBeforeAccept.status, 403)
      assert.equal(replyBeforeAccept.json.error.code, 'CHAT_REQUEST_PENDING')

      // Recipient accepts the chat request
      const acceptRes = await sendRequest(
        server,
        'POST',
        `/api/messages/conversations/${cbConvId}/accept`,
        { csrfToken },
      )
      assert.equal(acceptRes.status, 200)
      assert.equal(acceptRes.json.data.conversation.status, 'accepted')
      assert.ok(acceptRes.json.data.conversation.respondedAt)

      const unreadBAfter = await sendRequest(server, 'GET', '/api/messages/unread-count')
      assert.equal(unreadBAfter.json.data.unreadCount, 0)
      assert.equal(unreadBAfter.json.data.pendingRequestCount, 0)

      // Canonical lookup returns the SAME accepted conversation
      const startBC = await sendRequest(server, 'POST', '/api/messages/conversations', {
        body: { recipientId: USER_C_ID },
        csrfToken,
      })
      assert.equal(startBC.status, 201)
      assert.equal(startBC.json.data.conversation.id, cbConvId)

      // 8. User B replies in the accepted thread
      const replyB = await sendRequest(
        server,
        'POST',
        `/api/messages/conversations/${cbConvId}/messages`,
        { body: { body: 'See you in Bauchi!' }, csrfToken },
      )
      assert.equal(replyB.status, 201)
      assert.equal(replyB.json.data.conversation.lastMessagePreview, 'See you in Bauchi!')

      // 9. When User B pauses private messages (allowPrivateMessages: false),
      // incoming messages on BOTH existing accepted chats AND new requests are blocked (403 PRIVATE_MESSAGES_DISABLED),
      // while existing history remains readable and official @tafera welcome message still succeeds!
      store.users.get(USER_B_ID).preferences = {
        ...store.users.get(USER_B_ID).preferences,
        allowPrivateMessages: false,
      }

      activeUserIdRef.current = USER_C_ID
      const pausedExisting = await sendRequest(
        server,
        'POST',
        `/api/messages/conversations/${cbConvId}/messages`,
        { body: { body: 'Are you still going?' }, csrfToken },
      )
      assert.equal(pausedExisting.status, 403)
      assert.equal(pausedExisting.json.error.code, 'PRIVATE_MESSAGES_DISABLED')
      assert.equal(
        pausedExisting.json.error.message,
        'This member has paused private messages.',
      )

      const readHistoryWhilePaused = await sendRequest(
        server,
        'GET',
        `/api/messages/conversations/${cbConvId}`,
      )
      assert.equal(readHistoryWhilePaused.status, 200)
      assert.equal(readHistoryWhilePaused.json.data.conversation.recipientAcceptsPrivateMessages, false)

      // Official @tafera welcome message bypasses allowPrivateMessages: false
      const welcomeWhilePaused = await welcomeService.sendWelcomeMessageIfNeeded(
        store.users.get(USER_B_ID),
      )
      assert.equal(welcomeWhilePaused.created, true)

      // New request to a paused member is also blocked with 403 PRIVATE_MESSAGES_DISABLED
      activeUserIdRef.current = USER_D_ID
      const pausedNewRequest = await sendRequest(server, 'POST', '/api/messages/conversations', {
        body: { recipientId: USER_B_ID, body: 'Hey Kemi!' },
        csrfToken,
      })
      assert.equal(pausedNewRequest.status, 403)
      assert.equal(pausedNewRequest.json.error.code, 'PRIVATE_MESSAGES_DISABLED')

      // 10. Declined chat request blocks further messages with 403 CHAT_REQUEST_DECLINED
      const startDC = await sendRequest(server, 'POST', '/api/messages/conversations', {
        body: { recipientId: USER_C_ID, body: 'Hi Ibrahim!' },
        csrfToken,
      })
      assert.equal(startDC.status, 201)
      const dcConvId = startDC.json.data.conversation.id

      activeUserIdRef.current = USER_C_ID
      const declineRes = await sendRequest(
        server,
        'POST',
        `/api/messages/conversations/${dcConvId}/decline`,
        { csrfToken },
      )
      assert.equal(declineRes.status, 200)
      assert.equal(declineRes.json.data.conversation.status, 'declined')

      activeUserIdRef.current = USER_D_ID
      const afterDecline = await sendRequest(
        server,
        'POST',
        `/api/messages/conversations/${dcConvId}/messages`,
        { body: { body: 'Please reply' }, csrfToken },
      )
      assert.equal(afterDecline.status, 403)
      assert.equal(afterDecline.json.error.code, 'CHAT_REQUEST_DECLINED')

      // 11. Non-participant User D gets 403 on User B/C conversation
      const forbiddenD = await sendRequest(
        server,
        'GET',
        `/api/messages/conversations/${cbConvId}`,
      )
      assert.equal(forbiddenD.status, 403)
      assert.equal(forbiddenD.json.error.code, 'CONVERSATION_FORBIDDEN')
    } finally {
      await new Promise((resolve) => server.close(resolve))
    }
  })
})
