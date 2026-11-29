'use strict'

process.env.NODE_ENV = 'test'

const { test } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')

const { createScrapbooksRouter } = require('../src/routes/scrapbooks')
const { ScrapbookNotFoundError } = require('../src/utils/scrapbookErrors')
const errorHandler = require('../src/middlewares/errorHandler')

const OWNER_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ID = '22222222-2222-4222-8222-222222222222'
const PUBLIC_JOURNAL_ID = '33333333-3333-4333-8333-333333333333'
const PRIVATE_JOURNAL_ID = '44444444-4444-4444-8444-444444444444'

const requestJson = (port, method, path, headers = {}) =>
  new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method, path, headers },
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
    req.end()
  })

const buildApp = () => {
  const users = new Map([
    [OWNER_ID, { id: OWNER_ID, role: 'user', status: 'active', authVersion: 1, emailVerifiedAt: new Date() }],
    [OTHER_ID, { id: OTHER_ID, role: 'user', status: 'active', authVersion: 1, emailVerifiedAt: new Date() }],
  ])

  const User = {
    findByPk: async (id) => users.get(id) || null,
  }

  const scrapbookService = {
    listPublicScrapbookJournals: async ({ page = 1, limit = 20 }) => ({
      journals: [
        {
          id: PUBLIC_JOURNAL_ID,
          title: 'Public Coastline',
          isPublic: true,
          author: { id: OWNER_ID, fullName: 'Ada Traveller', profileImage: 'https://example.com/ada.jpg' },
        },
      ],
      pagination: { page, limit, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    }),
    listScrapbookJournals: async (userId) => ({
      journals: [
        { id: PUBLIC_JOURNAL_ID, title: 'Public Coastline', isPublic: true },
        { id: PRIVATE_JOURNAL_ID, title: 'Private Notes', isPublic: false },
      ].filter(() => userId === OWNER_ID),
      pagination: { page: 1, limit: 20, total: userId === OWNER_ID ? 2 : 0, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    }),
    getScrapbookJournal: async (viewerUserId, journalId) => {
      if (journalId === PUBLIC_JOURNAL_ID) {
        return {
          id: PUBLIC_JOURNAL_ID,
          title: 'Public Coastline',
          isPublic: true,
          isOwner: viewerUserId === OWNER_ID,
          images: [],
        }
      }
      if (journalId === PRIVATE_JOURNAL_ID && viewerUserId === OWNER_ID) {
        return {
          id: PRIVATE_JOURNAL_ID,
          title: 'Private Notes',
          isPublic: false,
          isOwner: true,
          images: [],
        }
      }
      throw new ScrapbookNotFoundError()
    },
    listScrapbookImages: async (viewerUserId, journalId) => {
      if (journalId === PUBLIC_JOURNAL_ID) return [{ id: 'img-1', imageUrl: 'https://example.com/1.jpg' }]
      if (journalId === PRIVATE_JOURNAL_ID && viewerUserId === OWNER_ID) return [{ id: 'img-2', imageUrl: 'https://example.com/2.jpg' }]
      throw new ScrapbookNotFoundError()
    },
  }

  const app = express()
  app.use(express.json())
  // Lightweight test session injector controlled by X-Test-User header.
  app.use((req, _res, next) => {
    const testUserId = req.headers['x-test-user']
    if (testUserId) {
      const now = Date.now()
      req.session = {
        userId: testUserId,
        roleAtLogin: 'user',
        authVersion: 1,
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
    '/api/scrapbooks',
    createScrapbooksRouter({
      scrapbookService,
      sessions: {
        destroySession: async () => {},
      },
      nodeEnv: 'development',
      User,
    }),
  )
  app.use(errorHandler)

  return app
}

test('scrapbooks router separates /public, /mine, and enforces public/private detail access', async () => {
  const app = buildApp()
  const server = app.listen(0, '127.0.0.1')
  await new Promise((resolve) => server.once('listening', resolve))
  const { port } = server.address()

  try {
    // 1. Anonymous guest can read GET /api/scrapbooks/public
    const publicRes = await requestJson(port, 'GET', '/api/scrapbooks/public')
    assert.equal(publicRes.status, 200)
    assert.equal(publicRes.body.data.journals.length, 1)
    assert.equal(publicRes.body.data.journals[0].id, PUBLIC_JOURNAL_ID)

    // 2. Anonymous guest is blocked from GET /api/scrapbooks/mine
    const unauthMine = await requestJson(port, 'GET', '/api/scrapbooks/mine')
    assert.equal(unauthMine.status, 401)

    // 3. Authenticated verified owner gets both private and public from GET /api/scrapbooks/mine
    const ownerMine = await requestJson(port, 'GET', '/api/scrapbooks/mine', {
      'x-test-user': OWNER_ID,
    })
    assert.equal(ownerMine.status, 200)
    assert.equal(ownerMine.body.data.journals.length, 2)

    // 4. Anonymous guest can view public scrapbook detail and images, but not private ones
    const guestPublicDetail = await requestJson(port, 'GET', `/api/scrapbooks/${PUBLIC_JOURNAL_ID}`)
    assert.equal(guestPublicDetail.status, 200)
    assert.equal(guestPublicDetail.body.data.journal.isOwner, false)

    const guestPublicImages = await requestJson(port, 'GET', `/api/scrapbooks/${PUBLIC_JOURNAL_ID}/images`)
    assert.equal(guestPublicImages.status, 200)
    assert.equal(guestPublicImages.body.data.images.length, 1)

    const guestPrivateDetail = await requestJson(port, 'GET', `/api/scrapbooks/${PRIVATE_JOURNAL_ID}`)
    assert.equal(guestPrivateDetail.status, 404)
    assert.equal(guestPrivateDetail.body.error.code, 'SCRAPBOOK_NOT_FOUND')

    // 5. Non-owner authenticated user cannot view owner's private scrapbook
    const otherPrivateDetail = await requestJson(port, 'GET', `/api/scrapbooks/${PRIVATE_JOURNAL_ID}`, {
      'x-test-user': OTHER_ID,
    })
    assert.equal(otherPrivateDetail.status, 404)

    // 6. Owner can view their own private scrapbook and gets isOwner: true
    const ownerPrivateDetail = await requestJson(port, 'GET', `/api/scrapbooks/${PRIVATE_JOURNAL_ID}`, {
      'x-test-user': OWNER_ID,
    })
    assert.equal(ownerPrivateDetail.status, 200)
    assert.equal(ownerPrivateDetail.body.data.journal.isOwner, true)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
})
