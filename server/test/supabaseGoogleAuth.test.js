'use strict'

process.env.NODE_ENV = 'test'
process.env.SESSION_SECRET = 'test-only-session-secret-0123456789abcdef'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')
const { Sequelize } = require('sequelize')
const { CURRENT_LEGAL_VERSION } = require('../src/constants/legal')
const {
  normalizeSupabaseUrl,
  createSupabaseAuthService,
} = require('../src/services/supabaseAuthService')
const { createAuthService } = require('../src/services/authService')
const { createAuthController } = require('../src/controllers/authController')
const { toPublicProfile } = require('../src/utils/safeUser')
const errorHandler = require('../src/middlewares/errorHandler')
const migration = require('../src/migrations/20261204000002-add-supabase-oauth-to-users')

const createMockUserStore = (initialUsers = []) => {
  const users = initialUsers.map((item) => {
    const state = { ...item }
    return {
      ...state,
      get() {
        return { ...state }
      },
      async update(changes) {
        Object.assign(state, changes)
        Object.assign(this, changes)
        return this
      },
      async destroy() {
        const index = users.indexOf(this)
        if (index >= 0) users.splice(index, 1)
      },
    }
  })

  const User = {
    async findOne({ where }) {
      return (
        users.find((u) => {
          if (where.supabaseUserId !== undefined) {
            return u.supabaseUserId === where.supabaseUserId
          }
          if (where.email !== undefined) {
            return u.email === where.email
          }
          return false
        }) || null
      )
    },
    async create(values) {
      const state = {
        id: `00000000-0000-4000-8000-${String(users.length + 1).padStart(12, '0')}`,
        createdAt: new Date('2026-12-04T07:00:00.000Z'),
        updatedAt: new Date('2026-12-04T07:00:00.000Z'),
        ...values,
      }
      const record = {
        ...state,
        get() {
          return { ...state }
        },
        async update(changes) {
          Object.assign(state, changes)
          Object.assign(this, changes)
          return this
        },
        async destroy() {
          const index = users.indexOf(record)
          if (index >= 0) users.splice(index, 1)
        },
      }
      users.push(record)
      return record
    },
  }

  return { User, users }
}

const createServer = ({
  initialUsers = [],
  supabaseUrl = 'https://example.supabase.co',
  supabaseAnonKey = 'test-supabase-anon-key',
  fetchImpl,
  fixedNow = Date.parse('2026-12-04T07:00:00.000Z'),
} = {}) => {
  const { User, users } = createMockUserStore(initialUsers)
  const sessionsCreated = []

  const supabaseAuth = createSupabaseAuthService({
    supabaseUrl,
    supabaseAnonKey,
    fetchImpl,
  })

  const authService = createAuthService({
    User,
    TourGuideProfile: null,
    supabaseAuth,
    sessions: {
      createAuthenticatedSession: async (req, user) => {
        sessionsCreated.push(user.id)
        req.session = {
          userId: user.id,
          csrfSecret: 'a'.repeat(43),
        }
      },
    },
    welcomeMessages: null,
    now: () => fixedNow,
  })

  const controller = createAuthController({
    authService,
    TourGuideProfile: null,
    welcomeMessages: null,
  })

  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    req.session = { csrfSecret: 'a'.repeat(43) }
    next()
  })
  app.post('/api/auth/supabase/google', controller.supabaseGoogle)
  app.use(errorHandler)

  return { app, users, sessionsCreated }
}

const postJson = (server, path, body) =>
  new Promise((resolve, reject) => {
    const { port } = server.address()
    const payload = JSON.stringify(body)
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
        },
      },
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
    req.write(payload)
    req.end()
  })

const withServer = async (options, run) => {
  const ctx = createServer(options)
  const server = await new Promise((resolve) => {
    const s = ctx.app.listen(0, '127.0.0.1', () => resolve(s))
  })
  try {
    await run({ ...ctx, server })
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

const verifiedGoogleFetch = (overrides = {}) => {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          id: 'supa-user-123',
          email: 'ada@example.com',
          email_confirmed_at: '2026-12-04T06:00:00Z',
          user_metadata: {
            full_name: 'Ada Traveller',
            avatar_url: 'https://lh3.googleusercontent.com/ada.jpg',
            email_verified: true,
          },
          ...overrides,
        }
      },
    }
  }
  return { fetchImpl, calls }
}

test('POST /api/auth/supabase/google verifies token against Supabase and signs in an existing user while linking supabaseUserId', async () => {
  const { fetchImpl, calls } = verifiedGoogleFetch()

  await withServer(
    {
      initialUsers: [
        {
          id: 'user-existing-1',
          fullName: 'Ada Existing',
          email: 'ada@example.com',
          passwordHash: '$argon2id$v=19$m=19456,t=2,p=1$salt$hash',
          supabaseUserId: null,
          profileImage: null,
          role: 'user',
          status: 'active',
          authVersion: 1,
          emailVerifiedAt: null,
          onboardingCompleted: true,
        },
      ],
      fetchImpl,
    },
    async ({ server, users, sessionsCreated }) => {
      const response = await postJson(server, '/api/auth/supabase/google', {
        accessToken: 'valid-supabase-jwt',
      })

      assert.equal(response.status, 200)
      assert.equal(calls.length, 1)
      assert.equal(calls[0].url, 'https://example.supabase.co/auth/v1/user')
      assert.equal(calls[0].init.headers.apikey, 'test-supabase-anon-key')
      assert.equal(
        calls[0].init.headers.Authorization,
        'Bearer valid-supabase-jwt',
      )

      assert.equal(response.body.data.isNewUser, false)
      assert.equal(response.body.data.user.id, 'user-existing-1')
      assert.equal(response.body.data.user.email, 'ada@example.com')
      assert.equal(response.body.data.user.emailVerified, true)
      assert.equal(typeof response.body.data.csrfToken, 'string')
      assert.equal(Object.hasOwn(response.body.data.user, 'supabaseUserId'), false)
      assert.equal(Object.hasOwn(response.body.data.user, 'passwordHash'), false)

      assert.deepEqual(sessionsCreated, ['user-existing-1'])
      assert.equal(users[0].supabaseUserId, 'supa-user-123')
      assert.equal(
        users[0].profileImage,
        'https://lh3.googleusercontent.com/ada.jpg',
      )
      assert.ok(users[0].emailVerifiedAt instanceof Date)
      // Existing local password hash is preserved untouched
      assert.equal(
        users[0].passwordHash,
        '$argon2id$v=19$m=19456,t=2,p=1$salt$hash',
      )
    },
  )
})

test('POST /api/auth/supabase/google returns needsConsent: true without creating a brand-new user when consent flags are missing or incomplete', async () => {
  const { fetchImpl } = verifiedGoogleFetch()

  await withServer({ fetchImpl }, async ({ server, users, sessionsCreated }) => {
    for (const payload of [
      { accessToken: 'valid-supabase-jwt' },
      { accessToken: 'valid-supabase-jwt', acceptedTerms: false, acceptedPrivacy: false },
      { accessToken: 'valid-supabase-jwt', acceptedTerms: true, acceptedPrivacy: false },
    ]) {
      const response = await postJson(server, '/api/auth/supabase/google', payload)

      assert.equal(response.status, 200)
      assert.deepEqual(response.body.data, {
        needsConsent: true,
        profile: {
          email: 'ada@example.com',
          name: 'Ada Traveller',
          avatarUrl: 'https://lh3.googleusercontent.com/ada.jpg',
        },
      })
    }

    assert.equal(users.length, 0)
    assert.equal(sessionsCreated.length, 0)
  })
})

test('POST /api/auth/supabase/google creates a brand-new Google-only user with consent recorded and starts a session', async () => {
  const fixedNow = Date.parse('2026-12-04T07:15:00.000Z')
  const { fetchImpl } = verifiedGoogleFetch()

  await withServer(
    { fetchImpl, fixedNow },
    async ({ server, users, sessionsCreated }) => {
      const response = await postJson(server, '/api/auth/supabase/google', {
        accessToken: 'valid-supabase-jwt',
        acceptedTerms: true,
        acceptedPrivacy: true,
      })

      assert.equal(response.status, 200)
      assert.equal(response.body.data.isNewUser, true)
      assert.equal(response.body.data.user.email, 'ada@example.com')
      assert.equal(response.body.data.user.fullName, 'Ada Traveller')
      assert.equal(response.body.data.user.emailVerified, true)
      assert.equal(response.body.data.user.onboardingCompleted, false)
      assert.equal(typeof response.body.data.csrfToken, 'string')
      assert.equal(Object.hasOwn(response.body.data.user, 'supabaseUserId'), false)
      assert.equal(Object.hasOwn(response.body.data.user, 'termsAcceptedAt'), false)
      assert.equal(Object.hasOwn(response.body.data.user, 'termsVersion'), false)

      assert.equal(users.length, 1)
      const created = users[0]
      assert.equal(created.passwordHash, null)
      assert.equal(created.supabaseUserId, 'supa-user-123')
      assert.equal(created.termsVersion, CURRENT_LEGAL_VERSION)
      assert.equal(
        created.termsAcceptedAt.toISOString(),
        new Date(fixedNow).toISOString(),
      )
      assert.equal(
        created.emailVerifiedAt.toISOString(),
        new Date(fixedNow).toISOString(),
      )
      assert.deepEqual(sessionsCreated, [created.id])

      const publicProfile = toPublicProfile(created)
      assert.equal(Object.hasOwn(publicProfile, 'supabaseUserId'), false)
      assert.equal(Object.hasOwn(publicProfile, 'termsAcceptedAt'), false)
      assert.equal(Object.hasOwn(publicProfile, 'termsVersion'), false)
    },
  )
})

test('POST /api/auth/supabase/google rejects invalid tokens and unverified emails with 401', async () => {
  await withServer(
    {
      fetchImpl: async () => ({
        ok: false,
        status: 401,
        async json() {
          return { message: 'invalid JWT' }
        },
      }),
    },
    async ({ server, users, sessionsCreated }) => {
      const response = await postJson(server, '/api/auth/supabase/google', {
        accessToken: 'bad-token',
      })

      assert.equal(response.status, 401)
      assert.equal(response.body.error.code, 'INVALID_OAUTH_TOKEN')
      assert.equal(users.length, 0)
      assert.equal(sessionsCreated.length, 0)
    },
  )

  const { fetchImpl: unverifiedFetch } = verifiedGoogleFetch({
    email_confirmed_at: null,
    confirmed_at: null,
    user_metadata: { full_name: 'Unverified User', email_verified: false },
  })

  await withServer(
    { fetchImpl: unverifiedFetch },
    async ({ server, users, sessionsCreated }) => {
      const response = await postJson(server, '/api/auth/supabase/google', {
        accessToken: 'unverified-email-token',
        acceptedTerms: true,
        acceptedPrivacy: true,
      })

      assert.equal(response.status, 401)
      assert.equal(response.body.error.code, 'OAUTH_EMAIL_UNVERIFIED')
      assert.equal(users.length, 0)
      assert.equal(sessionsCreated.length, 0)
    },
  )
})

test('POST /api/auth/supabase/google returns a clear 503 error when SUPABASE_URL or SUPABASE_ANON_KEY is missing', async () => {
  await withServer(
    {
      supabaseUrl: '',
      supabaseAnonKey: '',
    },
    async ({ server }) => {
      const response = await postJson(server, '/api/auth/supabase/google', {
        accessToken: 'some-token',
      })

      assert.equal(response.status, 503)
      assert.equal(response.body.error.code, 'SUPABASE_AUTH_UNAVAILABLE')
      assert.match(response.body.error.message, /not configured/i)
    },
  )
})

test('POST /api/auth/supabase/google returns a clean 503 error when upstream returns Cloudflare 526 HTML or other non-JSON/5xx responses', async () => {
  const cloudflare526Html =
    '<!DOCTYPE html><html lang="en-US"><head><title>xqesofnyhztbadcqcnxe.supabase.co | 526: Invalid SSL certificate</title></head><body><h1>Error code 526</h1><p>Invalid SSL certificate</p></body></html>'

  const upstreamFailureCases = [
    {
      name: 'Cloudflare 526 HTML page',
      fetchImpl: async () => ({
        ok: false,
        status: 526,
        headers: new Headers({ 'content-type': 'text/html; charset=UTF-8' }),
        async text() {
          return cloudflare526Html
        },
        async json() {
          throw new SyntaxError("Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON")
        },
      }),
    },
    {
      name: '502 Bad Gateway HTML page',
      fetchImpl: async () => ({
        ok: false,
        status: 502,
        headers: { 'Content-Type': 'text/html' },
        async text() {
          return '<!DOCTYPE html><html><body>502 Bad Gateway</body></html>'
        },
        async json() {
          throw new SyntaxError('Unexpected token <')
        },
      }),
    },
    {
      name: '200 OK returning unexpected HTML body',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
        async text() {
          return '<!DOCTYPE html><html><body>Maintenance</body></html>'
        },
        async json() {
          throw new SyntaxError('Unexpected token <')
        },
      }),
    },
    {
      name: '200 OK with malformed non-JSON body and no content-type header',
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        async json() {
          throw new SyntaxError("Unexpected token '<', \"<!DOCTYPE \"... is not valid JSON")
        },
      }),
    },
  ]

  for (const scenario of upstreamFailureCases) {
    await withServer(
      { fetchImpl: scenario.fetchImpl },
      async ({ server, users, sessionsCreated }) => {
        const response = await postJson(server, '/api/auth/supabase/google', {
          accessToken: 'valid-supabase-jwt',
        })

        assert.equal(response.status, 503, scenario.name)
        assert.equal(
          response.body.error.code,
          'SUPABASE_AUTH_UNAVAILABLE',
          scenario.name,
        )
        assert.match(
          response.body.error.message,
          /temporarily unavailable/i,
          scenario.name,
        )
        assert.doesNotMatch(
          response.body.error.message,
          /<!doctype|<html|526|invalid ssl/i,
          scenario.name,
        )
        assert.equal(users.length, 0, scenario.name)
        assert.equal(sessionsCreated.length, 0, scenario.name)
      },
    )
  }
})

test('POST /api/auth/supabase/google rejects missing accessToken with 400 and suspended accounts with 403', async () => {
  const { fetchImpl } = verifiedGoogleFetch()

  await withServer(
    {
      initialUsers: [
        {
          id: 'suspended-1',
          fullName: 'Suspended User',
          email: 'ada@example.com',
          supabaseUserId: 'supa-user-123',
          role: 'user',
          status: 'suspended',
          authVersion: 1,
        },
      ],
      fetchImpl,
    },
    async ({ server, sessionsCreated }) => {
      const missingToken = await postJson(server, '/api/auth/supabase/google', {})
      assert.equal(missingToken.status, 400)
      assert.equal(missingToken.body.error.code, 'VALIDATION_ERROR')

      const suspended = await postJson(server, '/api/auth/supabase/google', {
        accessToken: 'valid-supabase-jwt',
      })
      assert.equal(suspended.status, 403)
      assert.equal(suspended.body.error.code, 'ACCOUNT_INACTIVE')
      assert.equal(sessionsCreated.length, 0)
    },
  )
})

test('supabaseAuthService normalizes SUPABASE_URL to its origin for /rest/v1/ paths and trailing slashes', async () => {
  const variants = [
    'https://example.supabase.co',
    'https://example.supabase.co/',
    'https://example.supabase.co/rest/v1',
    'https://example.supabase.co/rest/v1/',
    '  https://example.supabase.co/rest/v1/  ',
  ]

  for (const variant of variants) {
    assert.equal(normalizeSupabaseUrl(variant), 'https://example.supabase.co')

    const { fetchImpl, calls } = verifiedGoogleFetch()
    const svc = createSupabaseAuthService({
      supabaseUrl: variant,
      supabaseAnonKey: 'test-anon-key',
      fetchImpl,
    })

    const profile = await svc.verifyAccessToken('valid-token')
    assert.equal(profile.email, 'ada@example.com')
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'https://example.supabase.co/auth/v1/user')
    assert.equal(calls[0].init.headers.apikey, 'test-anon-key')
    assert.equal(calls[0].init.headers.Authorization, 'Bearer valid-token')
  }

  assert.equal(normalizeSupabaseUrl('not-a-url'), '')
  assert.equal(normalizeSupabaseUrl('ftp://example.supabase.co'), '')
  assert.equal(normalizeSupabaseUrl(''), '')
})

test('supabase OAuth migration adds nullable unique supabase_user_id and makes password_hash nullable', async () => {
  const added = []
  const changed = []
  const removed = []

  const queryInterface = {
    async addColumn(table, column, definition) {
      added.push({ table, column, definition })
    },
    async changeColumn(table, column, definition) {
      changed.push({ table, column, definition })
    },
    async removeColumn(table, column) {
      removed.push({ table, column })
    },
  }

  await migration.up(queryInterface, Sequelize)
  assert.equal(added.length, 1)
  assert.equal(added[0].table, 'users')
  assert.equal(added[0].column, 'supabase_user_id')
  assert.equal(added[0].definition.allowNull, true)
  assert.equal(added[0].definition.unique, true)

  assert.equal(changed.length, 1)
  assert.equal(changed[0].table, 'users')
  assert.equal(changed[0].column, 'password_hash')
  assert.equal(changed[0].definition.allowNull, true)

  await migration.down(queryInterface, Sequelize)
  assert.deepEqual(removed, [{ table: 'users', column: 'supabase_user_id' }])
  assert.equal(changed.length, 2)
  assert.equal(changed[1].column, 'password_hash')
  assert.equal(changed[1].definition.allowNull, false)
})
