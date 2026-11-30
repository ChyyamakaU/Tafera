'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')

const { createTourGuidesRouter } = require('../src/routes/tourGuides')
const { createAdminRouter } = require('../src/routes/admin')
const { createAuthController } = require('../src/controllers/authController')
const { createTourGuideService, hashNin } = require('../src/services/tourGuideService')
const {
  toAdminTourGuide,
  toOwnerTourGuide,
  toPublicTourGuide,
} = require('../src/utils/safeTourGuide')
const { parseTourGuideApplication, parseCreateTourGuideRequest } = require('../src/validators/tourGuide')
const { toPublicUser } = require('../src/utils/safeUser')
const { deriveCsrfToken } = require('../src/utils/csrf')
const errorHandler = require('../src/middlewares/errorHandler')

const GUIDE_USER_ID = '11111111-1111-4111-8111-111111111111'
const TRAVELLER_ID = '22222222-2222-4222-8222-222222222222'
const THIRD_USER_ID = '33333333-3333-4333-8333-333333333333'
const ADMIN_ID = '44444444-4444-4444-8444-444444444444'
const GUIDE_PROFILE_ID = '55555555-5555-4555-8555-555555555555'
const PENDING_PROFILE_ID = '66666666-6666-4666-8666-666666666666'
const REQUEST_ID = '77777777-7777-4777-8777-777777777777'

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
    csrfSecret: 'a'.repeat(64),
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

test('safeTourGuide serializers strictly enforce privacy and verified-only public visibility', () => {
  const verifiedRaw = {
    id: GUIDE_PROFILE_ID,
    userId: GUIDE_USER_ID,
    city: 'Calabar',
    state: 'Cross River',
    bio: 'Local mountain and heritage guide for Obudu and Calabar.',
    specialties: ['Nature & Waterfalls', 'Cultural Heritage'],
    languages: ['English', 'Efik'],
    dailyRate: 35000,
    yearsExperience: 5,
    verificationStatus: 'verified',
    rejectionReason: null,
    ninLast4: '7890',
    ninHash: 'secret-nin-hash-must-never-leak',
    selfieImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/selfie.jpg',
    selfiePublicId: 'tafera/tour-guide-verifications/selfie-1',
    verifiedAt: '2026-11-30T00:00:00.000Z',
    verifiedBy: ADMIN_ID,
    user: {
      id: GUIDE_USER_ID,
      fullName: 'Ekaette Bassey',
      email: 'ekaette@example.com',
      username: 'ekaette',
      profileImage: 'https://example.com/ekaette.jpg',
    },
  }

  const publicGuide = toPublicTourGuide(verifiedRaw)
  assert.ok(publicGuide)
  assert.equal(publicGuide.city, 'Calabar')
  assert.equal(publicGuide.user.fullName, 'Ekaette Bassey')
  assert.equal(Object.hasOwn(publicGuide, 'ninLast4'), false)
  assert.equal(Object.hasOwn(publicGuide, 'ninHash'), false)
  assert.equal(Object.hasOwn(publicGuide, 'selfieImageUrl'), false)
  assert.equal(Object.hasOwn(publicGuide, 'selfiePublicId'), false)
  assert.equal(Object.hasOwn(publicGuide, 'rejectionReason'), false)
  assert.equal(Object.hasOwn(publicGuide, 'verifiedBy'), false)
  assert.equal(Object.hasOwn(publicGuide.user, 'email'), false)

  // Pending and rejected guides MUST NOT be publicly serialized
  assert.equal(toPublicTourGuide({ ...verifiedRaw, verificationStatus: 'pending' }), null)
  assert.equal(toPublicTourGuide({ ...verifiedRaw, verificationStatus: 'rejected' }), null)

  // Owner and admin serializers expose masked NIN & selfie but NEVER ninHash
  const ownerGuide = toOwnerTourGuide(verifiedRaw)
  assert.equal(ownerGuide.maskedNin, '*******7890')
  assert.equal(ownerGuide.selfieImageUrl, verifiedRaw.selfieImageUrl)
  assert.equal(Object.hasOwn(ownerGuide, 'ninHash'), false)

  const adminGuide = toAdminTourGuide(verifiedRaw)
  assert.equal(adminGuide.maskedNin, '*******7890')
  assert.equal(adminGuide.selfieImageUrl, verifiedRaw.selfieImageUrl)
  assert.equal(adminGuide.user.email, 'ekaette@example.com')
  assert.equal(Object.hasOwn(adminGuide, 'ninHash'), false)
})

test('validators enforce 11-digit NIN format and valid date ranges', () => {
  assert.throws(() => {
    parseTourGuideApplication({
      city: 'Lekki',
      state: 'Lagos',
      bio: 'Guiding travellers through Lagos islands, art galleries, and beaches.',
      specialties: ['City Tours'],
      languages: ['English', 'Yoruba'],
      nin: '12345',
    })
  })

  const valid = parseTourGuideApplication({
    city: 'Lekki',
    state: 'Lagos',
    bio: 'Guiding travellers through Lagos islands, art galleries, and beaches.',
    specialties: JSON.stringify(['City Tours', 'Food & Nightlife']),
    languages: 'English, Yoruba, Nigerian Pidgin',
    dailyRate: '40000',
    yearsExperience: '4',
    nin: '12345678901',
  })
  assert.deepEqual(valid.specialties, ['City Tours', 'Food & Nightlife'])
  assert.deepEqual(valid.languages, ['English', 'Yoruba', 'Nigerian Pidgin'])
  assert.equal(valid.dailyRate, 40000)
  assert.equal(valid.nin, '12345678901')

  assert.throws(() => {
    parseCreateTourGuideRequest({
      city: 'Bauchi',
      state: 'Bauchi',
      startDate: '2027-06-10',
      endDate: '2027-06-08',
      groupSize: 2,
    })
  })
})

test('authController.me and toPublicUser expose isVerifiedTourGuide flag accurately', async () => {
  const regularUser = {
    id: TRAVELLER_ID,
    fullName: 'Regular Traveller',
    email: 'traveller@example.com',
    role: 'user',
    status: 'active',
    emailVerifiedAt: new Date(),
  }
  const verifiedGuideUser = {
    id: GUIDE_USER_ID,
    fullName: 'Verified Guide',
    email: 'guide@example.com',
    role: 'user',
    status: 'active',
    emailVerifiedAt: new Date(),
  }

  assert.equal(toPublicUser(regularUser).isVerifiedTourGuide, false)
  assert.equal(
    toPublicUser({ ...verifiedGuideUser, tourGuideProfile: { verificationStatus: 'verified' } })
      .isVerifiedTourGuide,
    true,
  )
  assert.equal(
    toPublicUser({ ...verifiedGuideUser, tourGuideProfile: { verificationStatus: 'pending' } })
      .isVerifiedTourGuide,
    false,
  )

  const mockGuideModel = {
    async findOne({ where }) {
      if (where.userId === GUIDE_USER_ID && where.verificationStatus === 'verified') {
        return { id: GUIDE_PROFILE_ID }
      }
      return null
    },
  }

  const controller = createAuthController({
    authService: {},
    TourGuideProfile: mockGuideModel,
  })

  const capture = async (user) => {
    let statusCode
    let payload
    const res = {
      set() {
        return this
      },
      status(code) {
        statusCode = code
        return this
      },
      json(body) {
        payload = body
        return this
      },
    }
    await new Promise((resolve, reject) => {
      controller.me({ user }, res, reject)
      setImmediate(resolve)
    })
    return { statusCode, payload }
  }

  const guideMe = await capture(verifiedGuideUser)
  assert.equal(guideMe.statusCode, 200)
  assert.equal(guideMe.payload.data.user.isVerifiedTourGuide, true)

  const travellerMe = await capture(regularUser)
  assert.equal(travellerMe.statusCode, 200)
  assert.equal(travellerMe.payload.data.user.isVerifiedTourGuide, false)
})

test('tourGuides and admin routers enforce verification privacy, request lifecycle, and admin-only review', async () => {
  const users = new Map([
    [
      GUIDE_USER_ID,
      {
        id: GUIDE_USER_ID,
        fullName: 'Ekaette Bassey',
        email: 'ekaette@example.com',
        username: 'ekaette',
        profileImage: 'https://example.com/ekaette.jpg',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
      },
    ],
    [
      TRAVELLER_ID,
      {
        id: TRAVELLER_ID,
        fullName: 'Tunde Balogun',
        email: 'tunde@example.com',
        username: 'tunde',
        profileImage: null,
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
      },
    ],
    [
      THIRD_USER_ID,
      {
        id: THIRD_USER_ID,
        fullName: 'Other User',
        email: 'other@example.com',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
      },
    ],
    [
      ADMIN_ID,
      {
        id: ADMIN_ID,
        fullName: 'Tafera Admin',
        email: 'admin@example.com',
        role: 'admin',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
      },
    ],
  ])

  const profiles = new Map([
    [
      GUIDE_PROFILE_ID,
      {
        id: GUIDE_PROFILE_ID,
        userId: GUIDE_USER_ID,
        city: 'Calabar',
        state: 'Cross River',
        bio: 'Experienced Obudu Mountain Resort and Calabar heritage guide.',
        specialties: ['Nature & Waterfalls', 'Cultural Heritage'],
        languages: ['English', 'Efik'],
        dailyRate: 35000,
        yearsExperience: 6,
        verificationStatus: 'verified',
        rejectionReason: null,
        ninLast4: '1234',
        ninHash: hashNin('12345671234', 'test-secret'),
        selfieImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/guide1.jpg',
        selfiePublicId: 'tafera/tour-guide-verifications/guide1',
        verifiedAt: new Date('2026-11-29T10:00:00.000Z'),
        verifiedBy: ADMIN_ID,
        createdAt: new Date('2026-11-28T10:00:00.000Z'),
        updatedAt: new Date('2026-11-29T10:00:00.000Z'),
      },
    ],
  ])

  const requests = new Map()

  const attachProfileUpdate = (record) => ({
    ...record,
    user: users.get(record.userId) || null,
    async update(patch) {
      Object.assign(record, patch, { updatedAt: new Date() })
      Object.assign(this, record)
      return this
    },
  })

  const attachRequestUpdate = (record) => {
    const guideProfile = profiles.get(record.guideProfileId)
    return {
      ...record,
      requester: users.get(record.requesterId) || null,
      guideProfile: guideProfile
        ? { ...guideProfile, user: users.get(guideProfile.userId) || null }
        : null,
      async update(patch) {
        Object.assign(record, patch, { updatedAt: new Date() })
        Object.assign(this, record)
        return this
      },
    }
  }

  const fakeUserModel = {
    async findByPk(id) {
      return users.get(id) || null
    },
  }

  const fakeGuideModel = {
    async findAndCountAll({ where = {} } = {}) {
      let rows = [...profiles.values()]
      if (where.verificationStatus) {
        rows = rows.filter((p) => p.verificationStatus === where.verificationStatus)
      }
      return {
        rows: rows.map(attachProfileUpdate),
        count: rows.length,
      }
    },
    async findOne({ where = {} } = {}) {
      const match = [...profiles.values()].find((p) => {
        if (where.id && p.id !== where.id) return false
        if (where.userId && p.userId !== where.userId) return false
        if (where.verificationStatus && p.verificationStatus !== where.verificationStatus) {
          return false
        }
        return true
      })
      return match ? attachProfileUpdate(match) : null
    },
    async create(payload) {
      const record = {
        id: PENDING_PROFILE_ID,
        ...payload,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      profiles.set(record.id, record)
      return attachProfileUpdate(record)
    },
  }

  const fakeRequestModel = {
    async findAll({ where = {} } = {}) {
      const rows = [...requests.values()].filter((r) => {
        if (where.guideProfileId && r.guideProfileId !== where.guideProfileId) return false
        if (where.requesterId && r.requesterId !== where.requesterId) return false
        return true
      })
      return rows.map(attachRequestUpdate)
    },
    async findOne({ where = {} } = {}) {
      const match = [...requests.values()].find((r) => (where.id ? r.id === where.id : true))
      return match ? attachRequestUpdate(match) : null
    },
    async create(payload) {
      const record = {
        id: REQUEST_ID,
        ...payload,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      requests.set(record.id, record)
      return attachRequestUpdate(record)
    },
  }

  const fakeCloudinary = {
    uploader: {
      async upload() {
        return {
          secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/new-selfie.jpg',
          public_id: 'tafera/tour-guide-verifications/new-selfie',
        }
      },
      async destroy() {
        return { result: 'ok' }
      },
    },
  }

  const tourGuideService = createTourGuideService({
    TourGuideProfile: fakeGuideModel,
    TourGuideRequest: fakeRequestModel,
    User: fakeUserModel,
    cloudinary: fakeCloudinary,
    auditLogService: { async recordAction() {} },
    ninSecret: 'test-secret',
  })

  // Inject fake file for JSON test call to /apply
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
    ['guide', makeSession(GUIDE_USER_ID, 'user')],
    ['traveller', makeSession(TRAVELLER_ID, 'user')],
    ['other', makeSession(THIRD_USER_ID, 'user')],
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
    '/api/tour-guides',
    createTourGuidesRouter({
      tourGuideService,
      User: fakeUserModel,
      selfieUpload: fakeSelfieUpload,
    }),
  )
  app.use(
    '/api/admin',
    createAdminRouter({
      adminService: {},
      tourGuideService,
      User: fakeUserModel,
    }),
  )
  app.use(errorHandler)

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })

  try {
    // 1. Public directory returns verified guide without sensitive fields
    const pubList = await requestJson(server, { path: '/api/tour-guides' })
    assert.equal(pubList.status, 200)
    assert.equal(pubList.body.data.guides.length, 1)
    assert.equal(pubList.body.data.guides[0].city, 'Calabar')
    assert.equal(Object.hasOwn(pubList.body.data.guides[0], 'ninLast4'), false)
    assert.equal(Object.hasOwn(pubList.body.data.guides[0], 'selfieImageUrl'), false)

    // 2. Unauthenticated /me is blocked
    const unauthMe = await requestJson(server, { path: '/api/tour-guides/me' })
    assert.equal(unauthMe.status, 401)

    // 3. Traveller applies to become a tour guide (pending)
    const travellerCsrf = deriveCsrfToken(sessions.get('traveller').csrfSecret)
    const applyRes = await requestJson(server, {
      method: 'POST',
      path: '/api/tour-guides/apply',
      headers: {
        'x-test-session': 'traveller',
        'x-csrf-token': travellerCsrf,
        'x-attach-selfie': 'true',
      },
      body: {
        city: 'Lekki',
        state: 'Lagos',
        bio: 'Experienced Lagos island and coastal heritage tour guide for small groups.',
        specialties: ['City Tours', 'Beach & Coastal'],
        languages: ['English', 'Yoruba'],
        dailyRate: 30000,
        yearsExperience: 3,
        nin: '98765432109',
      },
    })
    assert.equal(applyRes.status, 201)
    assert.equal(applyRes.body.data.profile.verificationStatus, 'pending')
    assert.equal(applyRes.body.data.profile.maskedNin, '*******2109')
    assert.equal(Object.hasOwn(applyRes.body.data.profile, 'ninHash'), false)

    // 4. Pending guide is NOT visible in public directory or public detail
    const pubListAfterApply = await requestJson(server, { path: '/api/tour-guides' })
    assert.equal(pubListAfterApply.body.data.guides.length, 1)
    const pendingDetail = await requestJson(server, {
      path: `/api/tour-guides/${PENDING_PROFILE_ID}`,
    })
    assert.equal(pendingDetail.status, 404)

    // 5. Traveller requests verified guide; self-request is blocked
    const guideCsrf = deriveCsrfToken(sessions.get('guide').csrfSecret)
    const selfReq = await requestJson(server, {
      method: 'POST',
      path: `/api/tour-guides/${GUIDE_PROFILE_ID}/requests`,
      headers: { 'x-test-session': 'guide', 'x-csrf-token': guideCsrf },
      body: {
        city: 'Calabar',
        state: 'Cross River',
        startDate: '2027-07-01',
        endDate: '2027-07-03',
        groupSize: 2,
      },
    })
    assert.equal(selfReq.status, 409)

    const createReq = await requestJson(server, {
      method: 'POST',
      path: `/api/tour-guides/${GUIDE_PROFILE_ID}/requests`,
      headers: { 'x-test-session': 'traveller', 'x-csrf-token': travellerCsrf },
      body: {
        city: 'Calabar',
        state: 'Cross River',
        startDate: '2027-07-01',
        endDate: '2027-07-03',
        groupSize: 3,
        notes: 'Obudu Mountain Resort day excursion',
      },
    })
    assert.equal(createReq.status, 201)
    assert.equal(createReq.body.data.request.status, 'pending')

    // 6. Unrelated third user cannot accept request (403); guide can accept & complete
    const otherCsrf = deriveCsrfToken(sessions.get('other').csrfSecret)
    const otherAccept = await requestJson(server, {
      method: 'PATCH',
      path: `/api/tour-guides/requests/${REQUEST_ID}`,
      headers: { 'x-test-session': 'other', 'x-csrf-token': otherCsrf },
      body: { status: 'accepted' },
    })
    assert.equal(otherAccept.status, 403)

    const guideAccept = await requestJson(server, {
      method: 'PATCH',
      path: `/api/tour-guides/requests/${REQUEST_ID}`,
      headers: { 'x-test-session': 'guide', 'x-csrf-token': guideCsrf },
      body: { status: 'accepted' },
    })
    assert.equal(guideAccept.status, 200)
    assert.equal(guideAccept.body.data.request.status, 'accepted')

    const guideComplete = await requestJson(server, {
      method: 'PATCH',
      path: `/api/tour-guides/requests/${REQUEST_ID}`,
      headers: { 'x-test-session': 'guide', 'x-csrf-token': guideCsrf },
      body: { status: 'completed' },
    })
    assert.equal(guideComplete.status, 200)
    assert.equal(guideComplete.body.data.request.status, 'completed')

    // 7. Non-admin cannot access admin tour guide endpoints
    const nonAdminList = await requestJson(server, {
      path: '/api/admin/tour-guides',
      headers: { 'x-test-session': 'traveller' },
    })
    assert.equal(nonAdminList.status, 403)

    // 8. Admin views pending applications and approves the pending guide
    const adminList = await requestJson(server, {
      path: '/api/admin/tour-guides?status=pending',
      headers: { 'x-test-session': 'admin' },
    })
    assert.equal(adminList.status, 200)
    assert.equal(adminList.body.data.applications.length, 1)
    assert.equal(adminList.body.data.applications[0].maskedNin, '*******2109')
    assert.ok(adminList.body.data.applications[0].selfieImageUrl)

    const adminCsrf = deriveCsrfToken(sessions.get('admin').csrfSecret)
    const approveRes = await requestJson(server, {
      method: 'PATCH',
      path: `/api/admin/tour-guides/${PENDING_PROFILE_ID}/verify`,
      headers: { 'x-test-session': 'admin', 'x-csrf-token': adminCsrf },
      body: { status: 'verified' },
    })
    assert.equal(approveRes.status, 200)
    assert.equal(approveRes.body.data.application.verificationStatus, 'verified')

    // Now public directory shows 2 verified guides
    const pubListFinal = await requestJson(server, { path: '/api/tour-guides' })
    assert.equal(pubListFinal.body.data.guides.length, 2)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
