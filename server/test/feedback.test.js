'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const crypto = require('node:crypto')
const express = require('express')

const { createFeedbackService } = require('../src/services/feedbackService')
const { createFeedbackRouter } = require('../src/routes/feedback')
const { createAdminRouter } = require('../src/routes/admin')
const { deriveCsrfToken } = require('../src/utils/csrf')
const errorHandler = require('../src/middlewares/errorHandler')

const USER_ID = '11111111-1111-4111-8111-111111111111'
const ADMIN_ID = '22222222-2222-4222-8222-222222222222'

const makeSession = (userId, roleAtLogin = 'user') => {
  const now = Date.now()
  return {
    userId,
    roleAtLogin,
    authVersion: 1,
    createdAt: now,
    lastSeenAt: now,
    absoluteExpiresAt: now + 60_000,
    csrfSecret: 'c'.repeat(64),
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
          resolve({ status: res.statusCode, body: json })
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

const createFeedbackHarness = () => {
  const users = new Map([
    [
      USER_ID,
      {
        id: USER_ID,
        fullName: 'Adaeze Tester',
        username: 'adaeze_beta',
        email: 'adaeze-private@example.com',
        passwordHash: 'secret-hash',
        identityNinHash: 'secret-nin',
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ],
    [
      ADMIN_ID,
      {
        id: ADMIN_ID,
        fullName: 'Tafera Admin',
        username: 'tafera_admin',
        email: 'admin@example.com',
        passwordHash: 'admin-hash',
        role: 'admin',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: new Date('2026-01-01T00:00:00.000Z'),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ],
  ])

  const items = new Map()
  let clock = Date.parse('2026-12-02T10:00:00.000Z')

  const wrapItem = (rec) => ({
    ...rec,
    submitter: rec.userId ? users.get(rec.userId) || null : null,
    reviewer: rec.reviewedBy ? users.get(rec.reviewedBy) || null : null,
    get() {
      return {
        ...rec,
        submitter: rec.userId ? users.get(rec.userId) || null : null,
        reviewer: rec.reviewedBy ? users.get(rec.reviewedBy) || null : null,
      }
    },
    async update(patch) {
      Object.assign(rec, patch, { updatedAt: new Date() })
      Object.assign(this, rec)
      return this
    },
  })

  const User = {
    async findByPk(id) {
      const u = users.get(id)
      return u ? { ...u } : null
    },
  }

  const Feedback = {
    async create(payload) {
      clock += 1000
      const rec = {
        id: crypto.randomUUID(),
        userId: payload.userId ?? null,
        category: payload.category,
        message: payload.message,
        pageUrl: payload.pageUrl ?? null,
        userAgent: payload.userAgent ?? null,
        status: payload.status || 'open',
        adminNote: null,
        reviewedBy: null,
        reviewedAt: null,
        createdAt: new Date(clock),
        updatedAt: new Date(clock),
      }
      items.set(rec.id, rec)
      return wrapItem(rec)
    },
    async findByPk(id) {
      const rec = items.get(id)
      return rec ? wrapItem(rec) : null
    },
    async findAndCountAll({ where = {}, limit = 20, offset = 0 } = {}) {
      let rows = [...items.values()]
      if (where.status) rows = rows.filter((r) => r.status === where.status)
      if (where.category) rows = rows.filter((r) => r.category === where.category)
      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      return {
        count: rows.length,
        rows: rows.slice(offset, offset + limit).map((r) => wrapItem(r)),
      }
    },
  }

  return { User, Feedback, items }
}

describe('Public Beta feedback & admin triage endpoints', () => {
  it('allows authenticated submission, enforces validation and auth, and supports admin-only triage', async () => {
    const h = createFeedbackHarness()
    const feedbackService = createFeedbackService({
      Feedback: h.Feedback,
      User: h.User,
    })

    let activeSession = null
    const app = express()
    app.use(express.json())
    app.use((req, _res, next) => {
      req.session = activeSession
      next()
    })
    app.use(
      '/api/feedback',
      createFeedbackRouter({
        feedbackService,
        User: h.User,
        sessions: { destroySession: async () => {} },
      }),
    )
    app.use(
      '/api/admin',
      createAdminRouter({
        adminService: {},
        tourGuideService: {},
        identityVerificationService: {},
        safetyAlertService: {},
        feedbackService,
        User: h.User,
        sessions: { destroySession: async () => {} },
      }),
    )
    app.use(errorHandler)

    const server = await startServer(app)
    try {
      // 1. Unauthenticated submission rejected with 401
      activeSession = null
      const unauthRes = await requestJson(server, {
        method: 'POST',
        path: '/api/feedback',
        body: { category: 'bug', message: 'Something broke on the feed page.' },
      })
      assert.equal(unauthRes.status, 401)

      // 2. Authenticated submission with too-short message rejected with 400
      activeSession = makeSession(USER_ID, 'user')
      const userCsrf = deriveCsrfToken(activeSession.csrfSecret)
      const shortRes = await requestJson(server, {
        method: 'POST',
        path: '/api/feedback',
        headers: { 'x-csrf-token': userCsrf },
        body: { category: 'bug', message: 'too short' },
      })
      assert.equal(shortRes.status, 400)

      // 3. Valid authenticated submissions succeed with 201 and truncate long user-agent
      const bugRes = await requestJson(server, {
        method: 'POST',
        path: '/api/feedback',
        headers: {
          'x-csrf-token': userCsrf,
          'user-agent': 'UA-'.repeat(200),
        },
        body: {
          category: 'bug',
          message: 'Clicking Save on a post in Discover sometimes flickers on mobile.',
          pageUrl: '/feed?tab=discover',
        },
      })
      assert.equal(bugRes.status, 201)
      const bugId = bugRes.body.data.feedback.id
      assert.equal(bugRes.body.data.feedback.status, 'open')
      assert.equal(bugRes.body.data.feedback.pageUrl, '/feed?tab=discover')
      assert.equal(h.items.get(bugId).userAgent.length, 300)

      const ideaRes = await requestJson(server, {
        method: 'POST',
        path: '/api/feedback',
        headers: { 'x-csrf-token': userCsrf },
        body: {
          category: 'feature_request',
          message: 'Would love a quick way to export trip itineraries as PDF.',
          pageUrl: '/trips',
        },
      })
      assert.equal(ideaRes.status, 201)

      // 4. Non-admin receives 403 on GET & PATCH /api/admin/feedback
      const nonAdminList = await requestJson(server, {
        path: '/api/admin/feedback',
      })
      assert.equal(nonAdminList.status, 403)

      const nonAdminPatch = await requestJson(server, {
        method: 'PATCH',
        path: `/api/admin/feedback/${bugId}`,
        headers: { 'x-csrf-token': userCsrf },
        body: { status: 'reviewed' },
      })
      assert.equal(nonAdminPatch.status, 403)

      // 5. Admin lists and filters feedback cleanly with safe submitter profile
      activeSession = makeSession(ADMIN_ID, 'admin')
      const adminCsrf = deriveCsrfToken(activeSession.csrfSecret)

      const adminListAll = await requestJson(server, {
        path: '/api/admin/feedback?status=open',
      })
      assert.equal(adminListAll.status, 200)
      assert.equal(adminListAll.body.data.feedback.length, 2)
      const firstSubmitter = adminListAll.body.data.feedback[0].submitter
      assert.equal(firstSubmitter.fullName, 'Adaeze Tester')
      assert.equal(firstSubmitter.email, undefined)
      assert.equal(firstSubmitter.passwordHash, undefined)
      assert.equal(firstSubmitter.identityNinHash, undefined)

      const adminFilterBug = await requestJson(server, {
        path: '/api/admin/feedback?category=bug',
      })
      assert.equal(adminFilterBug.status, 200)
      assert.equal(adminFilterBug.body.data.feedback.length, 1)
      assert.equal(adminFilterBug.body.data.feedback[0].id, bugId)

      // 6. Admin marks feedback as resolved with admin note
      const patchRes = await requestJson(server, {
        method: 'PATCH',
        path: `/api/admin/feedback/${bugId}`,
        headers: { 'x-csrf-token': adminCsrf },
        body: {
          status: 'resolved',
          adminNote: 'Fixed optimistic state sync on Discover cards.',
        },
      })
      assert.equal(patchRes.status, 200)
      assert.equal(patchRes.body.data.feedback.status, 'resolved')
      assert.equal(
        patchRes.body.data.feedback.adminNote,
        'Fixed optimistic state sync on Discover cards.',
      )
      assert.equal(patchRes.body.data.feedback.reviewedBy, ADMIN_ID)
      assert.ok(patchRes.body.data.feedback.reviewedAt)
    } finally {
      await closeServer(server)
    }
  })
})
