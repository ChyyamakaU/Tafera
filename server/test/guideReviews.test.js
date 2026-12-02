'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const crypto = require('node:crypto')
const express = require('express')
const { Op } = require('sequelize')

const { createGuideReviewService } = require('../src/services/guideReviewService')
const { createGuidesRouter } = require('../src/routes/guides')
const { createProfileService } = require('../src/services/profileService')
const { createSearchService } = require('../src/services/searchService')
const { parseGuideReviewInput } = require('../src/validators/guideReview')
const { deriveCsrfToken } = require('../src/utils/csrf')
const errorHandler = require('../src/middlewares/errorHandler')

const GUIDE_ID = '11111111-1111-4111-8111-111111111111'
const REVIEWER_A_ID = '22222222-2222-4222-8222-222222222222'
const REVIEWER_B_ID = '33333333-3333-4333-8333-333333333333'
const NON_GUIDE_ID = '44444444-4444-4444-8444-444444444444'
const SUSPENDED_GUIDE_ID = '55555555-5555-4555-8555-555555555555'

const makeSession = (userId) => {
  const now = Date.now()
  return {
    userId,
    roleAtLogin: 'user',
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
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
              }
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
            json = null
          }
          resolve({ status: res.statusCode, headers: res.headers, body: json })
        })
      },
    )
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })

const startServer = (app) =>
  new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server))
  })

const closeServer = (server) =>
  new Promise((resolve) => server.close(() => resolve()))

const createInMemoryGuideHarness = () => {
  const users = new Map([
    [
      GUIDE_ID,
      {
        id: GUIDE_ID,
        fullName: 'Tunde Bakare',
        username: 'tunde_guide',
        email: 'tunde-private@example.com',
        passwordHash: 'secret-hash',
        identityNinHash: 'secret-nin',
        role: 'user',
        authVersion: 1,
        status: 'active',
        city: 'Calabar',
        state: 'Cross River',
        bio: 'Certified Obudu guide',
        identityVerificationStatus: 'verified',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ],
    [
      REVIEWER_A_ID,
      {
        id: REVIEWER_A_ID,
        fullName: 'Adaeze Nwosu',
        username: 'adaeze',
        email: 'adaeze-private@example.com',
        passwordHash: 'secret-hash-a',
        identityNinHash: 'secret-nin-a',
        role: 'user',
        authVersion: 1,
        status: 'active',
        identityVerificationStatus: 'verified',
        createdAt: new Date('2026-01-02T00:00:00.000Z'),
      },
    ],
    [
      REVIEWER_B_ID,
      {
        id: REVIEWER_B_ID,
        fullName: 'Kemi Adeyemi',
        username: 'kemi',
        email: 'kemi-private@example.com',
        passwordHash: 'secret-hash-b',
        identityNinHash: 'secret-nin-b',
        role: 'user',
        authVersion: 1,
        status: 'active',
        identityVerificationStatus: 'unverified',
        createdAt: new Date('2026-01-03T00:00:00.000Z'),
      },
    ],
    [
      NON_GUIDE_ID,
      {
        id: NON_GUIDE_ID,
        fullName: 'Regular Traveller',
        username: 'traveller',
        email: 'trav@example.com',
        role: 'user',
        authVersion: 1,
        status: 'active',
        createdAt: new Date('2026-01-04T00:00:00.000Z'),
      },
    ],
    [
      SUSPENDED_GUIDE_ID,
      {
        id: SUSPENDED_GUIDE_ID,
        fullName: 'Suspended Guide',
        username: 'suspended_g',
        email: 'susp@example.com',
        role: 'user',
        authVersion: 1,
        status: 'suspended',
        createdAt: new Date('2026-01-05T00:00:00.000Z'),
      },
    ],
  ])

  const guideProfiles = new Map([
    [
      GUIDE_ID,
      {
        id: '66666666-6666-4666-8666-666666666666',
        userId: GUIDE_ID,
        city: 'Calabar',
        state: 'Cross River',
        bio: 'Mountain and cultural tours',
        specialties: ['Hiking', 'Culture'],
        languages: ['English', 'Efik'],
        dailyRate: 45000,
        yearsExperience: 6,
        verificationStatus: 'verified',
        verifiedAt: new Date('2026-02-01T00:00:00.000Z'),
        createdAt: new Date('2026-01-10T00:00:00.000Z'),
      },
    ],
    [
      SUSPENDED_GUIDE_ID,
      {
        id: '77777777-7777-4777-8777-777777777777',
        userId: SUSPENDED_GUIDE_ID,
        city: 'Lagos',
        state: 'Lagos',
        bio: 'City walks',
        specialties: ['Food'],
        languages: ['English'],
        verificationStatus: 'verified',
        createdAt: new Date('2026-01-11T00:00:00.000Z'),
      },
    ],
  ])

  const reviews = new Map()
  const blocks = []

  const wrapReview = (rec) => ({
    ...rec,
    reviewer: users.get(rec.reviewerId) || null,
    get() {
      return {
        ...rec,
        reviewer: users.get(rec.reviewerId) || null,
      }
    },
    async save() {
      rec.rating = this.rating
      rec.tripLocation = this.tripLocation
      rec.comment = this.comment
      rec.updatedAt = new Date()
      return this
    },
    async destroy() {
      reviews.delete(rec.id)
    },
  })

  const User = {
    async findByPk(id) {
      const u = users.get(id)
      if (!u) return null
      return { ...u, tourGuideProfile: guideProfiles.get(u.id) || null }
    },
    async findOne({ where = {} } = {}) {
      const u = users.get(where.id)
      if (!u) return null
      if (where.status && u.status !== where.status) return null
      return { ...u, tourGuideProfile: guideProfiles.get(u.id) || null }
    },
  }

  const TourGuideProfile = {
    async findOne({ where = {} } = {}) {
      const gp = guideProfiles.get(where.userId)
      if (!gp) return null
      if (where.verificationStatus && gp.verificationStatus !== where.verificationStatus) {
        return null
      }
      return { ...gp }
    },
    async findAll() {
      return [...guideProfiles.values()].map((gp) => ({
        ...gp,
        user: users.get(gp.userId) || null,
      }))
    },
  }

  const TourGuideReview = {
    async findAll({ where = {} } = {}) {
      let rows = [...reviews.values()]
      if (where.guideUserId) {
        if (typeof where.guideUserId === 'string') {
          rows = rows.filter((r) => r.guideUserId === where.guideUserId)
        } else if (where.guideUserId[Op.in]) {
          const set = new Set(where.guideUserId[Op.in])
          rows = rows.filter((r) => set.has(r.guideUserId))
        }
      }
      if (where.reviewerId && where.reviewerId[Op.notIn]) {
        const excluded = new Set(where.reviewerId[Op.notIn])
        rows = rows.filter((r) => !excluded.has(r.reviewerId))
      }
      return rows.map((r) => wrapReview(r))
    },
    async findAndCountAll({ where = {}, limit = 20, offset = 0 } = {}) {
      const all = (await this.findAll({ where })).filter(
        (r) => r.reviewer && r.reviewer.status === 'active',
      )
      all.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      return {
        count: all.length,
        rows: all.slice(offset, offset + limit),
      }
    },
    async findOne({ where = {} } = {}) {
      for (const r of reviews.values()) {
        if (
          r.guideUserId === where.guideUserId &&
          r.reviewerId === where.reviewerId
        ) {
          return wrapReview(r)
        }
      }
      return null
    },
    async create(payload) {
      const rec = {
        id: crypto.randomUUID(),
        guideUserId: payload.guideUserId,
        reviewerId: payload.reviewerId,
        rating: payload.rating,
        tripLocation: payload.tripLocation ?? null,
        comment: payload.comment ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      reviews.set(rec.id, rec)
      return wrapReview(rec)
    },
  }

  const UserBlock = {
    async findOne({ where = {} } = {}) {
      const clauses = where[Op.or] || [where]
      for (const b of blocks) {
        for (const c of clauses) {
          if (b.blockerId === c.blockerId && b.blockedId === c.blockedId) {
            return b
          }
        }
      }
      return null
    },
    async findAll({ where = {} } = {}) {
      const clauses = where[Op.or] || [where]
      return blocks.filter((b) =>
        clauses.some(
          (c) =>
            (c.blockerId && b.blockerId === c.blockerId) ||
            (c.blockedId && b.blockedId === c.blockedId),
        ),
      )
    },
  }

  return {
    users,
    guideProfiles,
    reviews,
    blocks,
    User,
    TourGuideProfile,
    TourGuideReview,
    UserBlock,
  }
}

describe('Verified Tour Guide reviews & rating summaries', () => {
  it('validates rating bounds and trims optional tripLocation and comment', () => {
    const parsed = parseGuideReviewInput({
      rating: 5,
      tripLocation: '  Obudu, Cross River  ',
      comment: '   ',
    })
    assert.deepEqual(parsed, {
      rating: 5,
      tripLocation: 'Obudu, Cross River',
      comment: null,
    })

    assert.throws(() => parseGuideReviewInput({ rating: 6 }), /Validation/)
    assert.throws(() => parseGuideReviewInput({ rating: 0 }), /Validation/)
    assert.throws(() => parseGuideReviewInput({ rating: 3.5 }), /Validation/)
  })

  it('supports creating, updating (upsert), listing, and deleting reviews with accurate ratings and zero private field leaks', async () => {
    const h = createInMemoryGuideHarness()
    const service = createGuideReviewService({
      TourGuideReview: h.TourGuideReview,
      TourGuideProfile: h.TourGuideProfile,
      User: h.User,
      UserBlock: h.UserBlock,
    })

    let activeSession = null
    const app = express()
    app.use(express.json())
    app.use((req, _res, next) => {
      req.session = activeSession
      next()
    })
    app.use(
      '/api/guides',
      createGuidesRouter({
        guideReviewService: service,
        User: h.User,
        sessions: {
          destroySession: async () => {},
        },
      }),
    )
    app.use(errorHandler)

    const server = await startServer(app)
    try {
      // 1. Reviewer A creates a 5-star review
      activeSession = makeSession(REVIEWER_A_ID)
      const csrfA = deriveCsrfToken(activeSession.csrfSecret)
      const createRes = await requestJson(server, {
        method: 'POST',
        path: `/api/guides/${GUIDE_ID}/reviews`,
        headers: { 'x-csrf-token': csrfA },
        body: {
          rating: 5,
          tripLocation: 'Obudu Ranch',
          comment: 'Knowledgeable and super safety-conscious!',
        },
      })
      assert.equal(createRes.status, 201)
      assert.equal(createRes.body.data.averageRating, 5)
      assert.equal(createRes.body.data.reviewCount, 1)
      assert.equal(createRes.body.data.review.reviewer.fullName, 'Adaeze Nwosu')
      assert.equal(createRes.body.data.review.reviewer.email, undefined)
      assert.equal(createRes.body.data.review.reviewer.passwordHash, undefined)
      assert.equal(createRes.body.data.review.reviewer.identityNinHash, undefined)

      // 2. Reviewer B creates a 4-star review -> avg = 4.5, count = 2
      activeSession = makeSession(REVIEWER_B_ID)
      const csrfB = deriveCsrfToken(activeSession.csrfSecret)
      const createResB = await requestJson(server, {
        method: 'POST',
        path: `/api/guides/${GUIDE_ID}/reviews`,
        headers: { 'x-csrf-token': csrfB },
        body: {
          rating: 4,
          tripLocation: 'Calabar',
          comment: 'Great local history tour.',
        },
      })
      assert.equal(createResB.status, 201)
      assert.equal(createResB.body.data.averageRating, 4.5)
      assert.equal(createResB.body.data.reviewCount, 2)

      // 3. Reviewer A updates their existing review via upsert (3 stars) -> avg = 3.5, still count = 2
      activeSession = makeSession(REVIEWER_A_ID)
      const updateResA = await requestJson(server, {
        method: 'POST',
        path: `/api/guides/${GUIDE_ID}/reviews`,
        headers: { 'x-csrf-token': csrfA },
        body: {
          rating: 3,
          tripLocation: 'Obudu Ranch',
          comment: 'Good overall, minor schedule delay.',
        },
      })
      assert.equal(updateResA.status, 200)
      assert.equal(updateResA.body.data.averageRating, 3.5)
      assert.equal(updateResA.body.data.reviewCount, 2)
      assert.equal(h.reviews.size, 2)

      // 4. Logged-out GET /api/guides/:guideUserId/reviews works cleanly with myReview = null
      activeSession = null
      const guestListRes = await requestJson(server, {
        path: `/api/guides/${GUIDE_ID}/reviews`,
      })
      assert.equal(guestListRes.status, 200)
      assert.equal(guestListRes.body.data.averageRating, 3.5)
      assert.equal(guestListRes.body.data.reviewCount, 2)
      assert.equal(guestListRes.body.data.myReview, null)
      assert.equal(guestListRes.body.data.reviews.length, 2)
      assert.equal(guestListRes.body.data.reviews[0].reviewer.email, undefined)

      // 5. Authenticated GET includes myReview
      activeSession = makeSession(REVIEWER_A_ID)
      const authedListRes = await requestJson(server, {
        path: `/api/guides/${GUIDE_ID}/reviews`,
      })
      assert.equal(authedListRes.status, 200)
      assert.equal(authedListRes.body.data.myReview.rating, 3)

      // 6. Profile and Search services surface accurate guideRating summary with zero private leaks
      const profileService = createProfileService({
        User: h.User,
        TourGuideProfile: h.TourGuideProfile,
        TourGuideReview: h.TourGuideReview,
        UserBlock: h.UserBlock,
      })
      const publicGuide = await profileService.getPublicProfile(GUIDE_ID, null)
      assert.equal(publicGuide.isVerifiedTourGuide, true)
      assert.deepEqual(publicGuide.guideRating, {
        averageRating: 3.5,
        reviewCount: 2,
      })
      assert.equal(publicGuide.email, undefined)
      assert.equal(publicGuide.passwordHash, undefined)

      const searchService = createSearchService({
        User: h.User,
        TourGuideProfile: h.TourGuideProfile,
        TourGuideReview: h.TourGuideReview,
        UserBlock: h.UserBlock,
      })
      const searchResult = await searchService.search({
        q: 'Calabar',
        type: 'guides',
      })
      assert.equal(searchResult.guides.length, 1)
      assert.deepEqual(searchResult.guides[0].guideRating, {
        averageRating: 3.5,
        reviewCount: 2,
      })
      assert.equal(searchResult.guides[0].averageRating, 3.5)
      assert.equal(searchResult.guides[0].reviewCount, 2)
      assert.equal(searchResult.guides[0].user.email, undefined)

      // 7. Reviewer A deletes their review -> avg = 4.0, count = 1
      activeSession = makeSession(REVIEWER_A_ID)
      const deleteRes = await requestJson(server, {
        method: 'DELETE',
        path: `/api/guides/${GUIDE_ID}/reviews/me`,
        headers: { 'x-csrf-token': csrfA },
      })
      assert.equal(deleteRes.status, 200)
      assert.equal(deleteRes.body.data.deleted, true)
      assert.equal(deleteRes.body.data.averageRating, 4)
      assert.equal(deleteRes.body.data.reviewCount, 1)
    } finally {
      await closeServer(server)
    }
  })

  it('rejects self-reviews, non-verified users, suspended guides, and blocked users', async () => {
    const h = createInMemoryGuideHarness()
    const service = createGuideReviewService({
      TourGuideReview: h.TourGuideReview,
      TourGuideProfile: h.TourGuideProfile,
      User: h.User,
      UserBlock: h.UserBlock,
    })

    // Self-review forbidden
    await assert.rejects(
      () => service.upsertGuideReview(GUIDE_ID, GUIDE_ID, { rating: 5 }),
      { status: 403, code: 'GUIDE_SELF_REVIEW_FORBIDDEN' },
    )

    // Non-verified user returns 404
    await assert.rejects(
      () => service.upsertGuideReview(NON_GUIDE_ID, REVIEWER_A_ID, { rating: 5 }),
      { status: 404, code: 'GUIDE_NOT_FOUND' },
    )

    // Suspended guide returns 404
    await assert.rejects(
      () => service.listGuideReviews(SUSPENDED_GUIDE_ID, { page: 1, limit: 20 }, null),
      { status: 404, code: 'GUIDE_NOT_FOUND' },
    )

    // Blocked in either direction -> 403 on write, 404 on read
    h.blocks.push({ blockerId: GUIDE_ID, blockedId: REVIEWER_A_ID })
    await assert.rejects(
      () => service.upsertGuideReview(GUIDE_ID, REVIEWER_A_ID, { rating: 4 }),
      { status: 403, code: 'GUIDE_REVIEW_FORBIDDEN' },
    )
    await assert.rejects(
      () => service.listGuideReviews(GUIDE_ID, { page: 1, limit: 20 }, REVIEWER_A_ID),
      { status: 404, code: 'GUIDE_NOT_FOUND' },
    )
  })
})
