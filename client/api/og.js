const DEFAULT_API_ORIGIN = 'https://ttafera-api.onrender.com'
const DEFAULT_TITLE =
  'Tafera — Discover Destinations, Group Trips & Verified Local Guides'
const DEFAULT_DESCRIPTION =
  'Discover Nigerian destinations, curated group trips, real-time safety updates, and verified local tour guides on Tafera.'
const FETCH_TIMEOUT_MS = 4500

const BUDGET_TIER_LABELS = {
  budget: 'Budget-friendly',
  mid_range: 'Mid-range',
  luxury: 'Luxury',
}

const MONTH_NAMES = [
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
]

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const isSafeHttpsUrl = (value) => {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (!trimmed || /[\s"'<>]/.test(trimmed)) return false
  try {
    const parsed = new URL(trimmed)
    return (
      parsed.protocol === 'https:' ||
      (parsed.protocol === 'http:' &&
        (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))
    )
  } catch {
    return false
  }
}

const truncate = (value, maxLength = 160) => {
  const cleaned = String(value || '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''
  if (cleaned.length <= maxLength) return cleaned
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`
}

const resolveApiOrigin = () => {
  const raw =
    process.env.API_URL || process.env.VITE_API_URL || DEFAULT_API_ORIGIN
  const trimmed = String(raw || DEFAULT_API_ORIGIN).trim().replace(/\/+$/, '')
  return trimmed.replace(/\/api$/i, '') || DEFAULT_API_ORIGIN
}

const resolveSiteOrigin = (req) => {
  const proto = String(req.headers['x-forwarded-proto'] || 'https')
    .split(',')[0]
    .trim()
  const host = String(
    req.headers['x-forwarded-host'] || req.headers.host || '',
  )
    .split(',')[0]
    .trim()
  if (host && /^[a-z0-9.-]+(?::\d+)?$/i.test(host)) {
    return `${proto === 'http' ? 'http' : 'https'}://${host}`
  }
  return 'https://tafera.vercel.app'
}

const parseDateParts = (value) => {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (!match) return null
  const monthIdx = Number(match[2]) - 1
  if (monthIdx < 0 || monthIdx > 11) return null
  return {
    year: Number(match[1]),
    month: MONTH_NAMES[monthIdx],
    day: Number(match[3]),
  }
}

const formatDateRange = (startDate, endDate) => {
  const start = parseDateParts(startDate)
  const end = parseDateParts(endDate)
  if (!start && !end) return ''
  if (start && !end) return `${start.month} ${start.day}, ${start.year}`
  if (!start && end) return `${end.month} ${end.day}, ${end.year}`
  if (start.year === end.year && start.month === end.month && start.day === end.day) {
    return `${start.month} ${start.day}, ${start.year}`
  }
  if (start.year === end.year) {
    return `${start.month} ${start.day} – ${end.month} ${end.day}, ${start.year}`
  }
  return `${start.month} ${start.day}, ${start.year} – ${end.month} ${end.day}, ${end.year}`
}

const formatBudget = (amount, currency = 'NGN') => {
  if (amount === null || amount === undefined || amount === '') return ''
  const num = Number(amount)
  if (!Number.isFinite(num) || num <= 0) return ''
  const formatted = Math.round(num).toLocaleString('en-US')
  const code = String(currency || 'NGN').toUpperCase()
  if (code === 'NGN') return `Est. ₦${formatted}`
  if (code === 'USD') return `Est. $${formatted}`
  return `Est. ${code} ${formatted}`
}

const fetchJsonWithTimeout = async (url) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) return null
    return await response.json()
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

const renderHtml = ({ title, description, image, url }) => {
  const safeTitle = escapeHtml(title || DEFAULT_TITLE)
  const safeDescription = escapeHtml(description || DEFAULT_DESCRIPTION)
  const safeUrl = escapeHtml(url || '')
  const safeImage = isSafeHttpsUrl(image) ? escapeHtml(image.trim()) : ''

  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8" />',
    '<meta name="viewport" content="width=device-width, initial-scale=1" />',
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDescription}" />`,
    '<meta property="og:site_name" content="Tafera" />',
    '<meta property="og:type" content="website" />',
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDescription}" />`,
    safeUrl ? `<meta property="og:url" content="${safeUrl}" />` : '',
    safeImage ? `<meta property="og:image" content="${safeImage}" />` : '',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDescription}" />`,
    safeImage ? `<meta name="twitter:image" content="${safeImage}" />` : '',
    '</head>',
    '<body style="font-family: -apple-system, BlinkMacSystemFont, \'Segoe UI\', Roboto, sans-serif; margin: 0; padding: 32px 16px; background: #FAF8F3; color: #14362B;">',
    '<main style="max-width: 560px; margin: 48px auto; background: #FFFFFF; border: 1px solid #E8E4DA; border-radius: 24px; padding: 32px;">',
    '<p style="margin: 0 0 10px 0; font-size: 12px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #14362B;">Tafera</p>',
    `<h1 style="margin: 0 0 12px 0; font-size: 22px; line-height: 1.3; color: #14362B;">${safeTitle}</h1>`,
    `<p style="margin: 0 0 22px 0; font-size: 15px; line-height: 1.6; color: #4A5550;">${safeDescription}</p>`,
    safeUrl
      ? `<p style="margin: 0;"><a href="${safeUrl}" style="display: inline-block; background: #F26744; color: #FFFFFF; text-decoration: none; font-weight: 600; font-size: 14px; padding: 11px 22px; border-radius: 9999px;">Open on Tafera</a></p>`
      : '',
    '</main>',
    '</body>',
    '</html>',
  ]
    .filter(Boolean)
    .join('\n')
}

export default async function handler(req, res) {
  const siteOrigin = resolveSiteOrigin(req)
  const defaultImage = `${siteOrigin}/og-preview.jpg`
  const apiOrigin = resolveApiOrigin()

  const type = String(req.query?.type || '').trim().toLowerCase()
  const rawId = String(req.query?.id || '').trim()

  let meta = {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    image: defaultImage,
    url: siteOrigin,
  }
  let cacheable = false

  if (type === 'trip' && /^[0-9a-f-]{36}$/i.test(rawId)) {
    const payload = await fetchJsonWithTimeout(
      `${apiOrigin}/api/trips/${encodeURIComponent(rawId)}`,
    )
    const trip = payload?.data?.trip
    const isPublicGroupTrip =
      trip &&
      trip.tripType === 'group' &&
      (trip.status === 'published' || trip.status === 'completed')

    if (isPublicGroupTrip) {
      // Strictly read public fields only — never whatsappGroupLink or meetingPoint.
      const stops = Array.isArray(trip.stops) ? trip.stops : []
      const firstStopDest = stops.find((s) => s?.destination)?.destination || null
      const locationLabel = firstStopDest
        ? [firstStopDest.name, firstStopDest.state].filter(Boolean).join(', ')
        : ''
      const stopImage = stops
        .map(
          (s) =>
            s?.destination?.coverImage?.imageUrl ||
            s?.destination?.images?.[0]?.imageUrl ||
            '',
        )
        .find((img) => isSafeHttpsUrl(img))

      const dateLabel = formatDateRange(trip.startDate, trip.endDate)
      const budgetLabel = formatBudget(trip.estimatedBudget, trip.budgetCurrency)
      const spotsLabel =
        trip.spotsRemaining !== undefined && trip.spotsRemaining !== null
          ? Number(trip.spotsRemaining) === 0
            ? 'Waitlist open'
            : `${Number(trip.spotsRemaining)} spots left`
          : trip.maxParticipants
            ? `Up to ${Number(trip.maxParticipants)} travellers`
            : ''

      const metaParts = [dateLabel, locationLabel, budgetLabel, spotsLabel].filter(
        Boolean,
      )
      const teaser = String(trip.description || '').replace(/\s+/g, ' ').trim()
      const description = truncate(
        metaParts.length > 0 && teaser
          ? `${metaParts.join(' · ')} — ${teaser}`
          : metaParts.join(' · ') || teaser || DEFAULT_DESCRIPTION,
        160,
      )

      meta = {
        title: `${String(trip.title || 'Group Trip').trim()} — Group Trip on Tafera`,
        description,
        image: stopImage || defaultImage,
        url: `${siteOrigin}/trips/${encodeURIComponent(trip.id)}`,
      }
      cacheable = true
    } else {
      meta.url = `${siteOrigin}/group-travel`
    }
  } else if (type === 'destination' && /^[a-z0-9-]{1,255}$/i.test(rawId)) {
    const payload = await fetchJsonWithTimeout(
      `${apiOrigin}/api/destinations/${encodeURIComponent(rawId)}`,
    )
    const dest = payload?.data?.destination
    if (dest) {
      const title = dest.state
        ? `${dest.name}, ${dest.state} — Tafera`
        : dest.country
          ? `${dest.name}, ${dest.country} — Tafera`
          : `${dest.name} — Tafera`
      const locationLabel =
        dest.location || [dest.state, dest.country].filter(Boolean).join(', ')
      const tierLabel = BUDGET_TIER_LABELS[dest.budgetTier] || ''
      const prefix = [locationLabel, tierLabel].filter(Boolean).join(' · ')
      const teaser = String(dest.description || '').replace(/\s+/g, ' ').trim()
      const description = truncate(
        prefix && teaser ? `${prefix} — ${teaser}` : teaser || prefix || DEFAULT_DESCRIPTION,
        160,
      )
      const destImage =
        dest.coverImage?.imageUrl || dest.images?.[0]?.imageUrl || ''

      meta = {
        title,
        description,
        image: isSafeHttpsUrl(destImage) ? destImage.trim() : defaultImage,
        url: `${siteOrigin}/destinations/${encodeURIComponent(dest.slug || rawId)}`,
      }
      cacheable = true
    } else {
      meta.url = `${siteOrigin}/destinations`
    }
  }

  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader(
    'Cache-Control',
    cacheable
      ? 'public, s-maxage=300, stale-while-revalidate=600'
      : 'no-store',
  )
  res.status(200).send(renderHtml(meta))
}
