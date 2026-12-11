'use strict'

process.env.NODE_ENV = 'test'
process.env.SESSION_SECRET =
  'test-only-session-secret-0123456789abcdef'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')

const {
  parseCreateDestination,
  parseUpdateDestination,
} = require('../src/validators/destination')
const {
  parseListWishlistQuery,
  parseRemoveWishlistParams,
  parseSaveWishlist,
} = require('../src/validators/wishlist')
const { ValidationError } = require('../src/utils/authErrors')
const { DestinationNotFoundError } = require('../src/utils/destinationErrors')
const { TripNotFoundError } = require('../src/utils/tripErrors')
const { createDestinationService } = require('../src/services/destinationService')
const { createWishlistService } = require('../src/services/wishlistService')
const { createWishlistController } = require('../src/controllers/wishlistController')
const { createDestinationController } = require('../src/controllers/destinationController')
const errorHandler = require('../src/middlewares/errorHandler')

const USER_ID = '90000000-0000-4000-8000-000000000001'
const DEST_ID = '10000000-0000-4000-8000-000000000001'
const TRIP_ID = '20000000-0000-4000-8000-000000000001'
const MISSING_ID = '30000000-0000-4000-8000-000000000099'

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

test('destination create & update validators accept and reject Know Before You Go fields', () => {
  const created = parseCreateDestination({
    name: 'Obudu Mountain Resort',
    country: 'Nigeria',
    state: 'Cross River',
    location: 'Obudu, Cross River',
    description: 'Highland plateau retreat with cable car rides and lush forests.',
    budgetTier: 'mid_range',
    bestSeason: '  Nov – Mar (Dry season)  ',
    roadAccess: '4x4_recommended',
    localGuideRecommended: 'true',
  })

  assert.equal(created.budgetTier, 'mid_range')
  assert.equal(created.bestSeason, 'Nov – Mar (Dry season)')
  assert.equal(created.roadAccess, '4x4_recommended')
  assert.equal(created.localGuideRecommended, true)

  const updated = parseUpdateDestination({
    budgetTier: 'luxury',
    roadAccess: 'boat_or_flight',
    localGuideRecommended: false,
    bestSeason: '',
  })
  assert.equal(updated.budgetTier, 'luxury')
  assert.equal(updated.roadAccess, 'boat_or_flight')
  assert.equal(updated.localGuideRecommended, false)
  assert.equal(updated.bestSeason, null)

  // Invalid budgetTier
  assert.equal(
    detailsFor(() =>
      parseUpdateDestination({ budgetTier: 'ultra_cheap' }),
    ).some((d) => d.field === 'budgetTier'),
    true,
  )

  // Invalid roadAccess
  assert.equal(
    detailsFor(() =>
      parseUpdateDestination({ roadAccess: 'helicopter_only' }),
    ).some((d) => d.field === 'roadAccess'),
    true,
  )

  // Oversized bestSeason
  assert.equal(
    detailsFor(() =>
      parseUpdateDestination({ bestSeason: 'x'.repeat(121) }),
    ).some((d) => d.field === 'bestSeason'),
    true,
  )
})

test('listMatchingVerifiedGuides returns ONLY verified guides matching destination area and excludes pending/rejected guides', async () => {
  const destination = {
    id: DEST_ID,
    name: 'Obudu Mountain Resort',
    slug: 'obudu-mountain-resort',
    country: 'Nigeria',
    state: 'Cross River',
    location: 'Calabar, Cross River State',
  }

  const allGuides = [
    {
      id: 'g-exact',
      userId: 'u-1',
      city: 'Calabar',
      state: 'Cross River',
      bio: 'Mountain hiking & cable car specialist',
      specialties: ['Obudu', 'Eco-tourism'],
      languages: ['English'],
      dailyRate: 35000,
      yearsExperience: 6,
      verificationStatus: 'verified',
      verifiedAt: new Date('2026-11-01T00:00:00.000Z'),
      user: { id: 'u-1', fullName: 'Tunde Exact', username: 'tunde', profileImage: null, bio: null },
    },
    {
      id: 'g-state',
      userId: 'u-2',
      city: 'Ikom',
      state: 'Cross River State',
      bio: 'Cross River rainforest guide',
      specialties: ['Nature'],
      languages: ['English'],
      dailyRate: 25000,
      yearsExperience: 4,
      verificationStatus: 'verified',
      verifiedAt: new Date('2026-11-10T00:00:00.000Z'),
      user: { id: 'u-2', fullName: 'Ngozi State', username: 'ngozi', profileImage: null, bio: null },
    },
    {
      id: 'g-pending',
      userId: 'u-3',
      city: 'Calabar',
      state: 'Cross River',
      bio: 'Pending applicant',
      specialties: ['Obudu'],
      languages: ['English'],
      verificationStatus: 'pending',
      user: { id: 'u-3', fullName: 'Pending Person', username: 'pending', profileImage: null, bio: null },
    },
    {
      id: 'g-rejected',
      userId: 'u-4',
      city: 'Calabar',
      state: 'Cross River',
      bio: 'Rejected applicant',
      specialties: ['Obudu'],
      languages: ['English'],
      verificationStatus: 'rejected',
      user: { id: 'u-4', fullName: 'Rejected Person', username: 'rejected', profileImage: null, bio: null },
    },
    {
      id: 'g-unrelated',
      userId: 'u-5',
      city: 'Kano',
      state: 'Kano',
      bio: 'Northern heritage guide',
      specialties: ['History'],
      languages: ['Hausa', 'English'],
      verificationStatus: 'verified',
      verifiedAt: new Date('2026-12-01T00:00:00.000Z'),
      user: { id: 'u-5', fullName: 'Musa Unrelated', username: 'musa', profileImage: null, bio: null },
    },
  ]

  let capturedWhere = null
  const service = createDestinationService({
    Destination: {
      async findOne() {
        return destination
      },
    },
    DestinationImage: {},
    TourGuideProfile: {
      async findAll(options) {
        capturedWhere = options.where
        // Return all rows intentionally to verify serializer defense-in-depth too!
        return allGuides
      },
    },
    User: {},
  })

  const guides = await service.listMatchingVerifiedGuides('obudu-mountain-resort', { limit: 4 })

  assert.deepEqual(capturedWhere, { verificationStatus: 'verified' })
  assert.equal(guides.length, 2)
  assert.equal(guides[0].id, 'g-exact')
  assert.equal(guides[1].id, 'g-state')
  assert.equal(guides.every((g) => g.verificationStatus === 'verified'), true)
  assert.equal(guides.some((g) => g.id === 'g-pending' || g.id === 'g-rejected' || g.id === 'g-unrelated'), false)

  // Verify HTTP endpoint response shape via controller
  const controller = createDestinationController({ destinationService: service })
  const app = express()
  app.get('/destinations/:idOrSlug/guides', controller.listGuides)
  app.use(errorHandler)

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  try {
    const res = await fetch(`http://127.0.0.1:${server.address().port}/destinations/obudu-mountain-resort/guides`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.data.guides.length, 2)
    assert.equal(body.data.guides[0].user.fullName, 'Tunde Exact')
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('wishlist service supports save, duplicate idempotency, hydration, remove, and 404 on missing targets', async () => {
  assert.deepEqual(
    parseSaveWishlist({ itemType: 'destination', itemId: DEST_ID.toUpperCase() }),
    { itemType: 'destination', itemId: DEST_ID },
  )
  assert.deepEqual(parseListWishlistQuery({ type: 'trip' }), { type: 'trip' })
  assert.deepEqual(
    parseRemoveWishlistParams({ itemType: 'trip', itemId: TRIP_ID }),
    { itemType: 'trip', itemId: TRIP_ID },
  )
  assert.equal(
    detailsFor(() => parseSaveWishlist({ itemType: 'post', itemId: DEST_ID })).some(
      (d) => d.field === 'itemType',
    ),
    true,
  )

  const rows = []
  const publishedDestination = {
    id: DEST_ID,
    name: 'Erin Ijesha Waterfalls',
    slug: 'erin-ijesha-waterfalls',
    country: 'Nigeria',
    state: 'Osun',
    location: 'Erin Ijesha, Osun',
    description: 'Seven-level cascading waterfall.',
    featured: false,
    budgetTier: 'budget',
    bestSeason: 'Year-round',
    roadAccess: 'moderate_drive',
    localGuideRecommended: true,
    createdAt: new Date('2026-11-01T00:00:00.000Z'),
  }
  const publishedTrip = {
    id: TRIP_ID,
    userId: '90000000-0000-4000-8000-000000000009',
    title: 'Osun Waterfalls Weekend',
    description: 'Group hike',
    tripType: 'group',
    startDate: '2027-07-10',
    endDate: '2027-07-12',
    maxParticipants: 10,
    status: 'published',
    estimatedBudget: 65000,
    budgetCurrency: 'NGN',
    inclusions: ['transport', 'local_guide'],
    whatsappGroupLink: 'https://chat.whatsapp.com/SecretLink',
    meetingPoint: 'Secret Meeting Point',
    createdAt: new Date('2026-11-05T00:00:00.000Z'),
    updatedAt: new Date('2026-11-05T00:00:00.000Z'),
  }

  const service = createWishlistService({
    UserWishlist: {
      async findOrCreate({ where }) {
        const existing = rows.find(
          (r) =>
            r.userId === where.userId &&
            r.itemType === where.itemType &&
            r.itemId === where.itemId,
        )
        if (existing) return [existing, false]
        const created = {
          id: `wl-${rows.length + 1}`,
          ...where,
          createdAt: new Date(),
        }
        rows.push(created)
        return [created, true]
      },
      async findAll({ where }) {
        return rows.filter(
          (r) =>
            r.userId === where.userId &&
            (!where.itemType || r.itemType === where.itemType),
        )
      },
      async destroy({ where }) {
        const before = rows.length
        for (let i = rows.length - 1; i >= 0; i -= 1) {
          const r = rows[i]
          if (
            r.userId === where.userId &&
            r.itemType === where.itemType &&
            r.itemId === where.itemId
          ) {
            rows.splice(i, 1)
          }
        }
        return before - rows.length
      },
    },
    Destination: {
      associations: {},
      async findOne({ where }) {
        return where.id === DEST_ID ? publishedDestination : null
      },
      async findAll() {
        return [publishedDestination]
      },
    },
    DestinationImage: {},
    Trip: {
      associations: {},
      async findOne({ where }) {
        return where.id === TRIP_ID ? publishedTrip : null
      },
      async findAll() {
        return [publishedTrip]
      },
    },
    TripParticipant: {
      async count() {
        return 3
      },
    },
    User: {},
  })

  // Missing destination -> 404
  await assert.rejects(
    service.saveItem(USER_ID, { itemType: 'destination', itemId: MISSING_ID }),
    DestinationNotFoundError,
  )

  // Missing trip -> 404
  await assert.rejects(
    service.saveItem(USER_ID, { itemType: 'trip', itemId: MISSING_ID }),
    TripNotFoundError,
  )

  // Save destination (created: true)
  const firstSave = await service.saveItem(USER_ID, {
    itemType: 'destination',
    itemId: DEST_ID,
  })
  assert.equal(firstSave.created, true)

  // Duplicate save is idempotent (created: false)
  const duplicateSave = await service.saveItem(USER_ID, {
    itemType: 'destination',
    itemId: DEST_ID,
  })
  assert.equal(duplicateSave.created, false)
  assert.equal(rows.length, 1)

  // Save trip
  const tripSave = await service.saveItem(USER_ID, {
    itemType: 'trip',
    itemId: TRIP_ID,
  })
  assert.equal(tripSave.created, true)

  // List & hydrate (ensures private trip coordination fields are NOT leaked)
  const listed = await service.listWishlists(USER_ID)
  assert.equal(listed.destinations.length, 1)
  assert.equal(listed.destinations[0].name, 'Erin Ijesha Waterfalls')
  assert.equal(listed.destinations[0].budgetTier, 'budget')
  assert.equal(listed.trips.length, 1)
  assert.equal(listed.trips[0].title, 'Osun Waterfalls Weekend')
  assert.equal(listed.trips[0].spotsRemaining, 7)
  assert.equal(Object.hasOwn(listed.trips[0], 'whatsappGroupLink'), false)
  assert.equal(Object.hasOwn(listed.trips[0], 'meetingPoint'), false)
  assert.deepEqual(listed.savedIds, {
    destination: [DEST_ID],
    trip: [TRIP_ID],
  })

  // Remove destination idempotently
  await service.removeItem(USER_ID, { itemType: 'destination', itemId: DEST_ID })
  await service.removeItem(USER_ID, { itemType: 'destination', itemId: DEST_ID })
  const afterRemove = await service.listWishlists(USER_ID)
  assert.equal(afterRemove.destinations.length, 0)
  assert.equal(afterRemove.trips.length, 1)

  // Controller HTTP check
  const controller = createWishlistController({ wishlistService: service })
  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    req.auth = { userId: USER_ID }
    next()
  })
  app.get('/wishlists', controller.list)
  app.post('/wishlists', controller.save)
  app.delete('/wishlists/:itemType/:itemId', controller.remove)
  app.use(errorHandler)

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  try {
    const base = `http://127.0.0.1:${server.address().port}`
    const postRes = await fetch(`${base}/wishlists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemType: 'destination', itemId: DEST_ID }),
    })
    assert.equal(postRes.status, 201)

    const dupRes = await fetch(`${base}/wishlists`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemType: 'destination', itemId: DEST_ID }),
    })
    assert.equal(dupRes.status, 200)

    const getRes = await fetch(`${base}/wishlists`)
    assert.equal(getRes.status, 200)
    const getBody = await getRes.json()
    assert.equal(getBody.data.destinations.length, 1)

    const delRes = await fetch(`${base}/wishlists/destination/${DEST_ID}`, {
      method: 'DELETE',
    })
    assert.equal(delRes.status, 200)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
