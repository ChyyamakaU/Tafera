'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')

const { createSettingsRouter } = require('../src/routes/settings')
const { createSettingsService } = require('../src/services/settingsService')
const {
  DEFAULT_USER_PREFERENCES,
  mergeUserPreferences,
  normalizeUserPreferences,
} = require('../src/utils/userPreferences')
const { deriveCsrfToken } = require('../src/utils/csrf')
const errorHandler = require('../src/middlewares/errorHandler')

const USER_ID = '11111111-1111-4111-8111-111111111111'
const TRIP_ID = '22222222-2222-4222-8222-222222222222'

const makeSession = (userId) => {
  const now = Date.now()
  return {
    userId,
    roleAtLogin: 'user',
    authVersion: 1,
    createdAt: now,
    lastSeenAt: now,
    absoluteExpiresAt: now + 60_000,
    csrfSecret: 'd'.repeat(64),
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
          resolve({ status: res.statusCode, headers: res.headers, body: json })
        })
      },
    )
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })

test('userPreferences normalizes defaults and safely merges partial updates', () => {
  assert.deepEqual(normalizeUserPreferences(null), DEFAULT_USER_PREFERENCES)
  assert.equal(DEFAULT_USER_PREFERENCES.emailMessageAlerts, true)

  const merged = mergeUserPreferences(
    { homeState: 'Lagos', notifications: { social: false } },
    {
      currency: 'USD',
      showOnlineStatus: false,
      allowPrivateMessages: false,
      emailMessageAlerts: false,
      notifications: { safetyAlerts: false },
    },
  )
  assert.equal(merged.homeState, 'Lagos')
  assert.equal(merged.currency, 'USD')
  assert.equal(merged.showOnlineStatus, false)
  assert.equal(merged.allowPrivateMessages, false)
  assert.equal(merged.emailMessageAlerts, false)
  assert.equal(merged.notifications.social, false)
  assert.equal(merged.notifications.safetyAlerts, false)
  assert.equal(merged.notifications.groupTrips, true)
})

test('settings router handles preferences, password change, NDPA export, and guarded account deletion', async () => {
  let activeGroupParticipants = 2
  let sessionDestroyed = false
  let accountDestroyed = false

  const userRecord = {
    id: USER_ID,
    fullName: 'Ada Settings',
    username: 'ada_ng',
    email: 'ada@example.com',
    passwordHash: 'hashed:OldPassword123!',
    role: 'user',
    status: 'active',
    authVersion: 1,
    emailVerifiedAt: new Date(),
    identityVerificationStatus: 'verified',
    identityNinLast4: '4321',
    identityNinHash: 'super-secret-nin-hash',
    identityRejectionReason: null,
    preferences: {},
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  }

  const attachUserMethods = (record) => ({
    ...record,
    async update(patch) {
      Object.assign(record, patch)
      Object.assign(this, record)
      return this
    },
    async destroy() {
      accountDestroyed = true
    },
  })

  const fakeUserModel = {
    scope() {
      return fakeUserModel
    },
    async findByPk(id) {
      if (accountDestroyed || id !== USER_ID) return null
      return attachUserMethods(userRecord)
    },
  }

  const fakeGuideModel = {
    async findOne() {
      return {
        id: 'guide-1',
        userId: USER_ID,
        city: 'Calabar',
        state: 'Cross River',
        bio: 'Guide bio',
        specialties: ['City Tours'],
        languages: ['English'],
        verificationStatus: 'verified',
        ninLast4: '4321',
        ninHash: 'guide-secret-nin-hash',
      }
    },
  }

  const fakeTripModel = {
    async findAll() {
      return [
        {
          id: TRIP_ID,
          title: 'Obudu Group Retreat',
          tripType: 'group',
          status: 'published',
          startDate: '2027-07-01',
          endDate: '2027-07-05',
        },
      ]
    },
  }

  const fakeParticipantModel = {
    async count() {
      return activeGroupParticipants
    },
  }

  const fakePasswords = {
    async verifyPassword(plain, hash) {
      return hash === `hashed:${plain}`
    },
    async hashPassword(plain) {
      return `hashed:${plain}`
    },
  }

  const fakeSessions = {
    async destroySession() {
      sessionDestroyed = true
      return { destroyed: true }
    },
  }

  const settingsService = createSettingsService({
    User: fakeUserModel,
    TourGuideProfile: fakeGuideModel,
    Trip: fakeTripModel,
    TripParticipant: fakeParticipantModel,
    ScrapbookJournal: { async findAll() { return [] } },
    Destination: { async findAll() { return [] } },
    SafetyAlert: { async findAll() { return [] } },
    passwords: fakePasswords,
    sessions: fakeSessions,
  })

  const session = makeSession(USER_ID)
  const csrfToken = deriveCsrfToken(session.csrfSecret)

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    if (req.headers['x-test-auth'] === 'true') req.session = session
    next()
  })
  app.use(
    '/api/settings',
    createSettingsRouter({
      settingsService,
      User: fakeUserModel,
      sessions: fakeSessions,
    }),
  )
  app.use(errorHandler)

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })

  try {
    // 1. Unauthenticated GET /api/settings returns 401
    const unauth = await requestJson(server, { path: '/api/settings' })
    assert.equal(unauth.status, 401)

    // 2. Authenticated GET /api/settings returns verification summary & defaults without hashes
    const getRes = await requestJson(server, {
      path: '/api/settings',
      headers: { 'x-test-auth': 'true' },
    })
    assert.equal(getRes.status, 200)
    assert.equal(getRes.body.data.settings.verification.isIdentityVerified, true)
    assert.equal(getRes.body.data.settings.verification.isVerifiedTourGuide, true)
    assert.equal(getRes.body.data.settings.verification.maskedNin, '*******4321')
    assert.equal(getRes.body.data.settings.preferences.currency, 'NGN')
    assert.equal(JSON.stringify(getRes.body).includes('super-secret-nin-hash'), false)
    assert.equal(JSON.stringify(getRes.body).includes('hashed:OldPassword123!'), false)

    // 3. PATCH /api/settings updates privacy, notifications, and travel preferences
    const patchRes = await requestJson(server, {
      method: 'PATCH',
      path: '/api/settings',
      headers: { 'x-test-auth': 'true', 'x-csrf-token': csrfToken },
      body: {
        profileVisibility: 'members_only',
        defaultAnonymousSafetyAlerts: true,
        allowRequestsFromVerifiedOnly: true,
        homeState: 'Cross River',
        homeCity: 'Calabar',
        currency: 'USD',
        notifications: { social: false, safetyAlerts: true },
      },
    })
    assert.equal(patchRes.status, 200)
    assert.equal(patchRes.body.data.settings.preferences.profileVisibility, 'members_only')
    assert.equal(patchRes.body.data.settings.preferences.defaultAnonymousSafetyAlerts, true)
    assert.equal(patchRes.body.data.settings.preferences.homeState, 'Cross River')
    assert.equal(patchRes.body.data.settings.preferences.currency, 'USD')
    assert.equal(patchRes.body.data.settings.preferences.notifications.social, false)
    assert.equal(patchRes.body.data.settings.preferences.notifications.groupTrips, true)

    // 4. POST /api/settings/change-password rejects wrong current password and updates valid one
    const badPw = await requestJson(server, {
      method: 'POST',
      path: '/api/settings/change-password',
      headers: { 'x-test-auth': 'true', 'x-csrf-token': csrfToken },
      body: { currentPassword: 'WrongPassword1!', newPassword: 'BrandNewPassword123!' },
    })
    assert.equal(badPw.status, 401)

    const goodPw = await requestJson(server, {
      method: 'POST',
      path: '/api/settings/change-password',
      headers: { 'x-test-auth': 'true', 'x-csrf-token': csrfToken },
      body: { currentPassword: 'OldPassword123!', newPassword: 'BrandNewPassword123!' },
    })
    assert.equal(goodPw.status, 200)
    assert.equal(userRecord.passwordHash, 'hashed:BrandNewPassword123!')
    assert.equal(userRecord.authVersion, 2)
    assert.equal(session.authVersion, 2)

    // 5. GET /api/settings/export returns safe NDPA JSON export with attachment header
    const exportRes = await requestJson(server, {
      path: '/api/settings/export',
      headers: { 'x-test-auth': 'true' },
    })
    assert.equal(exportRes.status, 200)
    assert.match(exportRes.headers['content-disposition'], /tafera-data-export\.json/)
    assert.equal(exportRes.body.data.trips.length, 1)
    assert.equal(JSON.stringify(exportRes.body).includes('super-secret-nin-hash'), false)
    assert.equal(JSON.stringify(exportRes.body).includes('guide-secret-nin-hash'), false)
    assert.equal(JSON.stringify(exportRes.body).includes('hashed:BrandNewPassword123!'), false)

    // 6. DELETE /api/settings/account blocks while active group trip has confirmed participants (409)
    const blockedDelete = await requestJson(server, {
      method: 'DELETE',
      path: '/api/settings/account',
      headers: { 'x-test-auth': 'true', 'x-csrf-token': csrfToken },
      body: { currentPassword: 'BrandNewPassword123!', confirmation: 'DELETE' },
    })
    assert.equal(blockedDelete.status, 409)
    assert.equal(blockedDelete.body.error.code, 'ACTIVE_GROUP_TRIP_CONFLICT')

    // 7. Once no confirmed participants remain, account deletion succeeds and clears session
    activeGroupParticipants = 0
    const okDelete = await requestJson(server, {
      method: 'DELETE',
      path: '/api/settings/account',
      headers: { 'x-test-auth': 'true', 'x-csrf-token': csrfToken },
      body: { currentPassword: 'BrandNewPassword123!', confirmation: 'DELETE' },
    })
    assert.equal(okDelete.status, 200)
    assert.equal(accountDestroyed, true)
    assert.equal(sessionDestroyed, true)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
