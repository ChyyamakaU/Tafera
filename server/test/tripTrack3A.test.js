'use strict'

process.env.NODE_ENV = 'test'
process.env.SESSION_SECRET =
  'test-only-session-secret-0123456789abcdef'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')

const {
  parseCreateTrip,
  parseUpdateTrip,
} = require('../src/validators/trip')
const {
  parseParticipantConfirmation,
} = require('../src/validators/tripParticipant')
const { ValidationError } = require('../src/utils/authErrors')
const {
  TripForbiddenError,
  TripNotFoundError,
  TripParticipantNotApprovedError,
} = require('../src/utils/tripErrors')
const { createTripService } = require('../src/services/tripService')
const {
  createTripParticipationService,
} = require('../src/services/tripParticipationService')
const {
  createTripParticipationController,
} = require('../src/controllers/tripParticipationController')
const errorHandler = require('../src/middlewares/errorHandler')
const { createTripsRouter } = require('../src/routes/trips')
const { createGroupTripsRouter } = require('../src/routes/groupTrips')

const OWNER_ID = '90000000-0000-4000-8000-000000000001'
const APPROVED_USER_ID = '90000000-0000-4000-8000-000000000002'
const PENDING_USER_ID = '90000000-0000-4000-8000-000000000003'
const OTHER_USER_ID = '90000000-0000-4000-8000-000000000004'
const TRIP_ID = '10000000-0000-4000-8000-000000000001'
const PARTICIPANT_ID = '20000000-0000-4000-8000-000000000001'

const buildGroupTrip = (overrides = {}) => ({
  id: TRIP_ID,
  userId: OWNER_ID,
  title: 'Obudu Mountain Weekend',
  description: 'Cable cars and hiking',
  tripType: 'group',
  startDate: '2027-08-01',
  endDate: '2027-08-04',
  maxParticipants: 8,
  status: 'published',
  estimatedBudget: 85000,
  budgetCurrency: 'NGN',
  inclusions: ['transport', 'accommodation', 'local_guide'],
  whatsappGroupLink: 'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv',
  meetingPoint: 'Berger Bus Stop, Lagos — 6:00 AM',
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
  updatedAt: new Date('2026-12-01T10:00:00.000Z'),
  destinations: [],
  itineraries: [],
  ...overrides,
})

const createFakeSequelize = () => ({
  async transaction(callback) {
    return callback({ LOCK: { UPDATE: 'UPDATE' } })
  },
})

const detailsFor = (fn) => {
  try {
    fn()
  } catch (error) {
    assert.ok(error instanceof ValidationError)
    assert.equal(error.status, 400)
    return error.details
  }
  assert.fail('Expected ValidationError')
}

test('create and update trip validation accepts budget, currency, inclusions, WhatsApp link, and meeting point', () => {
  const created = parseCreateTrip({
    title: 'Obudu Weekend',
    tripType: 'group',
    startDate: '2027-08-01',
    endDate: '2027-08-04',
    status: 'published',
    estimatedBudget: '85000',
    budgetCurrency: ' ngn ',
    inclusions: ['transport', 'meals', 'transport'],
    whatsappGroupLink: 'https://chat.whatsapp.com/AbCdEf12345',
    meetingPoint: '  Berger Bus Stop, Lagos  ',
  })

  assert.equal(created.estimatedBudget, 85000)
  assert.equal(created.budgetCurrency, 'NGN')
  assert.deepEqual(created.inclusions, ['transport', 'meals'])
  assert.equal(created.whatsappGroupLink, 'https://chat.whatsapp.com/AbCdEf12345')
  assert.equal(created.meetingPoint, 'Berger Bus Stop, Lagos')

  const waMe = parseUpdateTrip({
    whatsappGroupLink: 'https://wa.me/2348012345678',
    estimatedBudget: 0,
    budgetCurrency: 'usd',
  })
  assert.equal(waMe.whatsappGroupLink, 'https://wa.me/2348012345678')
  assert.equal(waMe.estimatedBudget, 0)
  assert.equal(waMe.budgetCurrency, 'USD')

  const cleared = parseUpdateTrip({
    estimatedBudget: '',
    whatsappGroupLink: '',
    meetingPoint: '',
  })
  assert.deepEqual(cleared, {
    estimatedBudget: null,
    whatsappGroupLink: null,
    meetingPoint: null,
  })
})

test('trip validation rejects invalid WhatsApp URLs, negative budgets, and unsupported currencies or inclusions', () => {
  const base = {
    title: 'Obudu Weekend',
    startDate: '2027-08-01',
    endDate: '2027-08-04',
  }

  for (const badLink of [
    'http://chat.whatsapp.com/insecure',
    'javascript:alert(1)',
    'https://evil.example.com/chat.whatsapp.com',
    'https://whatsapp.com/not-invite',
    'not-a-url',
  ]) {
    const details = detailsFor(() =>
      parseCreateTrip({ ...base, whatsappGroupLink: badLink }),
    )
    assert.equal(
      details.some((d) => d.field === 'whatsappGroupLink'),
      true,
      `expected whatsappGroupLink error for ${badLink}`,
    )
  }

  for (const badBudget of [-1, -500, 12.5, 'abc']) {
    const details = detailsFor(() =>
      parseCreateTrip({ ...base, estimatedBudget: badBudget }),
    )
    assert.equal(
      details.some((d) => d.field === 'estimatedBudget'),
      true,
      `expected estimatedBudget error for ${badBudget}`,
    )
  }

  assert.equal(
    detailsFor(() => parseCreateTrip({ ...base, budgetCurrency: 'BTC' })).some(
      (d) => d.field === 'budgetCurrency',
    ),
    true,
  )

  assert.equal(
    detailsFor(() => parseCreateTrip({ ...base, inclusions: ['flights'] })).some(
      (d) => d.field.startsWith('inclusions'),
    ),
    true,
  )

  assert.equal(
    detailsFor(() => parseCreateTrip({ ...base, meetingPoint: 'x'.repeat(301) })).some(
      (d) => d.field === 'meetingPoint',
    ),
    true,
  )
})

test('public trip listings expose budget and hasCoordinationDetails without leaking private coordination fields', async () => {
  const tripRow = buildGroupTrip({
    creator: {
      id: OWNER_ID,
      fullName: 'Ada Organiser',
      username: 'ada',
      profileImage: null,
      bio: null,
      identityVerificationStatus: 'approved',
    },
  })

  const service = createTripService({
    Trip: {
      associations: { creator: { target: {} } },
      async findAndCountAll() {
        return { count: 1, rows: [tripRow] }
      },
    },
    TripDestination: {},
    TripParticipant: {
      async count() {
        return 2
      },
      async findOne() {
        return null
      },
    },
    Destination: {},
    DestinationImage: {},
    User: {},
    sequelize: createFakeSequelize(),
  })

  const publicTrips = await service.listPublicTrips(null, { page: 1, limit: 6 })
  assert.equal(publicTrips.trips[0].estimatedBudget, 85000)
  assert.equal(publicTrips.trips[0].budgetCurrency, 'NGN')
  assert.deepEqual(publicTrips.trips[0].inclusions, [
    'transport',
    'accommodation',
    'local_guide',
  ])
  assert.equal(publicTrips.trips[0].hasCoordinationDetails, true)
  assert.equal(Object.hasOwn(publicTrips.trips[0], 'whatsappGroupLink'), false)
  assert.equal(Object.hasOwn(publicTrips.trips[0], 'meetingPoint'), false)

  const publicGroupTrips = await service.listPublicGroupTrips(APPROVED_USER_ID, {
    page: 1,
    limit: 12,
  })
  assert.equal(publicGroupTrips.trips[0].estimatedBudget, 85000)
  assert.equal(publicGroupTrips.trips[0].hasCoordinationDetails, true)
  assert.equal(Object.hasOwn(publicGroupTrips.trips[0], 'whatsappGroupLink'), false)
  assert.equal(Object.hasOwn(publicGroupTrips.trips[0], 'meetingPoint'), false)
})

test('getTrip gates whatsappGroupLink and meetingPoint strictly to creator and approved participants', async () => {
  const tripRow = buildGroupTrip()

  const makeService = (approvedUserIds = []) =>
    createTripService({
      Trip: {
        async findOne() {
          return tripRow
        },
      },
      TripDestination: {},
      TripParticipant: {
        async findOne({ where }) {
          if (
            where.tripId === TRIP_ID &&
            where.status === 'approved' &&
            approvedUserIds.includes(where.userId)
          ) {
            return { id: PARTICIPANT_ID }
          }
          return null
        },
      },
      Destination: {},
      DestinationImage: {},
      User: {},
      sequelize: createFakeSequelize(),
    })

  const service = makeService([APPROVED_USER_ID])

  // Guest: hidden
  const guestView = await service.getTrip(TRIP_ID, null)
  assert.equal(guestView.hasCoordinationDetails, true)
  assert.equal(Object.hasOwn(guestView, 'whatsappGroupLink'), false)
  assert.equal(Object.hasOwn(guestView, 'meetingPoint'), false)

  // Pending / unapproved viewer: hidden
  const pendingView = await service.getTrip(TRIP_ID, PENDING_USER_ID)
  assert.equal(pendingView.hasCoordinationDetails, true)
  assert.equal(Object.hasOwn(pendingView, 'whatsappGroupLink'), false)
  assert.equal(Object.hasOwn(pendingView, 'meetingPoint'), false)

  // Approved participant: visible
  const approvedView = await service.getTrip(TRIP_ID, APPROVED_USER_ID)
  assert.equal(approvedView.hasCoordinationDetails, true)
  assert.equal(
    approvedView.whatsappGroupLink,
    'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv',
  )
  assert.equal(approvedView.meetingPoint, 'Berger Bus Stop, Lagos — 6:00 AM')

  // Creator: visible
  const creatorView = await service.getTrip(TRIP_ID, OWNER_ID)
  assert.equal(creatorView.isCreator, true)
  assert.equal(
    creatorView.whatsappGroupLink,
    'https://chat.whatsapp.com/AbCdEfGhIjKlMnOpQrStUv',
  )
  assert.equal(creatorView.meetingPoint, 'Berger Bus Stop, Lagos — 6:00 AM')
})

test('confirmParticipant allows organiser to toggle confirmation on approved participants and rejects non-creators (403) and pending participants (400)', async () => {
  assert.deepEqual(parseParticipantConfirmation({ confirmed: true }), { confirmed: true })
  assert.deepEqual(parseParticipantConfirmation({ confirmed: false }), { confirmed: false })
  assert.equal(
    detailsFor(() => parseParticipantConfirmation({ confirmed: 'yes' })).some(
      (d) => d.field === 'confirmed',
    ),
    true,
  )

  const makeService = ({
    trip = buildGroupTrip(),
    participant,
    notificationThrows = false,
  }) => {
    const updates = []
    const notifications = []
    let currentConfirmedAt = participant?.confirmedAt ?? null

    const service = createTripParticipationService({
      Trip: {
        async findOne() {
          return trip
        },
      },
      TripParticipant: {
        async findOne() {
          if (!participant) return null
          return { ...participant, confirmedAt: currentConfirmedAt }
        },
        async update(values) {
          updates.push(values)
          currentConfirmedAt = values.confirmedAt
          return [1]
        },
      },
      User: {},
      Notification: {},
      sequelize: createFakeSequelize(),
      notificationCreationService: {
        async createNotification(payload) {
          notifications.push(payload)
          if (notificationThrows) {
            throw new Error('Notification unavailable')
          }
          return payload
        },
      },
    })

    return { service, updates, notifications }
  }

  // Organiser confirms an approved participant (even if notification fails)
  const approvedSetup = makeService({
    participant: {
      id: PARTICIPANT_ID,
      tripId: TRIP_ID,
      userId: APPROVED_USER_ID,
      status: 'approved',
      joinedAt: new Date('2026-12-02T10:00:00.000Z'),
      confirmedAt: null,
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
      updatedAt: new Date('2026-12-02T10:00:00.000Z'),
      participant: {
        id: APPROVED_USER_ID,
        fullName: 'Amina Bello',
        profileImage: null,
        bio: null,
        username: 'amina',
        city: null,
        state: null,
        websiteUrl: null,
        instagramUrl: null,
        tiktokUrl: null,
        youtubeUrl: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    },
    notificationThrows: true,
  })

  const confirmed = await approvedSetup.service.confirmParticipant(
    OWNER_ID,
    TRIP_ID,
    PARTICIPANT_ID,
    { confirmed: true },
  )
  assert.equal(confirmed.isConfirmed, true)
  assert.ok(confirmed.confirmedAt instanceof Date)
  assert.equal(approvedSetup.notifications.length, 1)

  // Organiser unconfirms
  const unconfirmed = await approvedSetup.service.confirmParticipant(
    OWNER_ID,
    TRIP_ID,
    PARTICIPANT_ID,
    { confirmed: false },
  )
  assert.equal(unconfirmed.isConfirmed, false)
  assert.equal(unconfirmed.confirmedAt, null)

  // Non-creator rejected with 403
  await assert.rejects(
    approvedSetup.service.confirmParticipant(
      OTHER_USER_ID,
      TRIP_ID,
      PARTICIPANT_ID,
      { confirmed: true },
    ),
    (error) => {
      assert.ok(error instanceof TripForbiddenError)
      assert.equal(error.status, 403)
      assert.equal(error.code, 'TRIP_FORBIDDEN')
      return true
    },
  )

  // Pending participant rejected with 400
  const pendingSetup = makeService({
    participant: {
      id: PARTICIPANT_ID,
      tripId: TRIP_ID,
      userId: PENDING_USER_ID,
      status: 'pending',
      joinedAt: null,
      confirmedAt: null,
    },
  })

  await assert.rejects(
    pendingSetup.service.confirmParticipant(
      OWNER_ID,
      TRIP_ID,
      PARTICIPANT_ID,
      { confirmed: true },
    ),
    (error) => {
      assert.ok(error instanceof TripParticipantNotApprovedError)
      assert.equal(error.status, 400)
      assert.equal(error.code, 'TRIP_PARTICIPANT_NOT_APPROVED')
      return true
    },
  )

  // Missing trip rejected with 404
  const missingSetup = makeService({ trip: null, participant: null })
  await assert.rejects(
    missingSetup.service.confirmParticipant(
      OWNER_ID,
      TRIP_ID,
      PARTICIPANT_ID,
      { confirmed: true },
    ),
    TripNotFoundError,
  )
})

test('trips and groupTrips routers mount PATCH /:tripId/participants/:participantId/confirm', async () => {
  const confirmCalls = []
  const fakeParticipationService = {
    async confirmParticipant(ownerId, tripId, participantId, input) {
      confirmCalls.push({ ownerId, tripId, participantId, input })
      return {
        id: participantId,
        status: 'approved',
        confirmedAt: input.confirmed ? new Date().toISOString() : null,
        isConfirmed: input.confirmed,
        user: null,
      }
    },
  }

  // Controller unit check
  const controller = createTripParticipationController({
    tripParticipationService: fakeParticipationService,
  })
  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    req.auth = { userId: OWNER_ID }
    next()
  })
  app.patch('/trips/:tripId/participants/:participantId/confirm', controller.confirmParticipant)
  app.use(errorHandler)

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })

  try {
    const port = server.address().port
    const response = await fetch(
      `http://127.0.0.1:${port}/trips/${TRIP_ID}/participants/${PARTICIPANT_ID}/confirm`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmed: true }),
      },
    )
    assert.equal(response.status, 200)
    const body = await response.json()
    assert.equal(body.data.participation.isConfirmed, true)
    assert.equal(confirmCalls.length, 1)
    assert.deepEqual(confirmCalls[0], {
      ownerId: OWNER_ID,
      tripId: TRIP_ID,
      participantId: PARTICIPANT_ID,
      input: { confirmed: true },
    })

    // Confirm both Express routers register the confirm route
    const tripsRouter = createTripsRouter({
      tripService: {},
      tripParticipationService: fakeParticipationService,
      sessions: {},
      User: {},
    })
    const groupTripsRouter = createGroupTripsRouter({
      tripService: {},
      tripParticipationService: fakeParticipationService,
      sessions: {},
      User: {},
    })

    const hasConfirmRoute = (router) =>
      router.stack.some(
        (layer) =>
          layer.route &&
          layer.route.path === '/:tripId/participants/:participantId/confirm' &&
          layer.route.methods.patch,
      )

    assert.equal(hasConfirmRoute(tripsRouter), true)
    assert.equal(hasConfirmRoute(groupTripsRouter), true)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
