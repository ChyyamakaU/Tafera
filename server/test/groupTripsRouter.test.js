'use strict'

process.env.NODE_ENV = 'test'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')

const { createTripService } = require('../src/services/tripService')
const { createGroupTripsRouter } = require('../src/routes/groupTrips')
const { TripNotFoundError } = require('../src/utils/tripErrors')
const { deriveCsrfToken } = require('../src/utils/csrf')
const errorHandler = require('../src/middlewares/errorHandler')

const ORGANIZER_ID = '11111111-1111-4111-8111-111111111111'
const MEMBER_ID = '22222222-2222-4222-8222-222222222222'
const UNVERIFIED_ID = '33333333-3333-4333-8333-333333333333'
const TRIP_ID = '44444444-4444-4444-8444-444444444444'
const PARTICIPANT_ID = '55555555-5555-4555-8555-555555555555'
const CSRF_SECRET = 'test-group-trips-csrf-secret-0123456789'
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

test('tripService.listPublicGroupTrips returns published group trips with organizer, destinations, spots and viewer participation', async () => {
  const tripRow = {
    id: TRIP_ID,
    userId: ORGANIZER_ID,
    title: 'Obudu Mountain Resort Weekend',
    description: 'Cable cars, cool plateau hikes, and group dinner.',
    tripType: 'group',
    startDate: '2027-04-10',
    endDate: '2027-04-13',
    maxParticipants: 8,
    status: 'published',
    createdAt: new Date('2026-11-20T10:00:00Z'),
    updatedAt: new Date('2026-11-20T10:00:00Z'),
    creator: {
      id: ORGANIZER_ID,
      fullName: 'Ada Traveller',
      username: 'ada_travels',
      profileImage: 'https://example.com/ada.jpg',
      bio: 'Explorer',
      emailVerifiedAt: new Date(),
    },
    destinations: [
      {
        destination: {
          id: 'dest-1',
          name: 'Obudu Mountain Resort',
          slug: 'obudu-mountain-resort',
          state: 'Cross River',
          country: 'Nigeria',
          location: 'Obanliku, Cross River State',
          status: 'published',
        },
      },
    ],
  }

  let capturedWhere = null
  const service = createTripService({
    Trip: {
      findAndCountAll: async (options) => {
        capturedWhere = options.where
        return { count: 1, rows: [tripRow] }
      },
    },
    TripDestination: {},
    TripParticipant: {
      count: async () => 3,
      findOne: async ({ where }) =>
        where.userId === MEMBER_ID
          ? { id: PARTICIPANT_ID, tripId: TRIP_ID, userId: MEMBER_ID, status: 'pending', joinedAt: null }
          : null,
    },
    Destination: {},
    DestinationImage: {},
    User: {},
    sequelize: {},
  })

  // Authenticated community member receives spotsRemaining + own participation status
  const memberRes = await service.listPublicGroupTrips(MEMBER_ID, { page: 1, limit: 12 })
  assert.deepEqual(capturedWhere, { tripType: 'group', status: 'published' })
  assert.equal(memberRes.trips.length, 1)
  assert.equal(memberRes.trips[0].creator.fullName, 'Ada Traveller')
  assert.equal(memberRes.trips[0].creator.profileImage, 'https://example.com/ada.jpg')
  assert.equal(memberRes.trips[0].destinations[0].name, 'Obudu Mountain Resort')
  assert.equal(memberRes.trips[0].approvedCount, 3)
  assert.equal(memberRes.trips[0].spotsRemaining, 5)
  assert.equal(memberRes.trips[0].isOrganizer, false)
  assert.equal(memberRes.trips[0].myParticipation.status, 'pending')

  // Anonymous guest receives myParticipation: null
  const guestRes = await service.listPublicGroupTrips(null, { page: 1, limit: 12 })
  assert.equal(guestRes.trips[0].myParticipation, null)
  assert.equal(guestRes.trips[0].isOrganizer, false)
})

test('tripService.listMyGroupTrips returns organizer-scoped group trips with pending requests and participants', async () => {
  const tripRow = {
    id: TRIP_ID,
    userId: ORGANIZER_ID,
    title: 'Yankari Game Reserve Safari',
    description: 'Wikki Warm Springs and guided wildlife drives.',
    tripType: 'group',
    startDate: '2027-05-01',
    endDate: '2027-05-04',
    maxParticipants: 6,
    status: 'published',
    createdAt: new Date('2026-11-25T10:00:00Z'),
    updatedAt: new Date('2026-11-25T10:00:00Z'),
  }

  let capturedWhere = null
  const service = createTripService({
    Trip: {
      findAndCountAll: async (options) => {
        capturedWhere = options.where
        return { count: 1, rows: [tripRow] }
      },
    },
    TripDestination: {},
    TripParticipant: {
      findAll: async () => [
        {
          id: PARTICIPANT_ID,
          tripId: TRIP_ID,
          status: 'pending',
          joinedAt: null,
          createdAt: new Date('2026-11-26T10:00:00Z'),
          updatedAt: new Date('2026-11-26T10:00:00Z'),
          participant: { id: MEMBER_ID, fullName: 'Chidi Explorer', profileImage: 'https://example.com/chidi.jpg' },
        },
        {
          id: '66666666-6666-4666-8666-666666666666',
          tripId: TRIP_ID,
          status: 'approved',
          joinedAt: new Date('2026-11-26T12:00:00Z'),
          createdAt: new Date('2026-11-25T12:00:00Z'),
          updatedAt: new Date('2026-11-26T12:00:00Z'),
          participant: { id: '77777777-7777-4777-8777-777777777777', fullName: 'Sade Ade', profileImage: null },
        },
      ],
    },
    Destination: {},
    DestinationImage: {},
    User: {},
    sequelize: {},
  })

  const result = await service.listMyGroupTrips(ORGANIZER_ID, { page: 1, limit: 20 })
  assert.deepEqual(capturedWhere, { userId: ORGANIZER_ID, tripType: 'group' })
  assert.equal(result.trips.length, 1)
  assert.equal(result.trips[0].isOrganizer, true)
  assert.equal(result.trips[0].pendingRequestCount, 1)
  assert.equal(result.trips[0].approvedCount, 1)
  assert.equal(result.trips[0].spotsRemaining, 5)
  assert.equal(result.trips[0].participants.length, 2)
  assert.equal(result.trips[0].participants[0].user.fullName, 'Chidi Explorer')
})

test('groupTrips router separates public discovery, organizer dashboard, and enforces organizer-only mutations', async () => {
  const users = new Map([
    [
      ORGANIZER_ID,
      {
        id: ORGANIZER_ID,
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date(),
        identityVerificationStatus: 'verified',
      },
    ],
    [MEMBER_ID, { id: MEMBER_ID, role: 'user', status: 'active', authVersion: 1, emailVerifiedAt: new Date() }],
    [UNVERIFIED_ID, { id: UNVERIFIED_ID, role: 'user', status: 'active', authVersion: 1, emailVerifiedAt: null }],
  ])
  const User = { findByPk: async (id) => users.get(id) || null }

  const tripService = {
    listPublicGroupTrips: async (viewerUserId) => ({
      trips: [
        {
          id: TRIP_ID,
          title: 'Erin Ijesha Waterfalls Day Trip',
          tripType: 'group',
          status: 'published',
          spotsRemaining: 4,
          creator: { id: ORGANIZER_ID, fullName: 'Ada Traveller', profileImage: null },
          myParticipation: viewerUserId === MEMBER_ID ? { id: PARTICIPANT_ID, status: 'pending' } : null,
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    }),
    listMyGroupTrips: async (userId) => ({
      trips: userId === ORGANIZER_ID
        ? [{ id: TRIP_ID, title: 'Erin Ijesha Waterfalls Day Trip', pendingRequestCount: 1, participants: [] }]
        : [],
      pagination: { page: 1, limit: 20, total: userId === ORGANIZER_ID ? 1 : 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    }),
    createTrip: async (_userId, input) => ({ id: TRIP_ID, ...input }),
    updateTrip: async (userId, tripId, input) => {
      if (userId !== ORGANIZER_ID) throw new TripNotFoundError()
      return { id: tripId, ...input }
    },
    deleteTrip: async (userId) => {
      if (userId !== ORGANIZER_ID) throw new TripNotFoundError()
    },
    getTrip: async (tripId) => ({ id: tripId, title: 'Erin Ijesha Waterfalls Day Trip' }),
  }

  const tripParticipationService = {
    requestJoin: async (_userId, tripId) => ({
      participation: { id: PARTICIPANT_ID, tripId, status: 'pending' },
      created: true,
    }),
    leaveTrip: async (_userId, tripId) => ({ id: PARTICIPANT_ID, tripId, status: 'cancelled' }),
    getOwnParticipation: async () => null,
    listParticipants: async (ownerId) => {
      if (ownerId !== ORGANIZER_ID) throw new TripNotFoundError()
      return { participants: [], pagination: { total: 0 } }
    },
    moderateParticipant: async (ownerId, tripId, participantId, input) => {
      if (ownerId !== ORGANIZER_ID) throw new TripNotFoundError()
      return { id: participantId, tripId, status: input.status }
    },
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
    '/api/group-trips',
    createGroupTripsRouter({
      tripService,
      tripParticipationService,
      sessions: { destroySession: async () => {} },
      nodeEnv: 'development',
      User,
    }),
  )
  app.use(errorHandler)

  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const { port } = server.address()

  try {
    // 1. Public discovery works without login
    const guestPublic = await requestJson(port, 'GET', '/api/group-trips')
    assert.equal(guestPublic.status, 200)
    assert.equal(guestPublic.body.data.trips[0].title, 'Erin Ijesha Waterfalls Day Trip')
    assert.equal(guestPublic.body.data.trips[0].myParticipation, null)

    // 2. Authenticated member gets their participation status on public discovery
    const memberPublic = await requestJson(port, 'GET', '/api/group-trips', {
      headers: { 'x-test-user': MEMBER_ID },
    })
    assert.equal(memberPublic.status, 200)
    assert.equal(memberPublic.body.data.trips[0].myParticipation.status, 'pending')

    // 3. /mine requires verified auth
    const guestMine = await requestJson(port, 'GET', '/api/group-trips/mine')
    assert.equal(guestMine.status, 401)
    const unverifiedMine = await requestJson(port, 'GET', '/api/group-trips/mine', {
      headers: { 'x-test-user': UNVERIFIED_ID },
    })
    assert.equal(unverifiedMine.status, 403)
    const ownerMine = await requestJson(port, 'GET', '/api/group-trips/mine', {
      headers: { 'x-test-user': ORGANIZER_ID },
    })
    assert.equal(ownerMine.status, 200)
    assert.equal(ownerMine.body.data.trips[0].pendingRequestCount, 1)

    // 4. Non-organizer cannot edit, moderate, or delete another user's group trip
    const memberEdit = await requestJson(port, 'PATCH', `/api/group-trips/${TRIP_ID}`, {
      headers: { 'x-test-user': MEMBER_ID, 'x-csrf-token': CSRF_TOKEN },
      body: { title: 'Hijacked' },
    })
    assert.equal(memberEdit.status, 404)

    const memberModerate = await requestJson(
      port,
      'PATCH',
      `/api/group-trips/${TRIP_ID}/participants/${PARTICIPANT_ID}`,
      {
        headers: { 'x-test-user': MEMBER_ID, 'x-csrf-token': CSRF_TOKEN },
        body: { status: 'approved' },
      },
    )
    assert.equal(memberModerate.status, 404)

    const memberDelete = await requestJson(port, 'DELETE', `/api/group-trips/${TRIP_ID}`, {
      headers: { 'x-test-user': MEMBER_ID, 'x-csrf-token': CSRF_TOKEN },
    })
    assert.equal(memberDelete.status, 404)

    // 5. Community member can request to join and leave
    const joinRes = await requestJson(port, 'POST', `/api/group-trips/${TRIP_ID}/join`, {
      headers: { 'x-test-user': MEMBER_ID, 'x-csrf-token': CSRF_TOKEN },
      body: {},
    })
    assert.equal(joinRes.status, 201)

    const leaveRes = await requestJson(port, 'DELETE', `/api/group-trips/${TRIP_ID}/join`, {
      headers: { 'x-test-user': MEMBER_ID, 'x-csrf-token': CSRF_TOKEN },
    })
    assert.equal(leaveRes.status, 200)

    // 6. Organizer can create, edit, moderate join requests, and delete
    const createRes = await requestJson(port, 'POST', '/api/group-trips', {
      headers: { 'x-test-user': ORGANIZER_ID, 'x-csrf-token': CSRF_TOKEN },
      body: {
        title: 'Obudu Mountain Resort Weekend',
        startDate: '2027-06-01',
        endDate: '2027-06-04',
        maxParticipants: 8,
      },
    })
    assert.equal(createRes.status, 201)
    assert.equal(createRes.body.data.trip.tripType, 'group')
    assert.equal(createRes.body.data.trip.status, 'published')

    const approveRes = await requestJson(
      port,
      'PATCH',
      `/api/group-trips/${TRIP_ID}/participants/${PARTICIPANT_ID}`,
      {
        headers: { 'x-test-user': ORGANIZER_ID, 'x-csrf-token': CSRF_TOKEN },
        body: { status: 'approved' },
      },
    )
    assert.equal(approveRes.status, 200)
    assert.equal(approveRes.body.data.participation.status, 'approved')

    const ownerDelete = await requestJson(port, 'DELETE', `/api/group-trips/${TRIP_ID}`, {
      headers: { 'x-test-user': ORGANIZER_ID, 'x-csrf-token': CSRF_TOKEN },
    })
    assert.equal(ownerDelete.status, 204)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
