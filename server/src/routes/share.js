'use strict'

const crypto = require('node:crypto')
const express = require('express')
const env = require('../config/env')
const { createPostService } = require('../services/postService')
const { createProfileService } = require('../services/profileService')
const { parsePostId, parseUserId } = require('../validators/social')
const { escapeHtml } = require('../services/emailService')

const DEFAULT_OG_TITLE = 'Tafera — Travel Stories & Verified Guides across Nigeria'
const DEFAULT_OG_DESCRIPTION =
  'Discover travel stories, real-time safety updates, group trips, and verified tour guides on Tafera.'

const normalizeBaseUrl = (clientUrl) =>
  String(clientUrl || env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '')

const isSafeHttpUrl = (value) => {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  return /^https?:\/\/[^\s"'<>]+$/i.test(trimmed)
}

const truncateOgText = (value, maxLength = 180) => {
  const cleaned = String(value || '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''
  if (cleaned.length <= maxLength) return cleaned
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`
}

const buildOgPageHtml = ({
  title,
  description,
  image,
  url,
  type = 'website',
  twitterCard = 'summary',
  redirectUrl = null,
  nonce = '',
  heading,
  bodyText,
  ctaLabel = 'Continue to Tafera',
}) => {
  const escapedTitle = escapeHtml(title || DEFAULT_OG_TITLE)
  const escapedDescription = escapeHtml(description || DEFAULT_OG_DESCRIPTION)
  const escapedUrl = escapeHtml(url || '')
  const escapedImage = isSafeHttpUrl(image) ? escapeHtml(image.trim()) : ''
  const escapedType = escapeHtml(type)
  const escapedCard = escapeHtml(twitterCard)
  const escapedHeading = escapeHtml(heading || title || 'Tafera')
  const escapedBody = escapeHtml(bodyText || description || DEFAULT_OG_DESCRIPTION)
  const escapedCta = escapeHtml(ctaLabel)
  const escapedRedirect = redirectUrl ? escapeHtml(redirectUrl) : ''
  const safeJsRedirect = redirectUrl
    ? JSON.stringify(redirectUrl).replace(/</g, '\\u003c')
    : null

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${escapedTitle}</title>`,
    `<meta name="description" content="${escapedDescription}" />`,
    '<meta property="og:site_name" content="Tafera" />',
    `<meta property="og:type" content="${escapedType}" />`,
    `<meta property="og:title" content="${escapedTitle}" />`,
    `<meta property="og:description" content="${escapedDescription}" />`,
    escapedUrl ? `<meta property="og:url" content="${escapedUrl}" />` : '',
    escapedImage ? `<meta property="og:image" content="${escapedImage}" />` : '',
    `<meta name="twitter:card" content="${escapedCard}" />`,
    `<meta name="twitter:title" content="${escapedTitle}" />`,
    `<meta name="twitter:description" content="${escapedDescription}" />`,
    escapedImage ? `<meta name="twitter:image" content="${escapedImage}" />` : '',
    escapedRedirect
      ? `<meta http-equiv="refresh" content="0;url=${escapedRedirect}" />`
      : '',
    '</head>',
    '<body style="font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, sans-serif; margin: 0; padding: 32px 16px; background: #fafaf9; color: #1c1917;">',
    '<main style="max-width: 540px; margin: 48px auto; background: #ffffff; border: 1px solid #e7e5e4; border-radius: 14px; padding: 28px;">',
    '<p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #0f766e;">Tafera</p>',
    `<h1 style="margin: 0 0 12px 0; font-size: 20px; line-height: 1.35;">${escapedHeading}</h1>`,
    `<p style="margin: 0 0 20px 0; font-size: 14px; line-height: 1.6; color: #57534e;">${escapedBody}</p>`,
    escapedRedirect
      ? `<p style="margin: 0;"><a href="${escapedRedirect}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 18px; border-radius: 8px;">${escapedCta}</a></p>`
      : '',
    '</main>',
    safeJsRedirect
      ? `<script nonce="${escapeHtml(nonce)}">window.location.replace(${safeJsRedirect});</script>`
      : '',
    '</body>',
    '</html>',
  ]
    .filter(Boolean)
    .join('\n')
}

const sendShareHtml = (res, statusCode, html, { nonce, cacheable = false } = {}) => {
  res
    .status(statusCode)
    .set('Content-Type', 'text/html; charset=utf-8')
    .set('Cache-Control', cacheable ? 'public, max-age=300' : 'no-store')
    .set(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src https: http:; base-uri 'none'; frame-ancestors 'none'`,
    )
    .send(html)
}

const createShareRouter = ({
  postService,
  profileService,
  clientUrl = env.CLIENT_URL,
} = {}) => {
  const posts = postService || createPostService()
  const profiles = profileService || createProfileService()
  const baseUrl = normalizeBaseUrl(clientUrl)
  const defaultImage = `${baseUrl}/hero%20tafera.jpeg`

  const sendNotFoundFallback = (res, kind) => {
    const nonce = crypto.randomBytes(16).toString('base64')
    const html = buildOgPageHtml({
      title: 'Content unavailable — Tafera',
      description: DEFAULT_OG_DESCRIPTION,
      image: defaultImage,
      url: baseUrl,
      type: 'website',
      twitterCard: 'summary',
      redirectUrl: null,
      nonce,
      heading:
        kind === 'user' ? 'Traveller profile not found' : 'Travel story not found',
      bodyText:
        'This link may have been removed or is no longer available on Tafera.',
    })
    return sendShareHtml(res, 404, html, { nonce, cacheable: false })
  }

  const router = express.Router()

  router.get('/posts/:postId', async (req, res) => {
    let postId
    try {
      ;({ postId } = parsePostId(req.params))
    } catch {
      return sendNotFoundFallback(res, 'post')
    }

    try {
      const post = await posts.getPost(postId, null)
      const authorName = post.author?.fullName || 'A Tafera traveller'
      const locationLabel = post.location || post.destination?.name || ''
      const title = locationLabel
        ? `${authorName} in ${locationLabel} — Tafera`
        : `${authorName} on Tafera`
      const description =
        truncateOgText(post.content, 180) ||
        `Read ${authorName}'s travel story on Tafera.`
      const primaryPhoto =
        post.images?.[0]?.imageUrl ||
        post.destination?.images?.[0]?.imageUrl ||
        null
      const image = isSafeHttpUrl(primaryPhoto)
        ? primaryPhoto
        : isSafeHttpUrl(post.author?.profileImage)
          ? post.author.profileImage
          : defaultImage
      const targetUrl = `${baseUrl}/posts/${encodeURIComponent(post.id)}`
      const nonce = crypto.randomBytes(16).toString('base64')

      const html = buildOgPageHtml({
        title,
        description,
        image,
        url: targetUrl,
        type: 'article',
        twitterCard: isSafeHttpUrl(primaryPhoto) ? 'summary_large_image' : 'summary',
        redirectUrl: targetUrl,
        nonce,
        heading: title,
        bodyText: description,
        ctaLabel: 'Open story on Tafera',
      })

      return sendShareHtml(res, 200, html, { nonce, cacheable: true })
    } catch {
      return sendNotFoundFallback(res, 'post')
    }
  })

  router.get('/users/:userId', async (req, res) => {
    let userId
    try {
      ;({ userId } = parseUserId(req.params))
    } catch {
      return sendNotFoundFallback(res, 'user')
    }

    try {
      const profile = await profiles.getPublicProfile(userId, null)
      const fullName = profile.fullName || 'Tafera traveller'
      const handle = profile.username ? ` (@${profile.username})` : ''
      const title = `${fullName}${handle} on Tafera`
      const locationText = [profile.city, profile.state]
        .filter(Boolean)
        .join(', ')
      const description =
        truncateOgText(profile.bio, 180) ||
        (locationText
          ? `Explore travel stories from ${fullName} (${locationText}) on Tafera.`
          : `Explore travel stories and journeys from ${fullName} on Tafera.`)
      const image = isSafeHttpUrl(profile.profileImage)
        ? profile.profileImage
        : defaultImage
      const targetUrl = `${baseUrl}/users/${encodeURIComponent(profile.id)}`
      const nonce = crypto.randomBytes(16).toString('base64')

      const html = buildOgPageHtml({
        title,
        description,
        image,
        url: targetUrl,
        type: 'profile',
        twitterCard: 'summary',
        redirectUrl: targetUrl,
        nonce,
        heading: title,
        bodyText: description,
        ctaLabel: 'View profile on Tafera',
      })

      return sendShareHtml(res, 200, html, { nonce, cacheable: true })
    } catch {
      return sendNotFoundFallback(res, 'user')
    }
  })

  return router
}

const shareRouter = createShareRouter()

module.exports = shareRouter
module.exports.createShareRouter = createShareRouter
module.exports.DEFAULT_OG_TITLE = DEFAULT_OG_TITLE
module.exports.DEFAULT_OG_DESCRIPTION = DEFAULT_OG_DESCRIPTION
