'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')

const { createIdentityVerificationRouter } = require('../src/routes/identityVerification')
const { createAdminRouter } = require('../src/routes/admin')
const { createTripsRouter } = require('../src/routes/trips')
const { createGroupTripsRouter } = require('../src/routes/groupTrips')
const {
  createIdentityVerificationService,
  toAdminIdentityVerification,
  toOwnerIdentityVerification,
} = require('../src/services/identityVerificationService')
const { createTourGuideService, hashNin } = require('../src/services/tourGuideService')
const { toPublicProfile, toPublicUser } = require('../src/utils/safeUser')
const { deriveCsrfToken } = require('../src/utils/csrf')
const errorHandler = require('../src/middlewares/errorHandler')

const UNVERIFIED_MEMBER_ID = '11111111-1111-4111-8111-111111111111'
const VERIFIED_MEMBER_ID = '22222222-2222-4222-8222-222222222222'
const ADMIN_ID = '33333333-3333-4333-8333-333333333333'
const GUIDE_PROFILE_ID = '44444444-4444-4444-8444-444444444444'

const VALID_JPEG_BUFFER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46])

const makeSession = (userId, role = 'user') => {
  const now = Date.now()
  return {
    userId,
    roleAtLogin: role,
    authVersion: 1,
    createdAt: now,
    lastSeenAt: now,
    absoluteExpiresAt: now + 60_000,
    csrfSecret: 'b'.repeat(64),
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

test('serializers keep NIN/selfie strictly private and separate email login from identity badges', () => {
  const emailOnlyUser = {
    id: UNVERIFIED_MEMBER_ID,
    fullName: 'Email Only User',
    email: 'emailonly@example.com',
    role: 'user',
    status: 'active',
    emailVerifiedAt: new Date(),
    identityVerificationStatus: 'pending',
    identityNinLast4: '4321',
    identityNinHash: 'secret-hash',
    identitySelfieUrl: 'https://res.cloudinary.com/demo/image/upload/v1/private-selfie.jpg',
    identityRejectionReason: 'Blurry photo',
  }

  const publicProfile = toPublicProfile(emailOnlyUser)
  assert.equal(publicProfile.isIdentityVerified, false)
  assert.equal(publicProfile.isVerifiedTourGuide, false)
  for (const forbidden of [
    'emailVerified',
    'identityVerificationStatus',
    'identityNinLast4',
    'identityNinHash',
    'identitySelfieUrl',
    'identityRejectionReason',
  ]) {
    assert.equal(Object.hasOwn(publicProfile, forbidden), false)
  }

  const authedUser = toPublicUser(emailOnlyUser)
  assert.equal(authedUser.emailVerified, true)
  assert.equal(authedUser.isIdentityVerified, false)
  assert.equal(authedUser.identityVerificationStatus, 'pending')
  assert.equal(Object.hasOwn(authedUser, 'identityNinHash'), false)
  assert.equal(Object.hasOwn(authedUser, 'identityNinLast4'), false)
  assert.equal(Object.hasOwn(authedUser, 'identitySelfieUrl'), false)

  const ownerView = toOwnerIdentityVerification(emailOnlyUser)
  assert.equal(ownerView.maskedNin, '*******4321')
  assert.equal(ownerView.isIdentityVerified, false)
  assert.equal(Object.hasOwn(ownerView, 'identityNinHash'), false)

  const adminView = toAdminIdentityVerification(emailOnlyUser)
  assert.equal(adminView.maskedNin, '*******4321')
  assert.equal(adminView.selfieImageUrl, emailOnlyUser.identitySelfieUrl)
  assert.equal(Object.hasOwn(adminView, 'identityNinHash'), false)
})

test('NIN+Selfie flow, admin approval, Tour Guide coupling, and personal vs group trip security gate', async () => {
  const users = new Map([
    [
      UNVERIFIED_MEMBER_ID,
      {
        id: UNVERIFIED_MEMBER_ID,
        fullName: 'Tunde EmailVerified',
        email: 'tunde@example.com',
        username: 'tunde',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'unverified',
        identityNinLast4: null,
        identityNinHash: null,
        identitySelfieUrl: null,
        identitySelfiePublicId: null,
        identityRejectionReason: null,
        identityVerifiedAt: null,
        identityVerifiedBy: null,
        updatedAt: new Date(),
      },
    ],
    [
      VERIFIED_MEMBER_ID,
      {
        id: VERIFIED_MEMBER_ID,
        fullName: 'Ada Verified',
        email: 'ada@example.com',
        username: 'ada',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'verified',
        identityNinLast4: '8888',
        identityNinHash: hashNin('12345678888', 'test-secret'),
        identitySelfieUrl: 'https://res.cloudinary.com/demo/image/upload/v1/ada.jpg',
        identitySelfiePublicId: 'tafera/identity-verifications/ada',
        identityRejectionReason: null,
        identityVerifiedAt: new Date(),
        identityVerifiedBy: ADMIN_ID,
        updatedAt: new Date(),
      },
    ],
    [
      ADMIN_ID,
      {
        id: ADMIN_ID,
        fullName: 'Admin Reviewer',
        email: 'admin@example.com',
        role: 'admin',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'verified',
        updatedAt: new Date(),
      },
    ],
  ])

  const attachUserUpdate = (record) => ({
    ...record,
    async update(patch) {
      Object.assign(record, patch, { updatedAt: new Date() })
      Object.assign(this, record)
      return this
    },
  })

  const fakeUserModel = {
    async findByPk(id) {
      const record = users.get(id)
      return record ? attachUserUpdate(record) : null
    },
    async findAndCountAll({ where = {} } = {}) {
      let rows = [...users.values()]
      if (typeof where.identityVerificationStatus === 'string') {
        rows = rows.filter(
          (u) => u.identityVerificationStatus === where.identityVerificationStatus,
        )
      }
      return { rows: rows.map(attachUserUpdate), count: rows.length }
    },
    async update(patch, { where = {} } = {}) {
      if (where.id && users.has(where.id)) {
        Object.assign(users.get(where.id), patch)
        return [1]
      }
      return [0]
    },
  }

  const fakeCloudinary = {
    uploader: {
      async upload() {
        return {
          secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/tunde-selfie.jpg',
          public_id: 'tafera/identity-verifications/tunde-selfie',
        }
      },
      async destroy() {
        return { result: 'ok' }
      },
    },
  }

  const identityVerificationService = createIdentityVerificationService({
    User: fakeUserModel,
    cloudinary: fakeCloudinary,
    auditLogService: { async recordAction() {} },
    ninSecret: 'test-secret',
  })

  // Tour guide coupling check
  const guideRecord = {
    id: GUIDE_PROFILE_ID,
    userId: UNVERIFIED_MEMBER_ID,
    city: 'Calabar',
    state: 'Cross River',
    bio: 'Obudu guide',
    specialties: ['Nature & Waterfalls'],
    languages: ['English'],
    verificationStatus: 'pending',
    ninLast4: '7777',
    selfieImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/guide-selfie.jpg',
    selfiePublicId: 'tafera/tour-guide-verifications/guide-selfie',
  }
  const fakeGuideModel = {
    async findOne({ where = {} } = {}) {
      if (where.id === GUIDE_PROFILE_ID) {
        return {
          ...guideRecord,
          user: attachUserUpdate(users.get(UNVERIFIED_MEMBER_ID)),
          async update(patch) {
            Object.assign(guideRecord, patch)
            Object.assign(this, guideRecord)
            return this
          },
        }
      }
      return null
    },
  }
  const tourGuideService = createTourGuideService({
    TourGuideProfile: fakeGuideModel,
    TourGuideRequest: {},
    User: fakeUserModel,
    auditLogService: { async recordAction() {} },
  })

  const fakeTripService = {
    async createTrip(userId, input) {
      return { id: '99999999-9999-4999-8999-999999999999', userId, ...input }
    },
    async listTrips() {
      return { trips: [], pagination: {} }
    },
    async listPublicTrips() {
      return { trips: [], pagination: {} }
    },
    async listPublicGroupTrips() {
      return { trips: [], pagination: {} }
    },
    async listMyGroupTrips() {
      return { trips: [], pagination: {} }
    },
  }

  const fakeSelfieUpload = (req, _res, next) => {
    if (req.headers['x-attach-selfie'] === 'true') {
      req.file = {
        fieldname: 'selfie',
        mimetype: 'image/jpeg',
        buffer: VALID_JPEG_BUFFER,
      }
    }
    next()
  }

  const sessions = new Map([
    ['unverified', makeSession(UNVERIFIED_MEMBER_ID, 'user')],
    ['verified', makeSession(VERIFIED_MEMBER_ID, 'user')],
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
    '/api/profile',
    createIdentityVerificationRouter({
      identityVerificationService,
      User: fakeUserModel,
      selfieUpload: fakeSelfieUpload,
    }),
  )
  app.use(
    '/api/admin',
    createAdminRouter({
      adminService: {},
      tourGuideService,
      identityVerificationService,
      User: fakeUserModel,
    }),
  )
  app.use(
    '/api/trips',
    createTripsRouter({
      tripService: fakeTripService,
      User: fakeUserModel,
    }),
  )
  app.use(
    '/api/group-trips',
    createGroupTripsRouter({
      tripService: fakeTripService,
      User: fakeUserModel,
    }),
  )
  app.use(errorHandler)

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })

  try {
    const unverifiedCsrf = deriveCsrfToken(sessions.get('unverified').csrfSecret)
    const verifiedCsrf = deriveCsrfToken(sessions.get('verified').csrfSecret)
    const adminCsrf = deriveCsrfToken(sessions.get('admin').csrfSecret)

    // 1. Email-verified (but NIN-unverified) member CAN create a PERSONAL trip
    const personalTripRes = await requestJson(server, {
      method: 'POST',
      path: '/api/trips',
      headers: { 'x-test-session': 'unverified', 'x-csrf-token': unverifiedCsrf },
      body: {
        title: 'Solo Lagos to Osun Trip',
        tripType: 'personal',
        startDate: '2027-06-01',
        endDate: '2027-06-04',
        status: 'draft',
      },
    })
    assert.equal(personalTripRes.status, 201)

    // 2. Email-verified (but NIN-unverified) member is BLOCKED from creating a GROUP trip via /api/group-trips
    const blockedGroupRes = await requestJson(server, {
      method: 'POST',
      path: '/api/group-trips',
      headers: { 'x-test-session': 'unverified', 'x-csrf-token': unverifiedCsrf },
      body: {
        title: 'Obudu Group Retreat',
        startDate: '2027-07-01',
        endDate: '2027-07-05',
      },
    })
    assert.equal(blockedGroupRes.status, 403)
    assert.equal(blockedGroupRes.body.error.code, 'IDENTITY_VERIFICATION_REQUIRED')

    // 3. Bypass attempt via POST /api/trips with tripType: 'group' is ALSO blocked (403)
    const blockedBypassRes = await requestJson(server, {
      method: 'POST',
      path: '/api/trips',
      headers: { 'x-test-session': 'unverified', 'x-csrf-token': unverifiedCsrf },
      body: {
        title: 'Bypass Group Trip',
        tripType: 'group',
        startDate: '2027-07-01',
        endDate: '2027-07-05',
      },
    })
    assert.equal(blockedBypassRes.status, 403)
    assert.equal(blockedBypassRes.body.error.code, 'IDENTITY_VERIFICATION_REQUIRED')

    // 4. NIN + Selfie verified member CAN create a GROUP trip
    const allowedGroupRes = await requestJson(server, {
      method: 'POST',
      path: '/api/group-trips',
      headers: { 'x-test-session': 'verified', 'x-csrf-token': verifiedCsrf },
      body: {
        title: 'Yankari Game Reserve Safari',
        startDate: '2027-08-01',
        endDate: '2027-08-04',
      },
    })
    assert.equal(allowedGroupRes.status, 201)

    // 5. Unverified member submits 11-digit NIN + selfie -> pending
    const submitRes = await requestJson(server, {
      method: 'POST',
      path: '/api/profile/identity-verification',
      headers: {
        'x-test-session': 'unverified',
        'x-csrf-token': unverifiedCsrf,
        'x-attach-selfie': 'true',
      },
      body: { nin: '12345679999' },
    })
    assert.equal(submitRes.status, 201)
    assert.equal(submitRes.body.data.verification.status, 'pending')
    assert.equal(submitRes.body.data.verification.maskedNin, '*******9999')
    assert.equal(Object.hasOwn(submitRes.body.data.verification, 'identityNinHash'), false)

    // 6. Non-admin cannot view admin identity verifications
    const nonAdminRes = await requestJson(server, {
      path: '/api/admin/identity-verifications',
      headers: { 'x-test-session': 'unverified' },
    })
    assert.equal(nonAdminRes.status, 403)

    // 7. Admin views pending queue and approves member
    const adminQueue = await requestJson(server, {
      path: '/api/admin/identity-verifications?status=pending',
      headers: { 'x-test-session': 'admin' },
    })
    assert.equal(adminQueue.status, 200)
    assert.equal(adminQueue.body.data.verifications.length, 1)
    assert.equal(adminQueue.body.data.verifications[0].maskedNin, '*******9999')

    const approveRes = await requestJson(server, {
      method: 'PATCH',
      path: `/api/admin/identity-verifications/${UNVERIFIED_MEMBER_ID}/verify`,
      headers: { 'x-test-session': 'admin', 'x-csrf-token': adminCsrf },
      body: { status: 'verified' },
    })
    assert.equal(approveRes.status, 200)
    assert.equal(approveRes.body.data.verification.status, 'verified')

    // 8. Now previously unverified member CAN organize a group trip!
    const unlockedGroupRes = await requestJson(server, {
      method: 'POST',
      path: '/api/group-trips',
      headers: { 'x-test-session': 'unverified', 'x-csrf-token': unverifiedCsrf },
      body: {
        title: 'Erin Ijesha Waterfalls Group Hike',
        startDate: '2027-09-01',
        endDate: '2027-09-03',
      },
    })
    assert.equal(unlockedGroupRes.status, 201)

    // 9. Reset user back to unverified, then verify Tour Guide approval automatically sets identityVerificationStatus = 'verified'
    users.get(UNVERIFIED_MEMBER_ID).identityVerificationStatus = 'unverified'
    const guideApproveRes = await requestJson(server, {
      method: 'PATCH',
      path: `/api/admin/tour-guides/${GUIDE_PROFILE_ID}/verify`,
      headers: { 'x-test-session': 'admin', 'x-csrf-token': adminCsrf },
      body: { status: 'verified' },
    })
    assert.equal(guideApproveRes.status, 200)
    assert.equal(users.get(UNVERIFIED_MEMBER_ID).identityVerificationStatus, 'verified')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
