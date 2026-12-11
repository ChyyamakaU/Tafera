const GOOGLE_MAPS_SEARCH_BASE = 'https://www.google.com/maps/search/?api=1&query='

const cleanText = (value) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''

const toFiniteCoord = (value, min, max) => {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    typeof value === 'boolean'
  ) {
    return null
  }
  const num = Number(value)
  if (!Number.isFinite(num) || num < min || num > max) return null
  return num
}

const normalizeDedupKey = (value) =>
  cleanText(value)
    .toLowerCase()
    .replace(/\s+state$/i, '')
    .trim()

const deduplicateQueryParts = (rawParts) => {
  const seen = new Set()
  const result = []

  for (const raw of rawParts) {
    const cleaned = cleanText(raw)
    if (!cleaned) continue

    const segments = cleaned
      .split(',')
      .map((segment) => cleanText(segment))
      .filter(Boolean)

    for (const segment of segments) {
      const key = normalizeDedupKey(segment)
      if (!key || seen.has(key)) continue
      seen.add(key)
      result.push(segment)
    }
  }

  return result
}

/**
 * Builds a zero-cost Google Maps search URL for a destination or trip stop.
 * Uses exact coordinates when valid finite latitude/longitude are provided;
 * otherwise builds a clean deduplicated text query from [name, location, state, country].
 */
export function buildGoogleMapsUrl({
  name,
  location,
  state,
  country,
  latitude,
  longitude,
} = {}) {
  const lat = toFiniteCoord(latitude, -90, 90)
  const lng = toFiniteCoord(longitude, -180, 180)
  if (lat !== null && lng !== null) {
    return `${GOOGLE_MAPS_SEARCH_BASE}${encodeURIComponent(`${lat},${lng}`)}`
  }

  const parts = deduplicateQueryParts([name, location, state, country])
  if (parts.length === 0) return null

  return `${GOOGLE_MAPS_SEARCH_BASE}${encodeURIComponent(parts.join(', '))}`
}

/**
 * Builds a Google Maps search URL for an approved group trip meeting point,
 * enriched with available trip location/state/country context without duplicating
 * terms already present in the meeting point text.
 */
export function buildMeetingPointMapsUrl(meetingPoint, context = {}) {
  const cleanedMeetingPoint = cleanText(meetingPoint)
  if (!cleanedMeetingPoint) return null

  const lowerMeetingPoint = cleanedMeetingPoint.toLowerCase()
  const extraParts = [context?.location, context?.state, context?.country].filter(
    (part) => {
      const cleaned = cleanText(part)
      if (!cleaned) return false
      const key = normalizeDedupKey(cleaned)
      return key && !lowerMeetingPoint.includes(key)
    },
  )

  const parts = deduplicateQueryParts([cleanedMeetingPoint, ...extraParts])
  if (parts.length === 0) return null

  return `${GOOGLE_MAPS_SEARCH_BASE}${encodeURIComponent(parts.join(', '))}`
}
