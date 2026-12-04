'use strict'

process.env.NODE_ENV = 'test'
process.env.SESSION_SECRET =
  'test-only-session-secret-0123456789abcdef'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  BIO_MAX_LENGTH,
  PROFILE_IMAGE_MAX_LENGTH,
  parseProfileUpdate,
  parseUserId,
} = require('../src/validators/profile')
const { ValidationError } = require('../src/utils/authErrors')
const { ProfileNotFoundError } = require('../src/utils/profileErrors')
const {
  createProfileService,
} = require('../src/services/profileService')
const {
  PUBLIC_PROFILE_FIELDS,
  PUBLIC_PROFILE_QUERY_ATTRIBUTES,
  PUBLIC_PROFILE_RESPONSE_FIELDS,
  toPublicProfile,
  toPublicUser,
} = require('../src/utils/safeUser')

const detailsFor = (callback) => {
  try {
    callback()
  } catch (error) {
    assert.ok(error instanceof ValidationError)
    assert.equal(error.code, 'VALIDATION_ERROR')
    return error.details
  }

  assert.fail('expected a ValidationError')
}

const buildUser = (overrides = {}) => ({
  id: '00000000-0000-0000-0000-000000000001',
  fullName: 'Ada Lovelace',
  email: 'ada@example.com',
  profileImage: 'https://example.com/ada.png',
  bio: 'Mathematician',
  username: 'ada_travels',
  city: 'Lagos',
  state: 'Lagos',
  websiteUrl: 'https://ada.example.com',
  instagramUrl: null,
  tiktokUrl: null,
  youtubeUrl: null,
  role: 'user',
  status: 'active',
  authVersion: 3,
  emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
  termsAcceptedAt: new Date('2026-12-04T00:00:00.000Z'),
  termsVersion: '2026-12-04',
  passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  ...overrides,
})

test('profile updates accept only the permitted fields and trim strings', () => {
  assert.deepEqual(
    parseProfileUpdate({
      fullName: '  Grace Hopper  ',
      bio: '  Computer scientist  ',
      profileImage: '  https://example.com/grace.png  ',
    }),
    {
      fullName: 'Grace Hopper',
      bio: 'Computer scientist',
      profileImage: 'https://example.com/grace.png',
    },
  )
})

test('profile updates treat empty optional strings as null to clear them', () => {
  assert.deepEqual(parseProfileUpdate({ bio: '   ' }), { bio: null })
  assert.deepEqual(parseProfileUpdate({ profileImage: '' }), {
    profileImage: null,
  })
  assert.deepEqual(parseProfileUpdate({ bio: null }), { bio: null })
  assert.deepEqual(parseProfileUpdate({ profileImage: null }), {
    profileImage: null,
  })
})

test('protected and unknown fields are stripped from profile updates', () => {
  const parsed = parseProfileUpdate({
    fullName: 'Grace Hopper',
    role: 'admin',
    status: 'suspended',
    email: 'attacker@example.com',
    emailVerified: true,
    emailVerifiedAt: null,
    authVersion: 99,
    passwordHash: 'not-a-hash',
    id: '00000000-0000-0000-0000-000000000002',
  })

  assert.deepEqual(parsed, { fullName: 'Grace Hopper' })
  assert.equal(Object.hasOwn(parsed, 'role'), false)
  assert.equal(Object.hasOwn(parsed, 'status'), false)
  assert.equal(Object.hasOwn(parsed, 'email'), false)
  assert.equal(Object.hasOwn(parsed, 'authVersion'), false)
  assert.equal(Object.hasOwn(parsed, 'passwordHash'), false)
})

test('an update with no permitted fields is rejected', () => {
  for (const input of [
    {},
    undefined,
    { role: 'admin' },
    { email: 'attacker@example.com' },
    { id: '00000000-0000-0000-0000-000000000002' },
  ]) {
    const details = detailsFor(() => parseProfileUpdate(input))

    assert.deepEqual(details, [
      {
        field: 'request',
        message: 'Provide at least one profile field to update.',
      },
    ])
  }
})

test('invalid profile values are rejected with field-level details', () => {
  const cases = [
    [{ fullName: 'A' }, 'fullName'],
    [{ fullName: 'x'.repeat(101) }, 'fullName'],
    [{ fullName: 42 }, 'fullName'],
    [{ bio: 'x'.repeat(BIO_MAX_LENGTH + 1) }, 'bio'],
    [{ bio: 42 }, 'bio'],
    [{ profileImage: 'not-a-url' }, 'profileImage'],
    [{ profileImage: 'ftp://example.com/a.png' }, 'profileImage'],
    [
      { profileImage: `https://example.com/${'x'.repeat(PROFILE_IMAGE_MAX_LENGTH)}` },
      'profileImage',
    ],
  ]

  for (const [input, field] of cases) {
    const details = detailsFor(() => parseProfileUpdate(input))

    assert.equal(
      details.some((detail) => detail.field === field),
      true,
      `expected a ${field} validation error for ${JSON.stringify(input)}`,
    )
  }
})

test('user identifiers must be UUIDs and are normalised to lowercase', () => {
  assert.deepEqual(
    parseUserId({
      userId: 'AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE',
    }),
    { userId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' },
  )

  for (const input of [{}, { userId: 'me' }, { userId: '123' }]) {
    const details = detailsFor(() => parseUserId(input))

    assert.equal(details[0].field, 'userId')
  }
})

test('public profile serialization exposes only the public allowlist', () => {
  const profile = toPublicProfile(buildUser())

  assert.deepEqual(
    Object.keys(profile).sort(),
    [...PUBLIC_PROFILE_RESPONSE_FIELDS].sort(),
  )
  assert.deepEqual(profile, {
    id: '00000000-0000-0000-0000-000000000001',
    fullName: 'Ada Lovelace',
    profileImage: 'https://example.com/ada.png',
    bio: 'Mathematician',
    username: 'ada_travels',
    city: 'Lagos',
    state: 'Lagos',
    websiteUrl: 'https://ada.example.com',
    instagramUrl: null,
    tiktokUrl: null,
    youtubeUrl: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    isIdentityVerified: false,
    isVerifiedTourGuide: false,
    allowPrivateMessages: true,
    isOnline: false,
  })

  const serialized = JSON.stringify(profile)
  for (const sensitive of [
    'ada@example.com',
    'passwordHash',
    'authVersion',
    'emailVerified',
    'emailVerifiedAt',
    'termsAcceptedAt',
    'termsVersion',
    'lastActiveAt',
    'role',
    'status',
    'updatedAt',
  ]) {
    assert.equal(serialized.includes(sensitive), false)
  }

  assert.equal(toPublicProfile(null), null)
})

test('authenticated user serialization keeps email and verification state', () => {
  const user = toPublicUser(buildUser())

  assert.equal(user.email, 'ada@example.com')
  assert.equal(user.emailVerified, true)
  assert.equal(Object.hasOwn(user, 'passwordHash'), false)
  assert.equal(Object.hasOwn(user, 'authVersion'), false)
  assert.equal(Object.hasOwn(user, 'emailVerifiedAt'), false)
})

test('public profile lookup filters inactive accounts and uses the allowlist', async () => {
  const calls = []
  const user = buildUser()
  const User = {
    async findOne(options) {
      calls.push(options)
      return user
    },
  }
  const service = createProfileService({ User })

  const profile = await service.getPublicProfile(user.id)

  assert.deepEqual(profile, toPublicProfile(user))
  assert.equal(calls.length, 1)
  assert.deepEqual(calls[0].where, {
    id: user.id,
    status: 'active',
  })
  assert.deepEqual(calls[0].attributes, [...PUBLIC_PROFILE_QUERY_ATTRIBUTES])
})

test('missing and suspended public profiles return the same not-found error', async () => {
  const service = createProfileService({
    User: {
      async findOne() {
        return null
      },
    },
  })

  await assert.rejects(
    service.getPublicProfile('00000000-0000-0000-0000-000000000001'),
    (error) => {
      assert.ok(error instanceof ProfileNotFoundError)
      assert.equal(error.code, 'PROFILE_NOT_FOUND')
      assert.equal(error.status, 404)
      assert.equal(error.expose, true)
      assert.equal(error.message, 'Profile not found.')
      return true
    },
  )
})

test('profile updates pass only the validated input to the user record', async () => {
  const updates = []
  const user = {
    id: '00000000-0000-0000-0000-000000000001',
    async update(values) {
      updates.push(values)
      return this
    },
  }
  const service = createProfileService({ User: {} })

  const result = await service.updateOwnProfile(user, {
    fullName: 'Grace Hopper',
    bio: null,
  })

  assert.equal(result, user)
  assert.deepEqual(updates, [{ fullName: 'Grace Hopper', bio: null }])
})

test('discoverTravellers fetches up to 20 active travellers, sorts online first, and excludes viewer and official @tafera account', async () => {
  const calls = []
  const viewerId = '00000000-0000-0000-0000-000000000001'
  const recent = new Date(Date.now() - 60 * 1000)
  const stale = new Date(Date.now() - 10 * 60 * 1000)
  const User = {
    async findAll(options) {
      calls.push(options)
      return [
        buildUser({ id: viewerId, fullName: 'Current Viewer', username: 'viewer', lastActiveAt: recent }),
        buildUser({
          id: '00000000-0000-0000-0000-000000000099',
          fullName: 'Tafera Team',
          username: 'tafera',
          email: 'welcome@tafera.app',
          lastActiveAt: recent,
        }),
        buildUser({ id: '00000000-0000-0000-0000-000000000002', fullName: 'Chidi Okafor', username: 'chidi', lastActiveAt: stale }),
        buildUser({ id: '00000000-0000-0000-0000-000000000003', fullName: 'Amina Bello', username: 'amina', lastActiveAt: recent, preferences: { showOnlineStatus: false } }),
        buildUser({ id: '00000000-0000-0000-0000-000000000004', fullName: 'Tunde Bakare', username: 'tunde', lastActiveAt: recent }),
        buildUser({ id: '00000000-0000-0000-0000-000000000005', fullName: 'Zainab Musa', username: 'zainab', lastActiveAt: recent }),
      ]
    },
  }

  const service = createProfileService({ User })
  const discovered = await service.discoverTravellers({ viewerUserId: viewerId })

  assert.equal(calls.length, 1)
  assert.equal(calls[0].limit, 20)
  // Online travellers (Tunde & Zainab) sort ahead of offline/hidden travellers (Chidi & Amina)
  assert.deepEqual(
    discovered.map((u) => [u.fullName, u.isOnline]),
    [
      ['Tunde Bakare', true],
      ['Zainab Musa', true],
      ['Chidi Okafor', false],
      ['Amina Bello', false],
    ],
  )
  // Raw lastActiveAt is never leaked
  for (const item of discovered) {
    assert.equal(Object.hasOwn(item, 'lastActiveAt'), false)
  }
})

test('discoverTravellers excludes already-followed users along with viewer and @tafera while keeping online-first order', async () => {
  const { Op } = require('sequelize')
  const userCalls = []
  const followCalls = []
  const viewerId = '00000000-0000-0000-0000-000000000001'
  const followedOnlineId = '00000000-0000-0000-0000-000000000004'
  const followedOfflineId = '00000000-0000-0000-0000-000000000002'
  const recent = new Date(Date.now() - 60 * 1000)
  const stale = new Date(Date.now() - 10 * 60 * 1000)

  const Follow = {
    async findAll(options) {
      followCalls.push(options)
      return [
        { followingId: followedOnlineId },
        { followingId: followedOfflineId },
      ]
    },
  }
  const User = {
    async findAll(options) {
      userCalls.push(options)
      return [
        buildUser({ id: viewerId, fullName: 'Current Viewer', username: 'viewer', lastActiveAt: recent }),
        buildUser({ id: '00000000-0000-0000-0000-000000000099', fullName: 'Tafera Team', username: 'tafera', email: 'welcome@tafera.app', lastActiveAt: recent }),
        buildUser({ id: followedOfflineId, fullName: 'Already Followed Offline', username: 'followed_off', lastActiveAt: stale }),
        buildUser({ id: followedOnlineId, fullName: 'Already Followed Online', username: 'followed_on', lastActiveAt: recent }),
        buildUser({ id: '00000000-0000-0000-0000-000000000006', fullName: 'Offline Unfollowed', username: 'unfollowed_off', lastActiveAt: stale }),
        buildUser({ id: '00000000-0000-0000-0000-000000000007', fullName: 'Online Unfollowed', username: 'unfollowed_on', lastActiveAt: recent }),
      ]
    },
  }

  const service = createProfileService({ User, Follow })
  const discovered = await service.discoverTravellers({ viewerUserId: viewerId, limit: 20 })

  assert.equal(followCalls.length, 1)
  assert.deepEqual(followCalls[0].where, { followerId: viewerId })
  assert.deepEqual(
    userCalls[0].where.id[Op.notIn].sort(),
    [viewerId, followedOfflineId, followedOnlineId].sort(),
  )
  assert.deepEqual(
    discovered.map((u) => [u.fullName, u.isOnline]),
    [
      ['Online Unfollowed', true],
      ['Offline Unfollowed', false],
    ],
  )
})

test('presence calculation respects 5-minute window, showOnlineStatus preference, and POST /api/users/me/presence', async () => {
  const http = require('node:http')
  const express = require('express')
  const { createUsersRouter } = require('../src/routes/users')
  const { getCsrfToken } = require('../src/utils/csrf')
  const errorHandler = require('../src/middlewares/errorHandler')
  const { clearPresenceCache } = require('../src/utils/presenceTracker')

  clearPresenceCache()

  const recent = new Date(Date.now() - 2 * 60 * 1000)
  const expired = new Date(Date.now() - 6 * 60 * 1000)

  assert.equal(toPublicProfile(buildUser({ lastActiveAt: recent })).isOnline, true)
  assert.equal(toPublicProfile(buildUser({ lastActiveAt: expired })).isOnline, false)
  assert.equal(
    toPublicProfile(buildUser({ lastActiveAt: recent, preferences: { showOnlineStatus: false } })).isOnline,
    false,
  )
  assert.equal(
    toPublicProfile(buildUser({ username: 'tafera', email: 'welcome@tafera.app', lastActiveAt: recent })).isOnline,
    false,
  )

  const userRecord = buildUser({
    id: '00000000-0000-0000-0000-000000000010',
    lastActiveAt: null,
    preferences: { showOnlineStatus: true },
  })

  const User = {
    async findByPk(id) {
      return id === userRecord.id ? userRecord : null
    },
    async update(values, { where }) {
      if (where.id === userRecord.id) {
        Object.assign(userRecord, values)
        return [1]
      }
      return [0]
    },
  }

  const csrfSecret = 'a'.repeat(64)
  const csrfToken = getCsrfToken({ csrfSecret })
  const router = createUsersRouter({
    User,
    profileService: createProfileService({ User }),
    sessions: { async destroySession() { return { destroyed: true } } },
    nodeEnv: 'test',
  })

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    const now = Date.now()
    req.session = {
      userId: userRecord.id,
      roleAtLogin: 'user',
      authVersion: userRecord.authVersion,
      createdAt: now,
      lastSeenAt: now,
      absoluteExpiresAt: now + 60_000,
      csrfSecret,
    }
    next()
  })
  app.use('/api/users', router)
  app.use(errorHandler)

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })

  const postPresence = () =>
    new Promise((resolve, reject) => {
      const { port } = server.address()
      const req = http.request(
        {
          hostname: '127.0.0.1',
          port,
          path: '/api/users/me/presence',
          method: 'POST',
          headers: { 'X-CSRF-Token': csrfToken },
        },
        (res) => {
          let raw = ''
          res.on('data', (chunk) => { raw += chunk })
          res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(raw) }))
        },
      )
      req.on('error', reject)
      req.end()
    })

  try {
    const first = await postPresence()
    assert.equal(first.status, 200)
    assert.equal(first.json.data.isOnline, true)
    assert.ok(userRecord.lastActiveAt instanceof Date)

    // When showOnlineStatus is false, presence ping returns isOnline: false
    userRecord.preferences = { showOnlineStatus: false }
    const second = await postPresence()
    assert.equal(second.status, 200)
    assert.equal(second.json.data.isOnline, false)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
