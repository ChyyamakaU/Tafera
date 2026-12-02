'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const { Op } = require('sequelize')

const { createMessagingService } = require('../src/services/messagingService')
const { createEmailService } = require('../src/services/emailService')

const SENDER_ID = '11111111-1111-4111-8111-111111111111'
const RECIPIENT_ID = '22222222-2222-4222-8222-222222222222'
const SYSTEM_ID = '99999999-9999-4999-8999-999999999999'

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 25))

const createInMemoryMessagingHarness = ({
  users: initialUsers = [],
  conversations: initialConversations = [],
  initialNow = new Date('2026-12-02T12:00:00.000Z'),
  emailService,
} = {}) => {
  const users = new Map(initialUsers.map((u) => [u.id, { ...u }]))
  const conversations = new Map(
    initialConversations.map((c) => [c.id, { ...c }]),
  )
  const directMessages = new Map()
  let currentNow = new Date(initialNow.getTime())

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
      record.participantOneLastEmailAlertAt = this.participantOneLastEmailAlertAt ?? null
      record.participantTwoLastEmailAlertAt = this.participantTwoLastEmailAlertAt ?? null
      record.updatedAt = new Date(currentNow.getTime())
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
        if (where.id && u.id === where.id) return { ...u }
        if (where.username && u.username === where.username) return { ...u }
        if (where.email && u.email === where.email) return { ...u }
      }
      return null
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
    async create(payload) {
      const record = {
        id: payload.id || crypto.randomUUID(),
        participantOneId: payload.participantOneId,
        participantTwoId: payload.participantTwoId,
        isSystemConversation: Boolean(payload.isSystemConversation),
        status: payload.status || 'accepted',
        requestedById: payload.requestedById ?? null,
        respondedAt: payload.respondedAt ?? null,
        lastMessageAt: payload.lastMessageAt || new Date(currentNow.getTime()),
        lastMessagePreview: payload.lastMessagePreview || null,
        participantOneLastEmailAlertAt:
          payload.participantOneLastEmailAlertAt ?? null,
        participantTwoLastEmailAlertAt:
          payload.participantTwoLastEmailAlertAt ?? null,
        createdAt: new Date(currentNow.getTime()),
        updatedAt: new Date(currentNow.getTime()),
      }
      conversations.set(record.id, record)
      return wrapConversation(record)
    },
  }

  const DirectMessage = {
    async create(payload) {
      const record = {
        id: payload.id || crypto.randomUUID(),
        conversationId: payload.conversationId,
        senderId: payload.senderId,
        body: payload.body,
        readAt: payload.readAt ?? null,
        createdAt: new Date(currentNow.getTime()),
        updatedAt: new Date(currentNow.getTime()),
      }
      directMessages.set(record.id, record)
      return {
        ...record,
        get() {
          return { ...record }
        },
      }
    },
    async findAll({ where = {} } = {}) {
      let rows = [...directMessages.values()]
      if (where.conversationId && where.conversationId[Op.in]) {
        const set = new Set(where.conversationId[Op.in])
        rows = rows.filter((r) => set.has(r.conversationId))
      }
      if (where.senderId && where.senderId[Op.ne]) {
        rows = rows.filter((r) => r.senderId !== where.senderId[Op.ne])
      }
      if (where.readAt && Object.prototype.hasOwnProperty.call(where.readAt, Op.is)) {
        rows = rows.filter((r) => r.readAt === null)
      }
      return rows
    },
  }

  const service = createMessagingService({
    User,
    Conversation,
    DirectMessage,
    emailService,
    now: () => new Date(currentNow.getTime()),
  })

  return {
    service,
    users,
    conversations,
    advanceMs(ms) {
      currentNow = new Date(currentNow.getTime() + ms)
    },
  }
}

const makeActiveUser = (overrides = {}) => ({
  id: RECIPIENT_ID,
  fullName: 'Kemi Adeyemi',
  username: 'kemi',
  email: 'kemi@example.com',
  status: 'active',
  emailVerifiedAt: new Date('2026-10-01T00:00:00.000Z'),
  lastActiveAt: new Date('2026-12-02T11:40:00.000Z'), // 20 mins ago -> offline
  preferences: { emailMessageAlerts: true, showOnlineStatus: true },
  ...overrides,
})

const makeSender = (overrides = {}) => ({
  id: SENDER_ID,
  fullName: 'Tunde <Bakare> & Co',
  username: 'tunde',
  email: 'tunde@example.com',
  status: 'active',
  emailVerifiedAt: new Date('2026-10-01T00:00:00.000Z'),
  lastActiveAt: new Date('2026-12-02T11:59:30.000Z'),
  preferences: { emailMessageAlerts: true, showOnlineStatus: true },
  ...overrides,
})

describe('Offline email alerts for chat requests and replies', () => {
  it('sends an HTML-escaped request email with deep link when an offline verified user receives a new message request', async () => {
    const sent = []
    const emailService = createEmailService({
      transport: {
        async send(mail) {
          sent.push(mail)
          return { messageId: 'msg-req-1' }
        },
      },
      clientUrl: 'https://tafera.ng',
      fromAddress: 'no-reply@tafera.ng',
    })

    const { service, conversations } = createInMemoryMessagingHarness({
      users: [makeSender(), makeActiveUser()],
      emailService,
    })

    const result = await service.startOrGetConversation(SENDER_ID, {
      recipientId: RECIPIENT_ID,
      body: 'Hi Kemi! <script>alert("xss")</script> & let\'s visit Yankari!',
    })
    await flushMicrotasks()

    assert.equal(sent.length, 1)
    assert.equal(sent[0].to, 'kemi@example.com')
    assert.equal(
      sent[0].subject,
      'Tunde <Bakare> & Co sent you a message request on Tafera',
    )
    assert.match(
      sent[0].html,
      new RegExp(`https://tafera\\.ng/inbox\\?conversation=${result.conversation.id}`),
    )
    assert.match(sent[0].html, /https:\/\/tafera\.ng\/settings#notifications/)
    // Raw HTML tags must be escaped in HTML body
    assert.doesNotMatch(sent[0].html, /<script>/)
    assert.match(sent[0].html, /&lt;script&gt;alert\(&quot;xss&quot;\)&lt;\/script&gt;/)
    assert.match(sent[0].html, /Tunde &lt;Bakare&gt; &amp; Co/)
    // Plain-text version includes deep link and notification settings link
    assert.match(
      sent[0].text,
      new RegExp(`https://tafera\\.ng/inbox\\?conversation=${result.conversation.id}`),
    )
    assert.match(sent[0].text, /https:\/\/tafera\.ng\/settings#notifications/)

    // Cooldown timestamp persisted on the recipient's column
    const storedConv = conversations.get(result.conversation.id)
    assert.ok(storedConv.participantTwoLastEmailAlertAt instanceof Date)
    assert.equal(storedConv.participantOneLastEmailAlertAt, null)
  })

  it('sends a reply email with truncated ~140-char preview when an offline user gets a reply in an accepted chat', async () => {
    const sent = []
    const emailService = createEmailService({
      transport: {
        async send(mail) {
          sent.push(mail)
          return { messageId: 'msg-reply-1' }
        },
      },
      clientUrl: 'https://tafera.ng',
      fromAddress: 'no-reply@tafera.ng',
    })

    const convId = '33333333-3333-4333-8333-333333333333'
    const { service } = createInMemoryMessagingHarness({
      users: [makeSender({ fullName: 'Tunde Bakare' }), makeActiveUser()],
      conversations: [
        {
          id: convId,
          participantOneId: SENDER_ID,
          participantTwoId: RECIPIENT_ID,
          isSystemConversation: false,
          status: 'accepted',
          requestedById: SENDER_ID,
          respondedAt: new Date('2026-12-01T10:00:00.000Z'),
          lastMessageAt: new Date('2026-12-01T10:00:00.000Z'),
          lastMessagePreview: 'Initial hello',
          participantOneLastEmailAlertAt: null,
          participantTwoLastEmailAlertAt: null,
        },
      ],
      emailService,
    })

    const longMessage = 'A'.repeat(200)
    await service.sendMessage(SENDER_ID, convId, { body: longMessage })
    await flushMicrotasks()

    assert.equal(sent.length, 1)
    assert.equal(sent[0].subject, 'New message from Tunde Bakare on Tafera')
    assert.match(sent[0].text, /A{139}…/)
    assert.doesNotMatch(sent[0].text, /A{150}/)
    assert.match(sent[0].html, new RegExp(`/inbox\\?conversation=${convId}`))
  })

  it('does NOT send an email when the recipient is online (lastActiveAt within 5 min), even if showOnlineStatus is false', async () => {
    const sent = []
    const emailService = createEmailService({
      transport: {
        async send(mail) {
          sent.push(mail)
          return { messageId: 'unexpected' }
        },
      },
      clientUrl: 'https://tafera.ng',
    })

    const { service } = createInMemoryMessagingHarness({
      users: [
        makeSender({ fullName: 'Tunde Bakare' }),
        makeActiveUser({
          lastActiveAt: new Date('2026-12-02T11:57:00.000Z'), // 3 mins ago -> online
          preferences: { emailMessageAlerts: true, showOnlineStatus: false },
        }),
      ],
      emailService,
    })

    await service.startOrGetConversation(SENDER_ID, {
      recipientId: RECIPIENT_ID,
      body: 'Are you around for Calabar carnival?',
    })
    await flushMicrotasks()

    assert.equal(sent.length, 0)
  })

  it('does NOT send an email when recipient disabled emailMessageAlerts or has an unverified email', async () => {
    const sent = []
    const emailService = createEmailService({
      transport: {
        async send(mail) {
          sent.push(mail)
          return { messageId: 'unexpected' }
        },
      },
      clientUrl: 'https://tafera.ng',
    })

    // Case 1: opted out
    const harnessOptOut = createInMemoryMessagingHarness({
      users: [
        makeSender({ fullName: 'Tunde Bakare' }),
        makeActiveUser({
          preferences: { emailMessageAlerts: false },
        }),
      ],
      emailService,
    })
    await harnessOptOut.service.startOrGetConversation(SENDER_ID, {
      recipientId: RECIPIENT_ID,
      body: 'Checking in on Obudu trip.',
    })

    // Case 2: unverified email
    const harnessUnverified = createInMemoryMessagingHarness({
      users: [
        makeSender({ fullName: 'Tunde Bakare' }),
        makeActiveUser({
          emailVerifiedAt: null,
        }),
      ],
      emailService,
    })
    await harnessUnverified.service.startOrGetConversation(SENDER_ID, {
      recipientId: RECIPIENT_ID,
      body: 'Checking in on Obudu trip.',
    })

    await flushMicrotasks()
    assert.equal(sent.length, 0)
  })

  it('throttles rapid replies to at most 1 email per 30 minutes per conversation, then sends again after 30 minutes', async () => {
    const sent = []
    const emailService = createEmailService({
      transport: {
        async send(mail) {
          sent.push(mail)
          return { messageId: `msg-${sent.length}` }
        },
      },
      clientUrl: 'https://tafera.ng',
    })

    const convId = '44444444-4444-4444-8444-444444444444'
    const harness = createInMemoryMessagingHarness({
      users: [makeSender({ fullName: 'Tunde Bakare' }), makeActiveUser()],
      conversations: [
        {
          id: convId,
          participantOneId: SENDER_ID,
          participantTwoId: RECIPIENT_ID,
          isSystemConversation: false,
          status: 'accepted',
          requestedById: SENDER_ID,
          respondedAt: new Date('2026-12-01T10:00:00.000Z'),
          lastMessageAt: new Date('2026-12-01T10:00:00.000Z'),
          lastMessagePreview: 'Initial hello',
          participantOneLastEmailAlertAt: null,
          participantTwoLastEmailAlertAt: null,
        },
      ],
      emailService,
    })

    // 1st message at t=0 -> sends email #1
    await harness.service.sendMessage(SENDER_ID, convId, { body: 'First ping' })
    await flushMicrotasks()
    assert.equal(sent.length, 1)

    // 2nd message at t=+5m -> within 30m cooldown, suppressed
    harness.advanceMs(5 * 60 * 1000)
    await harness.service.sendMessage(SENDER_ID, convId, { body: 'Second ping' })
    await flushMicrotasks()
    assert.equal(sent.length, 1)

    // 3rd message at t=+29m -> still within 30m cooldown, suppressed
    harness.advanceMs(24 * 60 * 1000)
    await harness.service.sendMessage(SENDER_ID, convId, { body: 'Third ping' })
    await flushMicrotasks()
    assert.equal(sent.length, 1)

    // 4th message at t=+31m -> past 30m cooldown, sends email #2
    harness.advanceMs(2 * 60 * 1000)
    await harness.service.sendMessage(SENDER_ID, convId, { body: 'Follow-up after cooldown' })
    await flushMicrotasks()
    assert.equal(sent.length, 2)
    assert.match(sent[1].text, /Follow-up after cooldown/)
  })

  it('never fails or blocks message delivery when the email transport throws', async () => {
    let attempted = 0
    const originalWarn = console.warn
    const warnings = []
    console.warn = (...args) => warnings.push(args.join(' '))

    try {
      const emailService = createEmailService({
        transport: {
          async send() {
            attempted += 1
            throw new Error('SMTP connection refused')
          },
        },
        clientUrl: 'https://tafera.ng',
      })

      const { service } = createInMemoryMessagingHarness({
        users: [makeSender({ fullName: 'Tunde Bakare' }), makeActiveUser()],
        emailService,
      })

      const result = await service.startOrGetConversation(SENDER_ID, {
        recipientId: RECIPIENT_ID,
        body: 'Message should still succeed despite SMTP outage.',
      })
      await flushMicrotasks()

      assert.ok(result.conversation.id)
      assert.equal(
        result.message.body,
        'Message should still succeed despite SMTP outage.',
      )
      assert.equal(attempted, 1)
      assert.equal(warnings.length, 1)
      assert.match(warnings[0], /SMTP connection refused/)
    } finally {
      console.warn = originalWarn
    }
  })

  it('ignores @tafera system account recipients cleanly', async () => {
    const sent = []
    const emailService = createEmailService({
      transport: {
        async send(mail) {
          sent.push(mail)
          return { messageId: 'unexpected' }
        },
      },
    })
    const { service } = createInMemoryMessagingHarness({
      users: [
        makeSender(),
        makeActiveUser({
          id: SYSTEM_ID,
          username: 'tafera',
          email: 'welcome@tafera.ng',
        }),
      ],
      emailService,
    })

    // Starting a system conversation with body is read-only; without body does not email.
    await assert.rejects(
      () =>
        service.startOrGetConversation(SENDER_ID, {
          recipientId: SYSTEM_ID,
          body: 'Hello system',
        }),
      /read-only/i,
    )
    await flushMicrotasks()
    assert.equal(sent.length, 0)
  })
})
