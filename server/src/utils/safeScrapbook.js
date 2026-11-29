'use strict'

const { toPublicProfile } = require('./safeUser')

// Public scrapbook journal responses use explicit allowlists. Internal
// ownership, publication state, activity timestamps and Cloudinary
// identifiers are never serialized, even when the model instance contains
// them.
const PUBLIC_SCRAPBOOK_FIELDS = Object.freeze([
  'id',
  'title',
  'description',
  'isPublic',
  'tripId',
  'createdAt',
])

const PUBLIC_SCRAPBOOK_IMAGE_FIELDS = Object.freeze([
  'id',
  'imageUrl',
  'altText',
  'caption',
  'takenAt',
  'displayOrder',
  'isCover',
])

const ALLOWED_SUMMARY_EXTRA_FIELDS = new Set([
  'coverImage',
  'imageCount',
  'author',
  'trip',
])

const toPlain = (value) => {
  if (!value || typeof value !== 'object') return null

  return typeof value.get === 'function'
    ? value.get({ plain: true })
    : value
}

const toScrapbookAuthor = (user) => {
  const source = toPlain(user)

  if (!source) return null
  if (source.status && source.status !== 'active') return null

  return toPublicProfile(source)
}

const toScrapbookTrip = (trip) => {
  const source = toPlain(trip)

  if (!source) return null

  const destinations = Array.isArray(source.destinations)
    ? source.destinations
        .map((stop) => {
          const dest = toPlain(stop?.destination || stop)
          if (!dest || !dest.name) return null
          if (dest.status && dest.status !== 'published') return null
          return {
            id: dest.id,
            name: dest.name,
            slug: dest.slug ?? null,
            state: dest.state ?? null,
            country: dest.country ?? null,
          }
        })
        .filter(Boolean)
    : []

  return {
    id: source.id,
    title: source.title,
    ...(destinations.length > 0 ? { destinations } : {}),
  }
}

const toPublicScrapbookImage = (image) => {
  const source = toPlain(image)

  if (!source) return null

  const displayOrder = Number(source.displayOrder)

  return {
    id: source.id,
    imageUrl: source.imageUrl,
    altText: source.altText ?? null,
    caption: source.caption ?? null,
    takenAt: source.takenAt,
    displayOrder: Number.isFinite(displayOrder) ? displayOrder : 0,
    isCover: Boolean(source.isCover),
  }
}

const byDisplayOrder = (left, right) => {
  const orderDifference =
    (left.displayOrder ?? 0) - (right.displayOrder ?? 0)

  if (orderDifference !== 0) return orderDifference

  return String(left.id).localeCompare(String(right.id))
}

const sortedScrapbookImages = (images) =>
  (Array.isArray(images) ? images : [])
    .map(toPublicScrapbookImage)
    .filter(Boolean)
    .sort(byDisplayOrder)

const selectCoverImage = (images) => {
  const sorted = sortedScrapbookImages(images)

  return sorted.find((image) => image.isCover) || sorted[0] || null
}

const toPublicScrapbookJournalSummary = (journal) => {
  const source = toPlain(journal)

  if (!source) return null

  const rawAuthor = source.user || source.author || null
  const imageCount =
    source.imageCount !== undefined
      ? Number(source.imageCount) || 0
      : Array.isArray(source.images)
        ? source.images.length
        : 0

  const summary = {
    id: source.id,
    title: source.title,
    description: source.description ?? null,
    isPublic: Boolean(source.isPublic),
    tripId: source.tripId ?? null,
    trip: toScrapbookTrip(source.trip),
    author: toScrapbookAuthor(rawAuthor),
    imageCount,
    coverImage: selectCoverImage(source.images),
    createdAt: source.createdAt,
  }

  // Defensive check so a future field addition cannot silently widen the
  // public payload.
  for (const field of Object.keys(summary)) {
    if (
      !PUBLIC_SCRAPBOOK_FIELDS.includes(field) &&
      !ALLOWED_SUMMARY_EXTRA_FIELDS.has(field)
    ) {
      delete summary[field]
    }
  }

  return summary
}

const toPublicScrapbookJournalDetail = (journal, viewerUserId = null) => {
  const source = toPlain(journal)

  if (!source) return null

  return {
    ...toPublicScrapbookJournalSummary(source),
    isOwner:
      viewerUserId !== null && viewerUserId !== undefined
        ? Boolean(source.userId && source.userId === viewerUserId)
        : false,
    images: sortedScrapbookImages(source.images),
  }
}

module.exports = {
  PUBLIC_SCRAPBOOK_FIELDS,
  PUBLIC_SCRAPBOOK_IMAGE_FIELDS,
  selectCoverImage,
  sortedScrapbookImages,
  toPlain,
  toPublicScrapbookImage,
  toPublicScrapbookJournalDetail,
  toPublicScrapbookJournalSummary,
  toScrapbookAuthor,
  toScrapbookTrip,
}
