'use strict'

process.env.NODE_ENV = 'test'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')

const { createDestinationsRouter } = require('../src/routes/destinations')
const { DestinationAccessDeniedError } = require('../src/utils/destinationErrors')
const { deriveCsrfToken } = require('../src/utils/csrf')
const errorHandler = require('../src/middlewares/errorHandler')

const OWNER_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ID = '22222222-2222-4222-8222-222222222222'
const DEST_ID = '33333333-3333-4333-8333-333333333333'
const CSRF_SECRET = 'test-csrf-secret-0123456789abcdef'
const CSRF_TOKEN = deriveCsrfToken(CSRF_SECRET)

const requestJson = (port, method, path, { headers = {}, body } = {}) =>
  new Promise((resolve, reject) => {
    const reqHeaders = { ...headers }
    let payload
    if (body !== undefined) {
      payload = Buffer.from(JSON.stringify(body))
      reqHeaders['Content-Type'] = 'application/json'
      reqHeaders['Content-Length'] = payload.length
    }
    const req = http.request(
      { host: '127.0.0.1', port, method, path, headers: reqHeaders },
      (res) => {
        let raw = ''
        res.on('data', (chunk) => {
          raw += chunk
        })
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            body: raw ? JSON.parse(raw) : null,
          })
        })
      },
    )
    req.on('error', reject)
    if (payload) req.write(payload)
    req.end()
  })

const buildApp = () => {
  const users = new Map([
    [OWNER_ID, { id: OWNER_ID, role: 'user', status: 'active', authVersion: 1, emailVerifiedAt: new Date() }],
    [OTHER_ID, { id: OTHER_ID, role: 'user', status: 'active', authVersion: 1, emailVerifiedAt: new Date() }],
  ])

  const User = { findByPk: async (id) => users.get(id) || null }

  const destinationService = {
    listDestinations: async () => ({
      destinations: [
        {
          id: DEST_ID,
          name: 'Obudu Mountain Resort',
          slug: 'obudu-mountain-resort',
          country: 'Nigeria',
          state: 'Cross River',
          location: 'Obanliku, Cross River State',
          description: 'Mountain cable cars and cool highland trails.',
          featured: true,
          creator: { id: OWNER_ID, fullName: 'Ada Traveller', profileImage: 'https://example.com/ada.jpg' },
          coverImage: null,
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    }),
    createDestination: async (userId, input) => ({
      id: DEST_ID,
      slug: 'lekki-conservation-centre',
      ...input,
      isOwner: true,
      creator: { id: userId, fullName: 'Ada Traveller', profileImage: null },
      images: [],
    }),
    updateDestination: async (destinationId, input, { userId }) => {
      if (userId !== OWNER_ID) throw new DestinationAccessDeniedError()
      return { id: destinationId, slug: 'obudu-mountain-resort', ...input, isOwner: true }
    },
    deleteDestination: async (_destinationId, { userId }) => {
      if (userId !== OWNER_ID) throw new DestinationAccessDeniedError()
    },
    listMyDestinationContributions: async (userId) =>
      userId === OWNER_ID
        ? [{ id: DEST_ID, name: 'Obudu Mountain Resort', slug: 'obudu-mountain-resort', isCreator: true, contributedPhotoCount: 1 }]
        : [],
    getDestination: async (idOrSlug, viewerUserId) => ({
      id: DEST_ID,
      name: 'Obudu Mountain Resort',
      slug: idOrSlug,
      isOwner: viewerUserId === OWNER_ID,
      images: [],
    }),
  }

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    const testUserId = req.headers['x-test-user']
    if (testUserId) {
      const now = Date.now()
      req.session = {
        userId: testUserId,
        roleAtLogin: 'user',
        authVersion: 1,
        csrfSecret: CSRF_SECRET,
        createdAt: now,
        lastSeenAt: now,
        absoluteExpiresAt: now + 60_000,
      }
    } else {
      req.session = {}
    }
    next()
  })

  app.use(
    '/api/destinations',
    createDestinationsRouter({
      destinationService,
      sessions: { destroySession: async () => {} },
      nodeEnv: 'development',
      User,
    }),
  )
  app.use(errorHandler)

  return app
}

test('destinations router serves public Explore, authenticated My Destinations, and enforces owner-only mutations', async () => {
  const app = buildApp()
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const { port } = server.address()

  try {
    // 1. Public Explore requires no login and includes contributor info
    const explore = await requestJson(port, 'GET', '/api/destinations')
    assert.equal(explore.status, 200)
    assert.equal(explore.body.data.destinations[0].name, 'Obudu Mountain Resort')
    assert.equal(explore.body.data.destinations[0].creator.fullName, 'Ada Traveller')

    // 2. My Destinations requires authentication
    const guestMine = await requestJson(port, 'GET', '/api/destinations/mine')
    assert.equal(guestMine.status, 401)

    const ownerMine = await requestJson(port, 'GET', '/api/destinations/mine', {
      headers: { 'x-test-user': OWNER_ID },
    })
    assert.equal(ownerMine.status, 200)
    assert.equal(ownerMine.body.data.destinations[0].isCreator, true)

    // 3. Verified user can contribute a destination (with CSRF)
    const created = await requestJson(port, 'POST', '/api/destinations', {
      headers: { 'x-test-user': OWNER_ID, 'x-csrf-token': CSRF_TOKEN },
      body: {
        name: 'Lekki Conservation Centre',
        country: 'Nigeria',
        state: 'Lagos',
        location: 'Lekki, Lagos',
        description: 'Home to Africa’s longest canopy walkway and peaceful nature boardwalks.',
      },
    })
    assert.equal(created.status, 201)
    assert.equal(created.body.data.destination.name, 'Lekki Conservation Centre')

    // 4. Non-owner is denied edit & delete (403)
    const otherEdit = await requestJson(port, 'PATCH', `/api/destinations/${DEST_ID}`, {
      headers: { 'x-test-user': OTHER_ID, 'x-csrf-token': CSRF_TOKEN },
      body: { name: 'Unauthorized Edit' },
    })
    assert.equal(otherEdit.status, 403)
    assert.equal(otherEdit.body.error.code, 'DESTINATION_ACCESS_DENIED')

    const otherDelete = await requestJson(port, 'DELETE', `/api/destinations/${DEST_ID}`, {
      headers: { 'x-test-user': OTHER_ID, 'x-csrf-token': CSRF_TOKEN },
    })
    assert.equal(otherDelete.status, 403)

    // 5. Owner can edit and delete
    const ownerEdit = await requestJson(port, 'PATCH', `/api/destinations/${DEST_ID}`, {
      headers: { 'x-test-user': OWNER_ID, 'x-csrf-token': CSRF_TOKEN },
      body: { description: 'Updated mountain guide with best dry-season tips.' },
    })
    assert.equal(ownerEdit.status, 200)

    const ownerDelete = await requestJson(port, 'DELETE', `/api/destinations/${DEST_ID}`, {
      headers: { 'x-test-user': OWNER_ID, 'x-csrf-token': CSRF_TOKEN },
    })
    assert.equal(ownerDelete.status, 204)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
