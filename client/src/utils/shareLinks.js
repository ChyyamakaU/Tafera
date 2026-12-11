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

export function resolveCanonicalShareUrl(rawUrl, originOverride) {
  const origin =
    originOverride ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : '')

  if (!rawUrl) {
    return typeof window !== 'undefined' && window.location?.href
      ? window.location.href
      : ''
  }

  if (/^https?:\/\//i.test(rawUrl)) {
    return rawUrl.trim()
  }

  if (origin) {
    try {
      return new URL(rawUrl, origin).toString()
    } catch {
      return rawUrl
    }
  }

  return rawUrl
}

const parseIsoDateParts = (value) => {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (!match) return null
  const monthIndex = Number(match[2]) - 1
  if (monthIndex < 0 || monthIndex > 11) return null
  return {
    year: Number(match[1]),
    month: MONTH_NAMES[monthIndex],
    day: Number(match[3]),
  }
}

export function formatShareDateRange(startDate, endDate) {
  const start = parseIsoDateParts(startDate)
  const end = parseIsoDateParts(endDate)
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

export function formatShareBudget(amount, currency = 'NGN') {
  if (amount === null || amount === undefined || amount === '') return ''
  const num = Number(amount)
  if (!Number.isFinite(num) || num <= 0) return ''
  const formatted = Math.round(num).toLocaleString('en-US')
  const code = String(currency || 'NGN').toUpperCase()
  if (code === 'NGN') return `Est. ₦${formatted}`
  if (code === 'USD') return `Est. $${formatted}`
  return `Est. ${code} ${formatted}`
}

const truncateTeaser = (value, maxLength = 110) => {
  const cleaned = String(value || '').replace(/\s+/g, ' ').trim()
  if (!cleaned) return ''
  if (cleaned.length <= maxLength) return cleaned
  return `${cleaned.slice(0, maxLength - 1).trimEnd()}…`
}

/**
 * Builds public-only share text for a Trip. Explicitly ignores private
 * coordination details (whatsappGroupLink, meetingPoint).
 */
export function buildTripShareSummary(trip) {
  const title = String(trip?.title || 'Group Trip').replace(/\s+/g, ' ').trim()
  const dates = formatShareDateRange(trip?.startDate, trip?.endDate)
  const budget = formatShareBudget(trip?.estimatedBudget, trip?.budgetCurrency)

  let spots = ''
  if (
    trip?.spotsRemaining !== null &&
    trip?.spotsRemaining !== undefined &&
    Number.isFinite(Number(trip.spotsRemaining))
  ) {
    const remaining = Math.max(0, Number(trip.spotsRemaining))
    spots =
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
    spots = `Up to ${Number(trip.maxParticipants)} travellers`
  }

  const meta = [dates, budget, spots].filter(Boolean).join(' · ')
  const prefix =
    trip?.tripType === 'group'
      ? `Join "${title}" on Tafera!`
      : `Check out "${title}" on Tafera!`

  return meta ? `${prefix} ${meta}` : prefix
}

export function buildTripShareText(trip, canonicalUrl) {
  const summary = buildTripShareSummary(trip)
  const url = String(canonicalUrl || '').trim()
  return url ? `${summary}\n${url}` : summary
}

/**
 * Builds public share text for a Destination.
 */
export function buildDestinationShareSummary(destination) {
  const name = String(destination?.name || 'Destination')
    .replace(/\s+/g, ' ')
    .trim()
  const place =
    String(destination?.location || '').replace(/\s+/g, ' ').trim() ||
    [destination?.state, destination?.country].filter(Boolean).join(', ')
  const header = place
    ? `Explore ${name} (${place}) on Tafera`
    : `Explore ${name} on Tafera`
  const teaser = truncateTeaser(destination?.description, 100)
  return teaser ? `${header} — ${teaser}` : header
}

export function buildDestinationShareText(destination, canonicalUrl) {
  const summary = buildDestinationShareSummary(destination)
  const url = String(canonicalUrl || '').trim()
  return url ? `${summary}\n${url}` : summary
}

export function buildWhatsAppShareUrl(text) {
  return `https://wa.me/?text=${encodeURIComponent(String(text || '').trim())}`
}

export function buildXShareUrl({ text = '', url = '' } = {}) {
  const params = new URLSearchParams()
  if (String(text).trim()) params.set('text', String(text).trim())
  if (String(url).trim()) params.set('url', String(url).trim())
  return `https://twitter.com/intent/tweet?${params.toString()}`
}
