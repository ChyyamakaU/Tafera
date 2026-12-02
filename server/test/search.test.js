'use strict'

process.env.NODE_ENV = 'test'
process.env.SESSION_SECRET = 'test-only-session-secret-0123456789abcdef'

const http = require('node:http')
const { test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const { Op } = require('sequelize')

const {
  parsePopularDestinationsQuery,
  parseSearchQuery,
} = require('../src/validators/search')
const {
  createSearchService,
  escapeLikePattern,
} = require('../src/services/searchService')
const { createSearchRouter } = require('../src/routes/search')
const { ValidationError } = require('../src/utils/authErrors')
const errorHandler = require('../src/middlewares/errorHandler')

const VIEWER_ID = '11111111-1111-4111-8111-111111111111'
const TRAVELLER_ONE_ID = '22222222-2222-4222-8222-222222222222'
const TRAVELLER_TWO_ID = '33333333-3333-4333-8333-333333333333'
const GUIDE_USER_ID = '44444444-4444-4444-8444-444444444444'
const SUSPENDED_USER_ID = '55555555-5555-4555-8555-555555555555'
const SYSTEM_USER_ID = '66666666-6666-4666-8666-666666666666'

test('search validators normalize defaults, trim query, and reject oversized or invalid params', () => {
  assert.deepEqual(parseSearchQuery({}), { q: '', type: 'all', limit: 10 })
  assert.deepEqual(
    parseSearchQuery({ q: '  Lagos  ', type: 'GUIDES', limit: '25' }),
    { q: 'Lagos', type: 'guides', limit: 25 },
  )
  assert.deepEqual(parsePopularDestinationsQuery({ limit: '8' }), { limit: 8 })
  assert.throws(() => parseSearchQuery({ q: 'x'.repeat(101) }), ValidationError)
  assert.throws(() => parseSearchQuery({ type: 'invalid' }), ValidationError)
  assert.throws(() => parseSearchQuery({ limit: '99' }), ValidationError)
})

test('escapeLikePattern escapes SQL LIKE wildcards and backslashes safely', () => {
  assert.equal(escapeLikePattern('100%_lagos\\island'), '100\\%\\_lagos\\\\island')
})

test('searchService searches travellers, posts/locations, and verified guides with strict privacy & exclusion rules', async () => {
  const recent = new Date(Date.now() - 60 * 1000)
  const userQueries = []
  const postQueries = []
  const guideQueries = []

  const activeTraveller = {
    id: TRAVELLER_ONE_ID,
    fullName: 'Adaeze Lagos',
    username: 'adaeze_lagos',
    email: 'adaeze@example.com',
    bio: 'Exploring coastal Lagos',
    city: 'Lagos',
    state: 'Lagos',
    profileImage: 'https://example.com/adaeze.jpg',
    status: 'active',
    identityVerificationStatus: 'verified',
    passwordHash: 'secret-hash',
    identityNinHash: 'secret-nin-hash',
    lastActiveAt: recent,
    preferences: { showOnlineStatus: true, allowPrivateMessages: true },
    createdAt: '2026-01-01T00:00:00.000Z',
  }

  const unfollowedTraveller = {
    id: TRAVELLER_TWO_ID,
    fullName: 'Chinedu Okafor',
    username: 'chinedu',
    email: 'chinedu@example.com',
    bio: 'Weekend trips to Lagos beaches',
    city: 'Enugu',
    state: 'Enugu',
    profileImage: null,
    status: 'active',
    identityVerificationStatus: 'unverified',
    lastActiveAt: null,
    preferences: { showOnlineStatus: true },
    createdAt: '2026-01-02T00:00:00.000Z',
  }

  const viewerRecord = {
    ...activeTraveller,
    id: VIEWER_ID,
    fullName: 'Viewer Lagos',
    username: 'viewer_lagos',
  }

  const suspendedRecord = {
    ...activeTraveller,
    id: SUSPENDED_USER_ID,
    fullName: 'Suspended Lagos',
    username: 'suspended_lagos',
    status: 'suspended',
  }

  const systemRecord = {
    ...activeTraveller,
    id: SYSTEM_USER_ID,
    fullName: 'Tafera Team Lagos',
    username: 'tafera',
    email: 'welcome@tafera.app',
  }

  const postExactLocation = {
    id: '77777777-7777-4777-8777-777777777771',
    content: 'Sunset views at the jetty',
    location: 'Lagos',
    author: activeTraveller,
    destination: null,
    images: [],
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
  }

  const postBodyMatch = {
    id: '77777777-7777-4777-8777-777777777772',
    content: 'Just returned from a great Lagos weekend!',
    location: 'Abuja',
    author: unfollowedTraveller,
    destination: null,
    images: [],
    createdAt: '2026-11-25T10:00:00.000Z',
    updatedAt: '2026-11-25T10:00:00.000Z',
  }

  const postSystemAuthor = {
    id: '77777777-7777-4777-8777-777777777773',
    content: 'Welcome to Lagos on Tafera',
    location: 'Lagos',
    author: systemRecord,
    destination: null,
    images: [],
    createdAt: '2026-11-26T10:00:00.000Z',
    updatedAt: '2026-11-26T10:00:00.000Z',
  }

  const verifiedGuide = {
    id: '88888888-8888-4888-8888-888888888881',
    userId: GUIDE_USER_ID,
    city: 'Lagos',
    state: 'Lagos',
    bio: 'Heritage walks and food tours around Victoria Island.',
    specialties: ['Food Tours', 'Heritage Walks'],
    languages: ['English', 'Yoruba'],
    dailyRate: 45000,
    yearsExperience: 5,
    verificationStatus: 'verified',
    verifiedAt: '2026-10-01T00:00:00.000Z',
    ninLast4: '1234',
    ninHash: 'super-secret-nin-hash',
    selfieImageUrl: 'https://private.example.com/selfie.jpg',
    user: {
      id: GUIDE_USER_ID,
      fullName: 'Tunde Bakare',
      username: 'tunde_guide',
      profileImage: 'https://example.com/tunde.jpg',
      bio: 'Local guide',
      status: 'active',
      lastActiveAt: recent,
      preferences: { showOnlineStatus: true },
    },
  }

  const pendingGuide = {
    ...verifiedGuide,
    id: '88888888-8888-4888-8888-888888888882',
    verificationStatus: 'pending',
  }

  const service = createSearchService({
    User: {
      async findAll(options) {
        userQueries.push(options)
        return [viewerRecord, systemRecord, suspendedRecord, unfollowedTraveller, activeTraveller]
      },
    },
    Post: {
      async findAll(options) {
        postQueries.push(options)
        return [postBodyMatch, postSystemAuthor, postExactLocation]
      },
    },
    PostLike: {
      async findAll({ where }) {
        if (where.userId === VIEWER_ID) return [{ postId: postExactLocation.id }]
        return [
          { postId: postExactLocation.id, count: '4' },
          { postId: postBodyMatch.id, count: '1' },
        ]
      },
    },
    SavedPost: {
      async findAll() {
        return [{ postId: postBodyMatch.id }]
      },
    },
    Follow: {
      async findAll() {
        return [{ followingId: TRAVELLER_ONE_ID }]
      },
    },
    TourGuideProfile: {
      async findAll(options) {
        guideQueries.push(options)
        return [verifiedGuide, pendingGuide]
      },
    },
  })

  const result = await service.search({
    q: 'Lagos',
    type: 'all',
    limit: 10,
    viewerUserId: VIEWER_ID,
  })

  // Travellers: excludes viewer, suspended, and @tafera; exposes isFollowing & isOnline; leaks no secrets
  assert.equal(result.travellers.length, 2)
  assert.equal(result.travellers[0].id, TRAVELLER_ONE_ID)
  assert.equal(result.travellers[0].isFollowing, true)
  assert.equal(result.travellers[0].isOnline, true)
  assert.equal(result.travellers[0].isIdentityVerified, true)
  assert.equal(result.travellers[1].id, TRAVELLER_TWO_ID)
  assert.equal(result.travellers[1].isFollowing, false)

  // Posts: excludes @tafera, prioritizes exact location match before newer body-only match, enriches likes/saves
  assert.equal(result.posts.length, 2)
  assert.equal(result.posts[0].id, postExactLocation.id)
  assert.equal(result.posts[0].location, 'Lagos')
  assert.equal(result.posts[0].likeCount, 4)
  assert.equal(result.posts[0].isLiked, true)
  assert.equal(result.posts[0].isSaved, false)
  assert.equal(result.posts[1].id, postBodyMatch.id)
  assert.equal(result.posts[1].isSaved, true)

  // Guides: returns only verified guides with online status and zero private verification fields
  assert.equal(result.guides.length, 1)
  assert.equal(result.guides[0].id, verifiedGuide.id)
  assert.equal(result.guides[0].isVerified, true)
  assert.equal(result.guides[0].user.isOnline, true)

  // Zero private fields leaked anywhere in payload
  const json = JSON.stringify(result)
  for (const sensitive of [
    'adaeze@example.com',
    'chinedu@example.com',
    'secret-hash',
    'secret-nin-hash',
    'super-secret-nin-hash',
    'ninLast4',
    'selfieImageUrl',
    'lastActiveAt',
    'preferences',
  ]) {
    assert.equal(json.includes(sensitive), false, `expected payload not to leak ${sensitive}`)
  }

  // Wildcard escaping verified in SQL query predicates
  await service.search({ q: '50%_off', type: 'posts', limit: 5, viewerUserId: VIEWER_ID })
  assert.equal(postQueries[1].where[Op.or][0].location[Op.iLike], '%50\\%\\_off%')
})

test('getPopularDestinations aggregates non-null active locations ordered by count descending', async () => {
  const service = createSearchService({
    User: {},
    Post: {
      async findAll() {
        return [
          { id: '1', location: 'Lagos', author: { status: 'active', username: 'ada' } },
          { id: '2', location: 'Lagos', author: { status: 'active', username: 'chidi' } },
          { id: '3', location: 'Obudu', author: { status: 'active', username: 'amina' } },
          { id: '4', location: 'Lagos', author: { status: 'suspended', username: 'bad' } },
          { id: '5', location: 'Abuja', author: { status: 'active', username: 'tafera' } },
          { id: '6', location: null, author: { status: 'active', username: 'ada' } },
          { id: '7', location: 'Zanzibar', author: { status: 'active', username: 'tunde' } },
          { id: '8', location: 'Zanzibar', author: { status: 'active', username: 'kemi' } },
          { id: '9', location: 'Zanzibar', author: { status: 'active', username: 'zainab' } },
        ]
      },
    },
  })

  const destinations = await service.getPopularDestinations({ limit: 10 })
  assert.deepEqual(destinations, [
    { location: 'Zanzibar', postCount: 3 },
    { location: 'Lagos', postCount: 2 },
    { location: 'Obudu', postCount: 1 },
  ])
})

test('search router enforces authentication, serves GET /api/search and GET /api/search/destinations, and validates queries', async () => {
  const verifiedUser = {
    id: VIEWER_ID,
    role: 'user',
    status: 'active',
    authVersion: 1,
    emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
  }
  const searchService = {
    async search(input) {
      return {
        query: input.q,
        type: input.type,
        travellers: [],
        posts: [],
        guides: [],
        popularDestinations: input.q.length < 2 ? [{ location: 'Lagos', postCount: 5 }] : [],
      }
    },
    async getPopularDestinations({ limit }) {
      return [{ location: 'Lagos', postCount: 5 }].slice(0, limit)
    },
  }

  let authenticated = true
  const router = createSearchRouter({
    User: {
      async findByPk(id) {
        return id === VIEWER_ID ? verifiedUser : null
      },
    },
    searchService,
    sessions: { async destroySession() { return { destroyed: true } } },
    nodeEnv: 'test',
  })

  const app = express()
  app.use((req, _res, next) => {
    if (authenticated) {
      const now = Date.now()
      req.session = {
        userId: VIEWER_ID,
        roleAtLogin: 'user',
        authVersion: 1,
        createdAt: now,
        lastSeenAt: now,
        absoluteExpiresAt: now + 60_000,
        csrfSecret: 'a'.repeat(64),
      }
    }
    next()
  })
  app.use('/api/search', router)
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
    const emptyRes = await get('/api/search')
    assert.equal(emptyRes.status, 200)
    assert.deepEqual(emptyRes.json.data.popularDestinations, [
      { location: 'Lagos', postCount: 5 },
    ])

    const destRes = await get('/api/search/destinations?limit=5')
    assert.equal(destRes.status, 200)
    assert.deepEqual(destRes.json.data.destinations, [
      { location: 'Lagos', postCount: 5 },
    ])

    const invalidRes = await get('/api/search?type=badtype')
    assert.equal(invalidRes.status, 400)
    assert.equal(invalidRes.json.error.code, 'VALIDATION_ERROR')

    authenticated = false
    const unauthRes = await get('/api/search?q=Lagos')
    assert.equal(unauthRes.status, 401)
    assert.equal(unauthRes.json.error.code, 'AUTH_REQUIRED')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
