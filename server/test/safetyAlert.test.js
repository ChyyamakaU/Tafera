'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')

const { createSafetyAlertsRouter } = require('../src/routes/safetyAlerts')
const { createAdminRouter } = require('../src/routes/admin')
const {
  CONFIRM_EXTEND_MS,
  DEFAULT_TTL_MS,
  createSafetyAlertService,
} = require('../src/services/safetyAlertService')
const {
  toAdminSafetyAlert,
  toPublicSafetyAlert,
} = require('../src/utils/safeSafetyAlert')
const { deriveCsrfToken } = require('../src/utils/csrf')
const errorHandler = require('../src/middlewares/errorHandler')

const UNVERIFIED_ID = '11111111-1111-4111-8111-111111111111'
const VERIFIED_ID = '22222222-2222-4222-8222-222222222222'
const VOTER_1_ID = '33333333-3333-4333-8333-333333333333'
const VOTER_2_ID = '44444444-4444-4444-8444-444444444444'
const VOTER_3_ID = '55555555-5555-4555-8555-555555555555'
const ADMIN_ID = '66666666-6666-4666-8666-666666666666'
const ALERT_ID_1 = '77777777-7777-4777-8777-777777777777'
const ALERT_ID_2 = '88888888-8888-4888-8888-888888888888'

const makeSession = (userId, role = 'user') => {
  const now = Date.now()
  return {
    userId,
    roleAtLogin: role,
    authVersion: 1,
    createdAt: now,
    lastSeenAt: now,
    absoluteExpiresAt: now + 60_000,
    csrfSecret: 'c'.repeat(64),
  }
}

const requestJson = (server, { method = 'GET', path, headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const addr = server.address()
    const payload = body !== undefined ? JSON.stringify(body) : null
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers: {
          ...(payload
            ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
            : {}),
          ...headers,
        },
      },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let json = null
          try {
            json = text ? JSON.parse(text) : null
          } catch {
            json = text
          }
          resolve({ status: res.statusCode, body: json })
        })
      },
    )
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })

test('safeSafetyAlert hides reporter identity when hideReporterIdentity is true and strips sensitive fields', () => {
  const raw = {
    id: ALERT_ID_1,
    authorId: VERIFIED_ID,
    city: 'Lagos',
    state: 'Lagos',
    corridorOrLandmark: 'Lekki-Epe Expressway, Lagos',
    category: 'weather_flooding',
    severity: 'high_alert',
    title: 'Flash flooding slowing Lekki Phase 1 inbound lane',
    summary: 'Heavy downpour causing standstill traffic near Lekki Phase 1 gate.',
    status: 'active',
    isAdminVerified: false,
    hideReporterIdentity: true,
    confirmCount: 3,
    resolvedVoteCount: 0,
    flagCount: 0,
    expiresAt: new Date(Date.now() + DEFAULT_TTL_MS),
    author: {
      id: VERIFIED_ID,
      fullName: 'Ada Private',
      email: 'ada@example.com',
      username: 'ada_private',
      identityVerificationStatus: 'verified',
      identityNinLast4: '1234',
      identityNinHash: 'secret-hash',
      tourGuideProfile: { verificationStatus: 'verified' },
    },
  }

  const anonPublic = toPublicSafetyAlert(raw)
  assert.equal(anonPublic.author, null)
  assert.equal(anonPublic.reporterLabel, 'Verified Tour Guide')
  assert.equal(anonPublic.reporterBadge, 'Verified Tour Guide Report')
  assert.equal(JSON.stringify(anonPublic).includes('Ada Private'), false)
  assert.equal(JSON.stringify(anonPublic).includes('ada@example.com'), false)
  assert.equal(JSON.stringify(anonPublic).includes('secret-hash'), false)

  const namedPublic = toPublicSafetyAlert({ ...raw, hideReporterIdentity: false })
  assert.equal(namedPublic.author.fullName, 'Ada Private')
  assert.equal(namedPublic.author.isIdentityVerified, true)
  assert.equal(namedPublic.author.isVerifiedTourGuide, true)
  assert.equal(Object.hasOwn(namedPublic.author, 'email'), false)
  assert.equal(Object.hasOwn(namedPublic.author, 'identityNinLast4'), false)

  // Removed alerts are never serialized publicly
  assert.equal(toPublicSafetyAlert({ ...raw, status: 'removed' }), null)

  // Admin serializer exposes author email for accountability but never NIN
  const adminView = toAdminSafetyAlert(raw)
  assert.equal(adminView.author.email, 'ada@example.com')
  assert.equal(Object.hasOwn(adminView.author, 'identityNinHash'), false)
})

test('safetyAlerts and admin routers enforce identity gating, voting/expiry, resolution, and admin moderation', async () => {
  const fixedNow = new Date('2026-11-30T10:00:00.000Z')
  const users = new Map([
    [
      UNVERIFIED_ID,
      {
        id: UNVERIFIED_ID,
        fullName: 'Email Only Member',
        email: 'unverified@example.com',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'unverified',
      },
    ],
    [
      VERIFIED_ID,
      {
        id: VERIFIED_ID,
        fullName: 'Ada Verified',
        email: 'ada@example.com',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'verified',
      },
    ],
    [
      VOTER_1_ID,
      {
        id: VOTER_1_ID,
        fullName: 'Voter One',
        email: 'v1@example.com',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'unverified',
      },
    ],
    [
      VOTER_2_ID,
      {
        id: VOTER_2_ID,
        fullName: 'Voter Two',
        email: 'v2@example.com',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'unverified',
      },
    ],
    [
      VOTER_3_ID,
      {
        id: VOTER_3_ID,
        fullName: 'Voter Three',
        email: 'v3@example.com',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'unverified',
      },
    ],
    [
      ADMIN_ID,
      {
        id: ADMIN_ID,
        fullName: 'Safety Admin',
        email: 'admin@example.com',
        role: 'admin',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'verified',
      },
    ],
  ])

  const alerts = new Map()
  const votes = []
  let seq = 0

  const attachAlertUpdate = (record) => ({
    ...record,
    author: users.get(record.authorId) || null,
    async update(patch) {
      Object.assign(record, patch, { updatedAt: fixedNow })
      Object.assign(this, record)
      return this
    },
  })

  const fakeUserModel = {
    async findByPk(id) {
      return users.get(id) || null
    },
  }

  const fakeAlertModel = {
    async findAndCountAll({ where = {} } = {}) {
      let rows = [...alerts.values()]
      if (typeof where.status === 'string') {
        rows = rows.filter((a) => a.status === where.status)
      }
      if (where.flagCount) {
        rows = rows.filter((a) => a.flagCount > 0)
      }
      return { rows: rows.map(attachAlertUpdate), count: rows.length }
    },
    async findOne({ where = {} } = {}) {
      const match = [...alerts.values()].find((a) => {
        if (where.id && a.id !== where.id) return false
        if (where.status && typeof where.status === 'object' && a.status === 'removed') return false
        return true
      })
      return match ? attachAlertUpdate(match) : null
    },
    async create(payload) {
      seq += 1
      const id = seq === 1 ? ALERT_ID_1 : ALERT_ID_2
      const record = { id, ...payload, createdAt: fixedNow, updatedAt: fixedNow }
      alerts.set(id, record)
      return attachAlertUpdate(record)
    },
  }

  const fakeVoteModel = {
    async findAll({ where = {} } = {}) {
      return votes.filter((v) => !where.userId || v.userId === where.userId)
    },
    async findOne({ where = {} } = {}) {
      return (
        votes.find(
          (v) =>
            v.alertId === where.alertId &&
            v.userId === where.userId &&
            v.voteType === where.voteType,
        ) || null
      )
    },
    async create(payload) {
      votes.push(payload)
      return payload
    },
  }

  const safetyAlertService = createSafetyAlertService({
    SafetyAlert: fakeAlertModel,
    SafetyAlertVote: fakeVoteModel,
    User: fakeUserModel,
    auditLogService: { async recordAction() {} },
    now: () => fixedNow,
  })

  const sessions = new Map([
    ['unverified', makeSession(UNVERIFIED_ID, 'user')],
    ['verified', makeSession(VERIFIED_ID, 'user')],
    ['v1', makeSession(VOTER_1_ID, 'user')],
    ['v2', makeSession(VOTER_2_ID, 'user')],
    ['v3', makeSession(VOTER_3_ID, 'user')],
    ['admin', makeSession(ADMIN_ID, 'admin')],
  ])

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    const key = req.headers['x-test-session']
    if (key && sessions.has(key)) req.session = sessions.get(key)
    next()
  })

  app.use(
    '/api/safety-alerts',
    createSafetyAlertsRouter({ safetyAlertService, User: fakeUserModel }),
  )
  app.use(
    '/api/admin',
    createAdminRouter({
      adminService: {},
      tourGuideService: {},
      identityVerificationService: {},
      safetyAlertService,
      User: fakeUserModel,
    }),
  )
  app.use(errorHandler)

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })

  try {
    const csrf = (key) => deriveCsrfToken(sessions.get(key).csrfSecret)

    // 1. Unverified email-only user CANNOT publish a safety alert (403 IDENTITY_VERIFICATION_REQUIRED)
    const blockedCreate = await requestJson(server, {
      method: 'POST',
      path: '/api/safety-alerts',
      headers: { 'x-test-session': 'unverified', 'x-csrf-token': csrf('unverified') },
      body: {
        city: 'Abuja',
        state: 'Federal Capital Territory',
        corridorOrLandmark: 'Airport Road, Abuja',
        category: 'road_closure',
        severity: 'caution',
        title: 'Road works slowing Airport Road',
        summary: 'Expect 30-minute delays heading toward Nnamdi Azikiwe Airport.',
      },
    })
    assert.equal(blockedCreate.status, 403)
    assert.equal(blockedCreate.body.error.code, 'IDENTITY_VERIFICATION_REQUIRED')

    // 2. NIN + Selfie verified member CAN publish anonymously
    const created = await requestJson(server, {
      method: 'POST',
      path: '/api/safety-alerts',
      headers: { 'x-test-session': 'verified', 'x-csrf-token': csrf('verified') },
      body: {
        city: 'Lagos',
        state: 'Lagos',
        corridorOrLandmark: 'Lekki-Epe Expressway, Lagos',
        category: 'weather_flooding',
        severity: 'high_alert',
        title: 'Flooding near Lekki Phase 1 gate',
        summary: 'Water pooling across two lanes after heavy rainfall. Use alternate routes.',
        hideReporterIdentity: true,
      },
    })
    assert.equal(created.status, 201)
    assert.equal(created.body.data.alert.author, null)
    assert.equal(created.body.data.alert.reporterLabel, 'Verified Community Member')
    const initialExpires = new Date(created.body.data.alert.expiresAt).getTime()
    assert.equal(initialExpires, fixedNow.getTime() + DEFAULT_TTL_MS)

    // 3. Community confirm vote increments confirmCount and extends expiresAt by 12h
    const confirmRes = await requestJson(server, {
      method: 'POST',
      path: `/api/safety-alerts/${ALERT_ID_1}/vote`,
      headers: { 'x-test-session': 'v1', 'x-csrf-token': csrf('v1') },
      body: { voteType: 'confirm' },
    })
    assert.equal(confirmRes.status, 200)
    assert.equal(confirmRes.body.data.alert.confirmCount, 2)
    assert.equal(
      new Date(confirmRes.body.data.alert.expiresAt).getTime(),
      initialExpires + CONFIRM_EXTEND_MS,
    )

    // Duplicate confirm vote from same user is rejected (409)
    const dupVote = await requestJson(server, {
      method: 'POST',
      path: `/api/safety-alerts/${ALERT_ID_1}/vote`,
      headers: { 'x-test-session': 'v1', 'x-csrf-token': csrf('v1') },
      body: { voteType: 'confirm' },
    })
    assert.equal(dupVote.status, 409)

    // 4. Flag vote increments flagCount
    const flagRes = await requestJson(server, {
      method: 'POST',
      path: `/api/safety-alerts/${ALERT_ID_1}/vote`,
      headers: { 'x-test-session': 'v2', 'x-csrf-token': csrf('v2') },
      body: { voteType: 'flag' },
    })
    assert.equal(flagRes.status, 200)
    assert.equal(flagRes.body.data.alert.flagCount, 1)

    // 5. Non-author cannot call /resolve (403)
    const forbiddenResolve = await requestJson(server, {
      method: 'PATCH',
      path: `/api/safety-alerts/${ALERT_ID_1}/resolve`,
      headers: { 'x-test-session': 'v1', 'x-csrf-token': csrf('v1') },
    })
    assert.equal(forbiddenResolve.status, 403)

    // 6. Three 'resolved' community votes automatically mark alert resolved
    await requestJson(server, {
      method: 'POST',
      path: `/api/safety-alerts/${ALERT_ID_1}/vote`,
      headers: { 'x-test-session': 'v1', 'x-csrf-token': csrf('v1') },
      body: { voteType: 'resolved' },
    })
    await requestJson(server, {
      method: 'POST',
      path: `/api/safety-alerts/${ALERT_ID_1}/vote`,
      headers: { 'x-test-session': 'v2', 'x-csrf-token': csrf('v2') },
      body: { voteType: 'resolved' },
    })
    const thirdResolve = await requestJson(server, {
      method: 'POST',
      path: `/api/safety-alerts/${ALERT_ID_1}/vote`,
      headers: { 'x-test-session': 'v3', 'x-csrf-token': csrf('v3') },
      body: { voteType: 'resolved' },
    })
    assert.equal(thirdResolve.status, 200)
    assert.equal(thirdResolve.body.data.alert.status, 'resolved')

    // 7. Admin moderation: non-admin blocked (403); admin can verify and remove alerts
    const nonAdmin = await requestJson(server, {
      path: '/api/admin/safety-alerts',
      headers: { 'x-test-session': 'verified' },
    })
    assert.equal(nonAdmin.status, 403)

    const adminMod = await requestJson(server, {
      method: 'PATCH',
      path: `/api/admin/safety-alerts/${ALERT_ID_1}`,
      headers: { 'x-test-session': 'admin', 'x-csrf-token': csrf('admin') },
      body: { isAdminVerified: true, status: 'active' },
    })
    assert.equal(adminMod.status, 200)
    assert.equal(adminMod.body.data.alert.isAdminVerified, true)

    const publicFeed = await requestJson(server, { path: '/api/safety-alerts' })
    assert.equal(publicFeed.status, 200)
    assert.equal(publicFeed.body.data.alerts.length, 1)
    assert.equal(publicFeed.body.data.alerts[0].isAdminVerified, true)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
