'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')

const { createShareRouter } = require('../src/routes/share')
const { createPostsRouter } = require('../src/routes/posts')
const { createUsersRouter } = require('../src/routes/users')
const { createPostService } = require('../src/services/postService')
const { createProfileService } = require('../src/services/profileService')
const errorHandler = require('../src/middlewares/errorHandler')

const AUTHOR_ID = '11111111-1111-4111-8111-111111111111'
const VIEWER_ID = '22222222-2222-4222-8222-222222222222'
const SYSTEM_ID = '99999999-9999-4999-8999-999999999999'
const POST_ID = '44444444-4444-4444-8444-444444444444'

const requestHttp = (server, { method = 'GET', path, headers = {} } = {}) =>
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
          resolve({ status: res.statusCode, headers: res.headers, text, json })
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

const makeAuthorRecord = (overrides = {}) => ({
  id: AUTHOR_ID,
  fullName: 'Ada <Lovelace> & Co',
  username: 'ada_ng',
  email: 'private-ada@example.com',
  passwordHash: 'secret-argon2-hash',
  identityNinHash: 'secret-nin-hash',
  identityNinLast4: '9876',
  authVersion: 4,
  bio: 'Exploring Obudu & <script>alert("xss")</script> trails.',
  city: 'Calabar',
  state: 'Cross River',
  profileImage: 'https://cdn.example.com/ada.jpg',
  status: 'active',
  identityVerificationStatus: 'verified',
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  ...overrides,
})

const makePostRecord = (overrides = {}) => ({
  id: POST_ID,
  userId: AUTHOR_ID,
  content: 'Sunset at Obudu Mountain Resort! <script>alert(1)</script> & clear mist.',
  location: 'Obudu, Cross River',
  author: makeAuthorRecord(),
  destination: null,
  images: [
    {
      id: '55555555-5555-4555-8555-555555555555',
      imageUrl: 'https://cdn.example.com/obudu-sunset.jpg',
      altText: 'Obudu sunset',
      displayOrder: 0,
    },
  ],
  createdAt: new Date('2026-11-15T12:00:00.000Z'),
  updatedAt: new Date('2026-11-15T12:00:00.000Z'),
  ...overrides,
})

describe('Shareable public posts, profiles, and Open Graph preview endpoints', () => {
  it('allows logged-out GET /api/posts/:postId with safe public fields and blocks private field leakage', async () => {
    const postRecord = makePostRecord()
    const postService = createPostService({
      Post: {
        async findOne() {
          return postRecord
        },
      },
      User: {},
      Destination: {},
      DestinationImage: {},
      PostLike: {
        async findAll({ where = {} } = {}) {
          if (where.userId) return []
          return [{ postId: POST_ID }, { postId: POST_ID }]
        },
      },
      SavedPost: {
        async findAll() {
          return []
        },
      },
      Follow: {
        async findOne() {
          return null
        },
      },
      UserBlock: {
        async findOne() {
          return null
        },
      },
    })

    const app = express()
    app.use(
      '/api/posts',
      createPostsRouter({
        postService,
        commentService: {
          async listComments() {
            return { comments: [], pagination: { page: 1, limit: 20, total: 0, pages: 0 } }
          },
        },
      }),
    )
    app.use(errorHandler)

    const server = await startServer(app)
    try {
      const res = await requestHttp(server, { path: `/api/posts/${POST_ID}` })
      assert.equal(res.status, 200)
      const post = res.json.data.post
      assert.equal(post.id, POST_ID)
      assert.equal(post.likeCount, 2)
      assert.equal(post.isLiked, false)
      assert.equal(post.isSaved, false)
      assert.equal(post.isFollowingAuthor, false)
      assert.equal(post.author.fullName, 'Ada <Lovelace> & Co')
      // Zero private fields leaked
      assert.equal(post.author.email, undefined)
      assert.equal(post.author.passwordHash, undefined)
      assert.equal(post.author.identityNinHash, undefined)
      assert.equal(post.author.identityNinLast4, undefined)
      assert.equal(post.author.authVersion, undefined)
    } finally {
      await closeServer(server)
    }
  })

  it('returns viewer like/save/follow state when authenticated and 404 when blocked or suspended', async () => {
    const postRecord = makePostRecord()
    let blocked = false
    const postService = createPostService({
      Post: {
        async findOne() {
          return postRecord
        },
      },
      User: {},
      Destination: {},
      DestinationImage: {},
      PostLike: {
        async findAll({ where = {} } = {}) {
          if (where.userId === VIEWER_ID) return [{ postId: POST_ID }]
          return [{ postId: POST_ID }]
        },
      },
      SavedPost: {
        async findAll({ where = {} } = {}) {
          if (where.userId === VIEWER_ID) return [{ postId: POST_ID }]
          return []
        },
      },
      Follow: {
        async findOne({ where = {} } = {}) {
          if (where.followerId === VIEWER_ID && where.followingId === AUTHOR_ID) {
            return { id: 'follow-1' }
          }
          return null
        },
      },
      UserBlock: {
        async findOne() {
          return blocked ? { id: 'block-1' } : null
        },
      },
    })

    const authed = await postService.getPost(POST_ID, VIEWER_ID)
    assert.equal(authed.isLiked, true)
    assert.equal(authed.isSaved, true)
    assert.equal(authed.isFollowingAuthor, true)

    blocked = true
    await assert.rejects(() => postService.getPost(POST_ID, VIEWER_ID), {
      status: 404,
      code: 'POST_NOT_FOUND',
    })
  })

  it('allows logged-out GET /api/users/:userId safely while returning 404 for suspended, @tafera, and blocked accounts', async () => {
    const activeAuthor = makeAuthorRecord()
    const systemUser = makeAuthorRecord({
      id: SYSTEM_ID,
      username: 'tafera',
      email: 'welcome@tafera.app',
    })
    let blocked = false

    const profileService = createProfileService({
      User: {
        async findOne({ where = {} } = {}) {
          if (where.id === AUTHOR_ID && where.status === 'active') return activeAuthor
          if (where.id === SYSTEM_ID && where.status === 'active') return systemUser
          return null
        },
      },
      UserBlock: {
        async findOne() {
          return blocked ? { id: 'blk-1' } : null
        },
      },
    })

    const app = express()
    app.use('/api/users', createUsersRouter({ profileService }))
    app.use(errorHandler)

    const server = await startServer(app)
    try {
      const publicRes = await requestHttp(server, { path: `/api/users/${AUTHOR_ID}` })
      assert.equal(publicRes.status, 200)
      assert.equal(publicRes.json.data.user.fullName, 'Ada <Lovelace> & Co')
      assert.equal(publicRes.json.data.user.email, undefined)
      assert.equal(publicRes.json.data.user.passwordHash, undefined)
      assert.equal(publicRes.json.data.user.identityNinHash, undefined)

      const systemRes = await requestHttp(server, { path: `/api/users/${SYSTEM_ID}` })
      assert.equal(systemRes.status, 404)

      const suspendedRes = await requestHttp(server, {
        path: '/api/users/33333333-3333-4333-8333-333333333333',
      })
      assert.equal(suspendedRes.status, 404)

      blocked = true
      await assert.rejects(
        () => profileService.getPublicProfile(AUTHOR_ID, VIEWER_ID),
        { status: 404, code: 'PROFILE_NOT_FOUND' },
      )
    } finally {
      await closeServer(server)
    }
  })

  it('serves HTML-escaped Open Graph previews and client redirects for GET /share/posts/:postId and /share/users/:userId', async () => {
    const postRecord = makePostRecord()
    const authorRecord = makeAuthorRecord()

    const shareRouter = createShareRouter({
      clientUrl: 'https://tafera.ng',
      postService: {
        async getPost(id) {
          if (id === POST_ID) {
            return {
              id: POST_ID,
              content: postRecord.content,
              location: postRecord.location,
              author: {
                id: AUTHOR_ID,
                fullName: authorRecord.fullName,
                profileImage: authorRecord.profileImage,
              },
              images: postRecord.images,
              destination: null,
            }
          }
          const err = new Error('Post not found.')
          err.status = 404
          throw err
        },
      },
      profileService: {
        async getPublicProfile(id) {
          if (id === AUTHOR_ID) {
            return {
              id: AUTHOR_ID,
              fullName: authorRecord.fullName,
              username: authorRecord.username,
              bio: authorRecord.bio,
              city: authorRecord.city,
              state: authorRecord.state,
              profileImage: authorRecord.profileImage,
            }
          }
          const err = new Error('Profile not found.')
          err.status = 404
          throw err
        },
      },
    })

    const app = express()
    app.use('/share', shareRouter)
    const server = await startServer(app)

    try {
      // 1. Valid post share preview
      const postRes = await requestHttp(server, { path: `/share/posts/${POST_ID}` })
      assert.equal(postRes.status, 200)
      assert.match(postRes.headers['content-type'], /text\/html/i)
      assert.match(postRes.text, /property="og:title" content="Ada &lt;Lovelace&gt; &amp; Co in Obudu, Cross River — Tafera"/)
      assert.match(postRes.text, /property="og:image" content="https:\/\/cdn\.example\.com\/obudu-sunset\.jpg"/)
      assert.match(postRes.text, /property="og:url" content="https:\/\/tafera\.ng\/posts\/44444444-4444-4444-8444-444444444444"/)
      assert.match(postRes.text, /name="twitter:card" content="summary_large_image"/)
      assert.match(postRes.text, /http-equiv="refresh" content="0;url=https:\/\/tafera\.ng\/posts\/44444444-4444-4444-8444-444444444444"/)
      // XSS payload escaped
      assert.doesNotMatch(postRes.text, /<script>alert\(1\)<\/script>/)
      assert.match(postRes.text, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/)

      // 2. Valid user share preview
      const userRes = await requestHttp(server, { path: `/share/users/${AUTHOR_ID}` })
      assert.equal(userRes.status, 200)
      assert.match(userRes.text, /property="og:type" content="profile"/)
      assert.match(userRes.text, /property="og:title" content="Ada &lt;Lovelace&gt; &amp; Co \(@ada_ng\) on Tafera"/)
      assert.match(userRes.text, /property="og:url" content="https:\/\/tafera\.ng\/users\/11111111-1111-4111-8111-111111111111"/)
      assert.match(userRes.text, /http-equiv="refresh" content="0;url=https:\/\/tafera\.ng\/users\/11111111-1111-4111-8111-111111111111"/)
      assert.doesNotMatch(userRes.text, /<script>alert\("xss"\)<\/script>/)

      // 3. Missing post returns clean 404 HTML fallback
      const missingRes = await requestHttp(server, {
        path: '/share/posts/66666666-6666-4666-8666-666666666666',
      })
      assert.equal(missingRes.status, 404)
      assert.match(missingRes.text, /Travel story not found/)
      assert.doesNotMatch(missingRes.text, /http-equiv="refresh"/)

      // 4. Invalid UUID returns clean 404 HTML fallback
      const invalidRes = await requestHttp(server, {
        path: '/share/users/not-a-uuid',
      })
      assert.equal(invalidRes.status, 404)
      assert.match(invalidRes.text, /Traveller profile not found/)
    } finally {
      await closeServer(server)
    }
  })
})
