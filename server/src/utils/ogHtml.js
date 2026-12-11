'use strict'

const DEFAULT_OG_TITLE =
  'Tafera — Discover Destinations, Group Trips & Verified Local Guides'
const DEFAULT_OG_DESCRIPTION =
  'Discover Nigerian destinations, curated group trips, real-time safety updates, and verified local tour guides on Tafera.'

const BUDGET_TIER_LABELS = Object.freeze({
  budget: 'Budget-friendly',
  mid_range: 'Mid-range',
  luxury: 'Luxury',
})

const MONTH_NAMES = Object.freeze([
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
])

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const normalizeBaseUrl = (clientUrl, fallback = 'http://localhost:5173') =>
  String(clientUrl || fallback).trim().replace(/\/+$/, '')

const isSafeHttpUrl = (value, { requireHttps = false } = {}) => {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || /[\s"'<>]/.test(trimmed)) return false
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:') return true
    if (parsed.protocol === 'http:') {
      if (!requireHttps) return true
      return (
        parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1'
      )
    }
    return false
  } catch {
    return false
  }
}

const sanitizeOgImageUrl = (value, fallbackUrl = '') => {
  if (isSafeHttpUrl(value, { requireHttps: true })) {
    return value.trim()
  }
  if (isSafeHttpUrl(fallbackUrl, { requireHttps: true })) {
    return fallbackUrl.trim()
  }
  return ''
}

const truncateOgText = (value, maxLength = 160) => {
  const cleaned = String(value || '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''
  if (cleaned.length <= maxLength) return cleaned
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`
}

const parseIsoDateParts = (value) => {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  if (monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) return null
  return { year, month: MONTH_NAMES[monthIndex], day }
}

const formatTripDateRange = (startDate, endDate) => {
  const start = parseIsoDateParts(startDate)
  const end = parseIsoDateParts(endDate)
  if (!start && !end) return ''
  if (start && !end) return `${start.month} ${start.day}, ${start.year}`
  if (!start && end) return `${end.month} ${end.day}, ${end.year}`
  if (start.year === end.year && start.month === end.month && start.day === end.day) {
    return `${start.month} ${start.day}, ${start.year}`
  }
  if (start.year === end.year) {
    return `${start.month} ${start.day} – ${end.month} ${end.day}, ${end.year}`
  }
  return `${start.month} ${start.day}, ${start.year} – ${end.month} ${end.day}, ${end.year}`
}

const formatBudgetSummary = (amount, currency = 'NGN') => {
  if (amount === null || amount === undefined || amount === '') return ''
  const numeric = Number(amount)
  if (!Number.isFinite(numeric) || numeric <= 0) return ''
  const formatted = Math.round(numeric).toLocaleString('en-US')
  const code = String(currency || 'NGN').toUpperCase()
  if (code === 'NGN') return `Est. ₦${formatted}`
  if (code === 'USD') return `Est. $${formatted}`
  return `Est. ${code} ${formatted}`
}

const extractTripDestinationInfo = (trip) => {
  const stops = Array.isArray(trip?.stops) ? trip.stops : []
  const directDestinations = Array.isArray(trip?.destinations)
    ? trip.destinations
    : []

  const candidates = [
    ...stops.map((stop) => stop?.destination || stop).filter(Boolean),
    ...directDestinations.filter(Boolean),
  ]

  let locationLabel = ''
  let imageUrl = ''

  for (const dest of candidates) {
    if (!locationLabel) {
      locationLabel = [dest.name, dest.state].filter(Boolean).join(', ')
    }
    if (!imageUrl) {
      const candidateImage =
        dest.coverImage?.imageUrl ||
        dest.images?.[0]?.imageUrl ||
        dest.imageUrl ||
        ''
      if (isSafeHttpUrl(candidateImage, { requireHttps: true })) {
        imageUrl = candidateImage.trim()
      }
    }
    if (locationLabel && imageUrl) break
  }

  return { locationLabel, imageUrl }
}

const formatTripOgCopy = (trip, fallbackImage = '') => {
  const cleanTitle = String(trip?.title || 'Group Trip').replace(/\s+/g, ' ').trim()
  const title =
    trip?.tripType === 'group'
      ? `${cleanTitle} — Group Trip on Tafera`
      : `${cleanTitle} — Trip on Tafera`

  const { locationLabel, imageUrl } = extractTripDestinationInfo(trip)
  const dateLabel = formatTripDateRange(trip?.startDate, trip?.endDate)
  const budgetLabel = formatBudgetSummary(
    trip?.estimatedBudget,
    trip?.budgetCurrency,
  )

  let spotsLabel = ''
  if (
    trip?.spotsRemaining !== null &&
    trip?.spotsRemaining !== undefined &&
    Number.isFinite(Number(trip.spotsRemaining))
  ) {
    const remaining = Math.max(0, Number(trip.spotsRemaining))
    spotsLabel =
      remaining === 0
        ? 'Waitlist open'
        : remaining === 1
          ? '1 spot left'
          : `${remaining} spots left`
  } else if (
    trip?.maxParticipants !== null &&
    trip?.maxParticipants !== undefined &&
    Number.isFinite(Number(trip.maxParticipants))
  ) {
    spotsLabel = `Up to ${Number(trip.maxParticipants)} travellers`
  }

  const metaParts = [dateLabel, locationLabel, budgetLabel, spotsLabel].filter(
    Boolean,
  )
  const teaser = String(trip?.description || '').replace(/\s+/g, ' ').trim()
  const combined =
    metaParts.length > 0 && teaser
      ? `${metaParts.join(' · ')} — ${teaser}`
      : metaParts.length > 0
        ? metaParts.join(' · ')
        : teaser || 'Join this curated group trip on Tafera.'

  const directCover =
    trip?.coverImage?.imageUrl ||
    (typeof trip?.coverImage === 'string' ? trip.coverImage : '')

  const image = sanitizeOgImageUrl(directCover || imageUrl, fallbackImage)

  return {
    title,
    description: truncateOgText(combined, 160),
    image,
  }
}

const formatDestinationOgCopy = (destination, fallbackImage = '') => {
  const cleanName = String(destination?.name || 'Destination')
    .replace(/\s+/g, ' ')
    .trim()
  const cleanState = String(destination?.state || '').replace(/\s+/g, ' ').trim()
  const cleanCountry = String(destination?.country || '')
    .replace(/\s+/g, ' ')
    .trim()

  const title = cleanState
    ? `${cleanName}, ${cleanState} — Tafera`
    : cleanCountry
      ? `${cleanName}, ${cleanCountry} — Tafera`
      : `${cleanName} — Tafera`

  const locationLabel =
    String(destination?.location || '').replace(/\s+/g, ' ').trim() ||
    [cleanState, cleanCountry].filter(Boolean).join(', ')
  const tierLabel = BUDGET_TIER_LABELS[destination?.budgetTier] || ''
  const metaPrefix = [locationLabel, tierLabel].filter(Boolean).join(' · ')
  const teaser = String(destination?.description || '')
    .replace(/\s+/g, ' ')
    .trim()

  const combined =
    metaPrefix && teaser
      ? `${metaPrefix} — ${teaser}`
      : teaser || metaPrefix || `Explore ${cleanName} on Tafera.`

  const primaryPhoto =
    destination?.coverImage?.imageUrl ||
    destination?.images?.[0]?.imageUrl ||
    ''
  const image = sanitizeOgImageUrl(primaryPhoto, fallbackImage)

  return {
    title,
    description: truncateOgText(combined, 160),
    image,
  }
}

const buildOgPageHtml = ({
  title,
  description,
  image,
  url,
  type = 'website',
  twitterCard = 'summary_large_image',
  redirectUrl = null,
  nonce = '',
  heading,
  bodyText,
  ctaLabel = 'Continue to Tafera',
}) => {
  const escapedTitle = escapeHtml(title || DEFAULT_OG_TITLE)
  const escapedDescription = escapeHtml(description || DEFAULT_OG_DESCRIPTION)
  const escapedUrl = escapeHtml(url || '')
  const escapedImage = isSafeHttpUrl(image, { requireHttps: true })
    ? escapeHtml(image.trim())
    : ''
  const escapedType = escapeHtml(type)
  const escapedCard = escapeHtml(twitterCard)
  const escapedHeading = escapeHtml(heading || title || 'Tafera')
  const escapedBody = escapeHtml(
    bodyText || description || DEFAULT_OG_DESCRIPTION,
  )
  const escapedCta = escapeHtml(ctaLabel)
  const safeRedirect = isSafeHttpUrl(redirectUrl) ? redirectUrl.trim() : null
  const escapedRedirect = safeRedirect ? escapeHtml(safeRedirect) : ''
  const safeJsRedirect = safeRedirect
    ? JSON.stringify(safeRedirect).replace(/</g, '\\u003c')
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
    escapedImage
      ? `<meta name="twitter:image" content="${escapedImage}" />`
      : '',
    escapedRedirect
      ? `<meta http-equiv="refresh" content="0;url=${escapedRedirect}" />`
      : '',
    '</head>',
    '<body style="font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, sans-serif; margin: 0; padding: 32px 16px; background: #FAF8F3; color: #14362B;">',
    '<main style="max-width: 560px; margin: 48px auto; background: #FFFFFF; border: 1px solid #E8E4DA; border-radius: 24px; padding: 32px;">',
    '<p style="margin: 0 0 10px 0; font-size: 12px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #14362B;">Tafera</p>',
    `<h1 style="margin: 0 0 12px 0; font-size: 22px; line-height: 1.3; color: #14362B;">${escapedHeading}</h1>`,
    `<p style="margin: 0 0 22px 0; font-size: 15px; line-height: 1.6; color: #4A5550;">${escapedBody}</p>`,
    escapedRedirect
      ? `<p style="margin: 0;"><a href="${escapedRedirect}" style="display: inline-block; background: #F26744; color: #FFFFFF; text-decoration: none; font-weight: 600; font-size: 14px; padding: 11px 22px; border-radius: 9999px;">${escapedCta}</a></p>`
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

module.exports = {
  DEFAULT_OG_TITLE,
  DEFAULT_OG_DESCRIPTION,
  escapeHtml,
  normalizeBaseUrl,
  isSafeHttpUrl,
  sanitizeOgImageUrl,
  truncateOgText,
  formatTripDateRange,
  formatBudgetSummary,
  formatTripOgCopy,
  formatDestinationOgCopy,
  buildOgPageHtml,
}
