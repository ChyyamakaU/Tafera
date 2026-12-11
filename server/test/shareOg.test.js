'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const http = require('node:http')
const express = require('express')

const { createShareRouter } = require('../src/routes/share')
const {
  escapeHtml,
  sanitizeOgImageUrl,
} = require('../src/utils/ogHtml')

const TRIP_ID = '11111111-1111-4111-8111-111111111111'
const PRIVATE_TRIP_ID = '22222222-2222-4222-8222-222222222222'
const DRAFT_TRIP_ID = '33333333-3333-4333-8333-333333333333'
const DEST_ID = '44444444-4444-4444-8444-444444444444'

const requestHttp = (server, path) =>
  new Promise((resolve, reject) => {
    const { port } = server.address()
    const req = http.request(
      { hostname: '127.0.0.1', port, path, method: 'GET' },
      (res) => {
        const chunks = []
        res.on('data', (chunk) => chunks.push(chunk))
        res.on('end', () =>
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text: Buffer.concat(chunks).toString('utf8'),
          }),
        )
      },
    )
    req.on('error', reject)
    req.end()
  })

const withShareServer = async (options, run) => {
  const app = express()
  app.use('/share', createShareRouter(options))
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s))
  })
  try {
    await run(server)
  } finally {
    await new Promise((resolve) => server.close(resolve))
  }
}

describe('Track 3C Open Graph preview routes (/share/trips & /share/destinations)', () => {
  it('renders escaped OG/Twitter tags for a public group trip and never leaks private coordination fields', async () => {
    const secretWhatsApp = 'https://chat.whatsapp.com/SECRET_INVITE_DO_NOT_LEAK'
    const secretMeetingPoint = 'Gate 4 behind Eko Hotel 06:00 AM sharp'

    await withShareServer(
      {
        clientUrl: 'https://tafera.ng',
        tripService: {
          async getTrip(id, viewerId) {
            assert.equal(viewerId, null)
            if (id === TRIP_ID) {
              return {
                id: TRIP_ID,
                title: 'Obudu Ranch & <script>alert("xss")</script> Weekend',
                description:
                  'Cable car rides, canopy walkway & mist over the hills! "Best trip"',
                tripType: 'group',
                status: 'published',
                startDate: '2027-03-14',
                endDate: '2027-03-17',
                estimatedBudget: 85000,
                budgetCurrency: 'NGN',
                maxParticipants: 10,
                spotsRemaining: 4,
                // Intentionally present on mock object to verify defense-in-depth stripping:
                whatsappGroupLink: secretWhatsApp,
                meetingPoint: secretMeetingPoint,
                stops: [
                  {
                    id: 'stop-1',
                    stopOrder: 1,
                    destination: {
                      name: 'Obudu Mountain Resort',
                      state: 'Cross River',
                      coverImage: {
                        imageUrl: 'https://res.cloudinary.com/tafera/image/upload/obudu.jpg',
                      },
                    },
                  },
                ],
              }
            }
            const err = new Error('Not found')
            err.status = 404
            throw err
          },
        },
      },
      async (server) => {
        const res = await requestHttp(server, `/share/trips/${TRIP_ID}`)
        assert.equal(res.status, 200)
        assert.match(res.headers['content-type'], /text\/html; charset=utf-8/i)

        // Dynamic OG & Twitter tags present and HTML-escaped
        assert.match(
          res.text,
          /property="og:title" content="Obudu Ranch &amp; &lt;script&gt;alert\(&quot;xss&quot;\)&lt;\/script&gt; Weekend — Group Trip on Tafera"/,
        )
        assert.match(res.text, /property="og:description" content="[^"]*Mar 14 – Mar 17, 2027/)
        assert.match(res.text, /Est\. ₦85,000/)
        assert.match(res.text, /4 spots left/)
        assert.match(
          res.text,
          /property="og:image" content="https:\/\/res\.cloudinary\.com\/tafera\/image\/upload\/obudu\.jpg"/,
        )
        assert.match(
          res.text,
          /property="og:url" content="https:\/\/tafera\.ng\/trips\/11111111-1111-4111-8111-111111111111"/,
        )
        assert.match(res.text, /name="twitter:card" content="summary_large_image"/)
        assert.match(
          res.text,
          /http-equiv="refresh" content="0;url=https:\/\/tafera\.ng\/trips\/11111111-1111-4111-8111-111111111111"/,
        )

        // XSS strictly escaped
        assert.doesNotMatch(res.text, /<script>alert\("xss"\)<\/script>/)

        // Private coordination fields NEVER appear anywhere in HTML
        assert.equal(res.text.includes(secretWhatsApp), false)
        assert.equal(res.text.includes(secretMeetingPoint), false)
        assert.equal(res.text.includes('SECRET_INVITE'), false)
      },
    )
  })

  it('returns clean branded fallback OG metadata and redirects to /group-travel for private, draft, cancelled, or missing trips', async () => {
    await withShareServer(
      {
        clientUrl: 'https://tafera.ng',
        tripService: {
          async getTrip(id) {
            if (id === PRIVATE_TRIP_ID) {
              return {
                id: PRIVATE_TRIP_ID,
                title: 'Secret Personal Solo Itinerary',
                description: 'Private personal trip details that must never leak',
                tripType: 'personal',
                status: 'published',
                whatsappGroupLink: 'https://chat.whatsapp.com/PRIVATE_SOLO',
                meetingPoint: 'My house',
              }
            }
            if (id === DRAFT_TRIP_ID) {
              return {
                id: DRAFT_TRIP_ID,
                title: 'Unpublished Draft Group Trip',
                description: 'Draft secrets',
                tripType: 'group',
                status: 'draft',
              }
            }
            const err = new Error('Trip not found')
            err.status = 404
            throw err
          },
        },
      },
      async (server) => {
        for (const path of [
          `/share/trips/${PRIVATE_TRIP_ID}`,
          `/share/trips/${DRAFT_TRIP_ID}`,
          '/share/trips/99999999-9999-4999-8999-999999999999',
          '/share/trips/not-a-valid-uuid',
        ]) {
          const res = await requestHttp(server, path)
          assert.equal(res.status, 200)
          assert.match(res.headers['content-type'], /text\/html/i)
          assert.match(res.text, /property="og:site_name" content="Tafera"/)
          assert.match(
            res.text,
            /property="og:image" content="https:\/\/tafera\.ng\/og-preview\.jpg"/,
          )
          assert.match(
            res.text,
            /http-equiv="refresh" content="0;url=https:\/\/tafera\.ng\/group-travel"/,
          )
          assert.equal(res.text.includes('Secret Personal Solo Itinerary'), false)
          assert.equal(res.text.includes('Unpublished Draft Group Trip'), false)
          assert.equal(res.text.includes('PRIVATE_SOLO'), false)
        }
      },
    )
  })

  it('renders dynamic OG tags for published destinations and falls back cleanly on 404 or unsafe image URLs', async () => {
    await withShareServer(
      {
        clientUrl: 'https://tafera.ng',
        destinationService: {
          async getDestination(idOrSlug) {
            if (idOrSlug === 'erin-ijesha-waterfalls' || idOrSlug === DEST_ID) {
              return {
                id: DEST_ID,
                slug: 'erin-ijesha-waterfalls',
                name: 'Erin Ijesha "Olumirin" & Falls',
                state: 'Osun',
                country: 'Nigeria',
                location: 'Ijesha, Osun State',
                budgetTier: 'budget',
                status: 'published',
                description:
                  'Seven-tiered cascading waterfall surrounded by lush hills & <img src=x onerror=alert(1)> trails.',
                coverImage: {
                  imageUrl: 'javascript:alert(1)',
                },
              }
            }
            const err = new Error('Destination not found')
            err.status = 404
            throw err
          },
        },
      },
      async (server) => {
        const res = await requestHttp(
          server,
          '/share/destinations/erin-ijesha-waterfalls',
        )
        assert.equal(res.status, 200)
        assert.match(res.headers['content-type'], /text\/html; charset=utf-8/i)
        assert.match(
          res.text,
          /property="og:title" content="Erin Ijesha &quot;Olumirin&quot; &amp; Falls, Osun — Tafera"/,
        )
        assert.match(res.text, /Ijesha, Osun State/)
        assert.match(res.text, /Budget-friendly/)
        // Unsafe javascript: image falls back cleanly to branded HTTPS preview image
        assert.match(
          res.text,
          /property="og:image" content="https:\/\/tafera\.ng\/og-preview\.jpg"/,
        )
        assert.equal(res.text.includes('javascript:alert'), false)
        assert.doesNotMatch(res.text, /<img src=x onerror=alert\(1\)>/)
        assert.match(
          res.text,
          /http-equiv="refresh" content="0;url=https:\/\/tafera\.ng\/destinations\/erin-ijesha-waterfalls"/,
        )

        // Missing destination returns branded fallback redirecting to /destinations
        const missingRes = await requestHttp(
          server,
          '/share/destinations/nonexistent-place',
        )
        assert.equal(missingRes.status, 200)
        assert.match(
          missingRes.text,
          /http-equiv="refresh" content="0;url=https:\/\/tafera\.ng\/destinations"/,
        )
        assert.match(
          missingRes.text,
          /property="og:title" content="Tafera — Discover Destinations, Group Trips &amp; Verified Local Guides"/,
        )
      },
    )
  })

  it('escapes all HTML special characters and enforces HTTPS on og:image URLs', () => {
    assert.equal(
      escapeHtml(`<script>"'&</script>`),
      '&lt;script&gt;&quot;&#39;&amp;&lt;/script&gt;',
    )
    assert.equal(
      sanitizeOgImageUrl('http://insecure.example.com/a.jpg', 'https://tafera.ng/og-preview.jpg'),
      'https://tafera.ng/og-preview.jpg',
    )
    assert.equal(
      sanitizeOgImageUrl('https://cdn.tafera.ng/photo.jpg', 'https://tafera.ng/og-preview.jpg'),
      'https://cdn.tafera.ng/photo.jpg',
    )
  })
})
