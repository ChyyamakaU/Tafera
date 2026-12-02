'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')
const { Sequelize, DataTypes } = require('sequelize')

const UserModel = require('../src/models/user')
const { createUsersRouter } = require('../src/routes/users')
const { createProfileService } = require('../src/services/profileService')
const { toPublicProfile, toPublicUser } = require('../src/utils/safeUser')
const { deriveCsrfToken } = require('../src/utils/csrf')
const errorHandler = require('../src/middlewares/errorHandler')

const VIEWER_ID = '11111111-1111-4111-8111-111111111111'
const GUIDE_ID = '22222222-2222-4222-8222-222222222222'
const ONLINE_ID = '33333333-3333-4333-8333-333333333333'
const OFFLINE_ID = '44444444-4444-4444-8444-444444444444'
const BLOCKED_ID = '55555555-5555-4555-8555-555555555555'
const FOLLOWED_ID = '66666666-6666-4666-8666-666666666666'
const SUSPENDED_ID = '77777777-7777-4777-8777-777777777777'
const SYSTEM_ID = '99999999-9999-4999-8999-999999999999'

const makeSession = (userId) => {
  const now = Date.now()
  return {
    userId,
    roleAtLogin: 'user',
    authVersion: 1,
    createdAt: now,
    lastSeenAt: now,
    absoluteExpiresAt: now + 60_000,
    csrfSecret: 'b'.repeat(64),
  }
}

const requestJson = (server, { method = 'GET', path, headers = {} } = {}) =>
  new Promise((resolve, reject) => {
    const addr = server.address()
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers,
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
          resolve({ status: res.statusCode, body: json })
        })
      },
    )
    req.on('error', reject)
    req.end()
  })

const startServer = (app) =>
  new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server))
  })

const closeServer = (server) =>
  new Promise((resolve) => server.close(() => resolve()))

describe('First-time member onboarding backend', () => {
  it('defaults onboardingCompleted to false on newly built User and never leaks it in toPublicProfile', () => {
    const sequelize = new Sequelize('postgres://user:pass@127.0.0.1:5432/test', {
      dialect: 'postgres',
      logging: false,
    })
    const User = UserModel(sequelize, DataTypes)
    const built = User.build({
      id: VIEWER_ID,
      fullName: 'New Member',
      email: 'new@example.com',
      passwordHash: 'hash',
    })

    assert.equal(built.onboardingCompleted, false)

    const selfPayload = toPublicUser(built)
    assert.equal(selfPayload.onboardingCompleted, false)

    const publicPayload = toPublicProfile(built)
    assert.equal(Object.hasOwn(publicPayload, 'onboardingCompleted'), false)
  })

  it('completes onboarding idempotently via POST /api/users/me/onboarding/complete and serves prioritized suggestions', async () => {
    const recent = new Date(Date.now() - 30 * 1000)
    const stale = new Date(Date.now() - 20 * 60 * 1000)

    let updateCount = 0
    const viewerRecord = {
      id: VIEWER_ID,
      fullName: 'Adaeze Nwosu',
      username: 'adaeze',
      email: 'adaeze@example.com',
      role: 'user',
      status: 'active',
      authVersion: 1,
      emailVerifiedAt: new Date(),
      onboardingCompleted: false,
      lastActiveAt: recent,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
    }

    const wrapViewer = () => ({
      ...viewerRecord,
      async update(patch) {
        if (Object.hasOwn(patch, 'onboardingCompleted')) {
          updateCount += 1
        }
        Object.assign(viewerRecord, patch)
        Object.assign(this, viewerRecord)
        return this
      },
    })

    const allCandidates = [
      viewerRecord,
      {
        id: SYSTEM_ID,
        fullName: 'Tafera Team',
        username: 'tafera',
        email: 'welcome@tafera.app',
        status: 'active',
        lastActiveAt: recent,
        createdAt: new Date(),
      },
      {
        id: SUSPENDED_ID,
        fullName: 'Suspended User',
        username: 'susp',
        email: 'susp@example.com',
        status: 'suspended',
        lastActiveAt: recent,
        createdAt: new Date(),
      },
      {
        id: BLOCKED_ID,
        fullName: 'Blocked User',
        username: 'blocked',
        email: 'blocked@example.com',
        status: 'active',
        lastActiveAt: recent,
        createdAt: new Date(),
      },
      {
        id: FOLLOWED_ID,
        fullName: 'Already Followed',
        username: 'followed',
        email: 'followed@example.com',
        status: 'active',
        lastActiveAt: recent,
        createdAt: new Date(),
      },
      {
        id: OFFLINE_ID,
        fullName: 'Offline Traveller',
        username: 'offline_t',
        email: 'offline@example.com',
        status: 'active',
        lastActiveAt: stale,
        onboardingCompleted: true,
        createdAt: new Date(),
      },
      {
        id: ONLINE_ID,
        fullName: 'Online Traveller',
        username: 'online_t',
        email: 'online@example.com',
        status: 'active',
        lastActiveAt: recent,
        onboardingCompleted: true,
        createdAt: new Date(),
      },
      {
        id: GUIDE_ID,
        fullName: 'Tunde Guide',
        username: 'tunde_guide',
        email: 'guide@example.com',
        status: 'active',
        lastActiveAt: stale,
        onboardingCompleted: true,
        tourGuideProfile: { verificationStatus: 'verified' },
        createdAt: new Date(),
      },
    ]

    const User = {
      async findByPk(id) {
        return id === VIEWER_ID ? wrapViewer() : null
      },
      async findAll() {
        return allCandidates
      },
    }

    const Follow = {
      async findAll() {
        return [{ followingId: FOLLOWED_ID }]
      },
    }

    const UserBlock = {
      async findAll() {
        return [{ blockerId: VIEWER_ID, blockedId: BLOCKED_ID }]
      },
    }

    const profileService = createProfileService({
      User,
      Follow,
      UserBlock,
      TourGuideProfile: {},
    })

    const session = makeSession(VIEWER_ID)
    const csrf = deriveCsrfToken(session.csrfSecret)

    const app = express()
    app.use(express.json())
    app.use((req, _res, next) => {
      req.session = session
      next()
    })
    app.use(
      '/api/users',
      createUsersRouter({
        profileService,
        User,
        sessions: { destroySession: async () => {} },
      }),
    )
    app.use(errorHandler)

    const server = await startServer(app)
    try {
      // 1. Suggestions exclude self, @tafera, suspended, blocked, followed, and prioritize verified guide then online
      const sugRes = await requestJson(server, {
        path: '/api/users/onboarding-suggestions?limit=10',
      })
      assert.equal(sugRes.status, 200)
      assert.deepEqual(
        sugRes.body.data.users.map((u) => u.id),
        [GUIDE_ID, ONLINE_ID, OFFLINE_ID],
      )
      for (const u of sugRes.body.data.users) {
        assert.equal(Object.hasOwn(u, 'email'), false)
        assert.equal(Object.hasOwn(u, 'onboardingCompleted'), false)
      }

      // 2. First call to complete onboarding flips flag to true
      const firstRes = await requestJson(server, {
        method: 'POST',
        path: '/api/users/me/onboarding/complete',
        headers: { 'x-csrf-token': csrf },
      })
      assert.equal(firstRes.status, 200)
      assert.equal(firstRes.body.data.user.onboardingCompleted, true)
      assert.equal(updateCount, 1)

      // 3. Second call is idempotent (still 200, no redundant DB write)
      const secondRes = await requestJson(server, {
        method: 'POST',
        path: '/api/users/me/onboarding/complete',
        headers: { 'x-csrf-token': csrf },
      })
      assert.equal(secondRes.status, 200)
      assert.equal(secondRes.body.data.user.onboardingCompleted, true)
      assert.equal(updateCount, 1)
    } finally {
      await closeServer(server)
    }
  })
})
