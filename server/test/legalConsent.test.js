'use strict'

process.env.NODE_ENV = 'test'
process.env.SESSION_SECRET = 'test-only-session-secret-0123456789abcdef'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')
const { Sequelize } = require('sequelize')
const { CURRENT_LEGAL_VERSION } = require('../src/constants/legal')
const { createAuthService } = require('../src/services/authService')
const { createAuthController } = require('../src/controllers/authController')
const { toPublicProfile } = require('../src/utils/safeUser')
const errorHandler = require('../src/middlewares/errorHandler')
const migration = require('../src/migrations/20261204000001-add-terms-acceptance-to-users')

const createTestServer = ({ fixedNow = Date.parse('2026-12-04T12:00:00.000Z') } = {}) => {
  const createdRecords = []

  const User = {
    async findOne() {
      return null
    },
    async create(values) {
      const record = {
        id: '11111111-1111-4111-8111-111111111111',
        createdAt: new Date(fixedNow),
        updatedAt: new Date(fixedNow),
        emailVerifiedAt: null,
        onboardingCompleted: false,
        ...values,
        get() {
          return { ...this }
        },
      }
      createdRecords.push(record)
      return record
    },
  }

  const authService = createAuthService({
    User,
    TourGuideProfile: null,
    passwords: {
      hashPassword: async () => '$argon2id$v=19$m=19456,t=2,p=1$salt$hash',
      verifyPassword: async () => true,
    },
    sessions: {
      createAuthenticatedSession: async (req) => {
        req.session = { csrfSecret: 'a'.repeat(43) }
      },
    },
    verifications: {
      sendInitialVerification: async () => ({ sent: true }),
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
  app.post('/api/auth/register', controller.register)
  app.use(errorHandler)

  return { app, createdRecords }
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

test('POST /api/auth/register succeeds with acceptedTerms: true and persists termsAcceptedAt and termsVersion without leaking them', async () => {
  const fixedNow = Date.parse('2026-12-04T12:34:56.000Z')
  const { app, createdRecords } = createTestServer({ fixedNow })
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })

  try {
    const response = await postJson(server, '/api/auth/register', {
      fullName: 'Chidi Okafor',
      email: 'chidi@example.com',
      password: 'a very strong passphrase 123',
      acceptedTerms: true,
      termsVersion: 'attacker-version',
      termsAcceptedAt: '1999-01-01T00:00:00.000Z',
    })

    assert.equal(response.status, 201)
    assert.equal(createdRecords.length, 1)

    const stored = createdRecords[0]
    assert.ok(stored.termsAcceptedAt instanceof Date)
    assert.equal(stored.termsAcceptedAt.toISOString(), new Date(fixedNow).toISOString())
    assert.equal(stored.termsVersion, CURRENT_LEGAL_VERSION)

    // Response user and public profile never leak consent audit columns
    assert.equal(Object.hasOwn(response.body.data.user, 'termsAcceptedAt'), false)
    assert.equal(Object.hasOwn(response.body.data.user, 'termsVersion'), false)

    const publicProfile = toPublicProfile(stored)
    assert.equal(Object.hasOwn(publicProfile, 'termsAcceptedAt'), false)
    assert.equal(Object.hasOwn(publicProfile, 'termsVersion'), false)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('POST /api/auth/register fails with 400 when acceptedTerms is omitted or false', async () => {
  const { app, createdRecords } = createTestServer()
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })

  try {
    for (const payload of [
      {
        fullName: 'Chidi Okafor',
        email: 'chidi@example.com',
        password: 'a very strong passphrase 123',
      },
      {
        fullName: 'Chidi Okafor',
        email: 'chidi@example.com',
        password: 'a very strong passphrase 123',
        acceptedTerms: false,
      },
    ]) {
      const response = await postJson(server, '/api/auth/register', payload)

      assert.equal(response.status, 400)
      assert.equal(response.body.error.code, 'VALIDATION_ERROR')
      assert.ok(
        response.body.error.details.some(
          (detail) =>
            detail.field === 'acceptedTerms' &&
            detail.message ===
              'You must agree to the Terms of Service and Privacy Policy to create an account.',
        ),
      )
    }

    assert.equal(createdRecords.length, 0)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})

test('terms acceptance migration adds and removes nullable terms_accepted_at and terms_version columns', async () => {
  const added = []
  const removed = []
  const queryInterface = {
    async addColumn(table, column, definition) {
      added.push({ table, column, definition })
    },
    async removeColumn(table, column) {
      removed.push({ table, column })
    },
  }

  await migration.up(queryInterface, Sequelize)
  assert.equal(added.length, 2)
  assert.equal(added[0].table, 'users')
  assert.equal(added[0].column, 'terms_accepted_at')
  assert.equal(added[0].definition.allowNull, true)
  assert.equal(added[0].definition.type, Sequelize.DATE)

  assert.equal(added[1].table, 'users')
  assert.equal(added[1].column, 'terms_version')
  assert.equal(added[1].definition.allowNull, true)
  assert.equal(added[1].definition.type.options.length, 32)

  await migration.down(queryInterface)
  assert.deepEqual(removed, [
    { table: 'users', column: 'terms_version' },
    { table: 'users', column: 'terms_accepted_at' },
  ])
})
