'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')
const {
  getStateCapitalMismatch,
  isNigeriaCountry,
  normalizeStateName,
} = require('../constants/nigeriaStates')

const SEARCH_MAX_LENGTH = 100
const LOCATION_FILTER_MAX_LENGTH = 100
const IDENTIFIER_MAX_LENGTH = 255
const DEFAULT_PAGE = 1
const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50
const MAX_PAGE = 1_000_000

const SORT_FIELDS = Object.freeze([
  'featured',
  'name',
  'country',
  'createdAt',
])
const SORT_ORDERS = Object.freeze(['asc', 'desc'])
const DEFAULT_ORDER = Object.freeze({
  featured: 'desc',
  name: 'asc',
  country: 'asc',
  createdAt: 'desc',
})

const MAX_IMAGE_FILE_SIZE = 5 * 1024 * 1024
const MAX_IMAGES_PER_DESTINATION = 10
const SUPPORTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const BEST_SEASON_MAX_LENGTH = 120
const BUDGET_TIERS = Object.freeze(['budget', 'mid_range', 'luxury'])
const ROAD_ACCESS_OPTIONS = Object.freeze([
  'paved_easy',
  'moderate_drive',
  '4x4_recommended',
  'boat_or_flight',
])

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

const emptyToUndefined = (value) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

const uuidSchema = (label) =>
  z
    .string({ message: `${label} must be a string.` })
    .trim()
    .regex(UUID_PATTERN, `Enter a valid ${label.toLowerCase()}.`)
    .transform((value) => value.toLowerCase())

const optionalText = (maxLength, label) =>
  z.preprocess(
    emptyToUndefined,
    z
      .string({ message: `${label} must be a string.` })
      .trim()
      .min(1, `${label} must not be empty.`)
      .max(
        maxLength,
        `${label} must be at most ${maxLength} characters long.`,
      )
      .optional(),
  )

const imageAltTextSchema = z
  .string({ message: 'Alt text must be a string.' })
  .trim()
  .min(1, 'Alt text must not be empty.')
  .max(255, 'Alt text must be at most 255 characters long.')
  .optional()

const imageCaptionSchema = z
  .preprocess(
    emptyToUndefined,
    z.string({ message: 'Caption must be a string.' })
      .trim()
      .min(1, 'Caption must not be empty.')
      .max(500, 'Caption must be at most 500 characters long.')
      .optional(),
  )

const booleanFromForm = (value) => {
  if (value === undefined || value === '') return undefined
  if (value === true || value === 'true') return true
  if (value === false || value === 'false') return false
  return value
}

const isCoverSchema = z
  .preprocess(booleanFromForm, z.boolean({ message: 'isCover must be true or false.' }))
  .optional()

const displayOrderSchema = z
  .number({ message: 'Display order must be a number.' })
  .int('Display order must be an integer.')
  .min(1, 'Display order must be at least 1.')
  .optional()

const imageIdSchema = z
  .string({ message: 'Image ID must be a string.' })
  .trim()
  .regex(UUID_PATTERN, 'Enter a valid image ID.')
  .transform((value) => value.toLowerCase())

const imageIdParamsSchema = z.object({
  imageId: imageIdSchema,
})

const destinationIdParamsSchema = z.object({
  destinationId: uuidSchema('Destination ID'),
})

const createImageSchema = z.object({
  altText: imageAltTextSchema,
  caption: imageCaptionSchema,
  isCover: isCoverSchema,
})

const updateImageSchema = z.object({
  altText: imageAltTextSchema,
  displayOrder: displayOrderSchema,
  isCover: isCoverSchema,
}).superRefine((data, ctx) => {
  if (
    data.altText === undefined &&
    data.displayOrder === undefined &&
    data.isCover === undefined
  ) {
    ctx.addIssue({
      code: 'custom',
      message: 'At least one of altText, displayOrder or isCover is required.',
      path: ['altText'],
    })
  }
})

const reorderImagesSchema = z
  .array(imageIdSchema)
  .min(1, 'At least one image ID is required.')
  .superRefine((ids, ctx) => {
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Duplicate image IDs are not allowed.',
      })
    }
  })

const parseCreateImage = (input) => parseWith(createImageSchema, input)
const parseUpdateImage = (input) => parseWith(updateImageSchema, input)
const parseImageId = (input) => parseWith(imageIdParamsSchema, input)
const parseDestinationId = (input) => parseWith(destinationIdParamsSchema, input)
const parseReorderImages = (input) => parseWith(reorderImagesSchema, input)

const isUuid = (value) =>
  typeof value === 'string' && UUID_PATTERN.test(value)

const identifierSchema = z
  .string({ message: 'Destination identifier must be a string.' })
  .trim()
  .min(1, 'Destination identifier is required.')
  .max(
    IDENTIFIER_MAX_LENGTH,
    `Destination identifier must be at most ${IDENTIFIER_MAX_LENGTH} characters long.`,
  )
  .superRefine((value, ctx) => {
    if (isUuid(value) || SLUG_PATTERN.test(value)) return

    ctx.addIssue({
      code: 'custom',
      message: 'Enter a valid destination ID or lowercase kebab-case slug.',
    })
  })
  .transform((value) => (isUuid(value) ? value.toLowerCase() : value))

const identifierParamsSchema = z.object({
  idOrSlug: identifierSchema,
})

const integerFromQuery = (value) => {
  if (value === undefined) return undefined
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    return Number(value.trim())
  }

  return value
}

const pageSchema = z.preprocess(
  integerFromQuery,
  z
    .number({ message: 'Page must be an integer.' })
    .int('Page must be an integer.')
    .min(1, 'Page must be at least 1.')
    .max(MAX_PAGE, `Page must be at most ${MAX_PAGE}.`)
    .default(DEFAULT_PAGE),
)

const limitSchema = z.preprocess(
  integerFromQuery,
  z
    .number({ message: 'Limit must be an integer.' })
    .int('Limit must be an integer.')
    .min(1, 'Limit must be at least 1.')
    .max(MAX_LIMIT, `Limit must be at most ${MAX_LIMIT}.`)
    .default(DEFAULT_LIMIT),
)

const booleanFromQuery = (value) => {
  if (value === undefined || value === '') return undefined
  if (value === true || value === 'true') return true
  if (value === false || value === 'false') return false

  return value
}

const featuredSchema = z.preprocess(
  booleanFromQuery,
  z
    .boolean({ message: 'Featured must be true or false.' })
    .optional(),
)

const listQuerySchema = z.object({
  q: optionalText(SEARCH_MAX_LENGTH, 'Search query'),
  country: optionalText(LOCATION_FILTER_MAX_LENGTH, 'Country'),
  state: optionalText(LOCATION_FILTER_MAX_LENGTH, 'State'),
  featured: featuredSchema,
  sort: z
    .enum(SORT_FIELDS, {
      message: `Sort must be one of: ${SORT_FIELDS.join(', ')}.`,
    })
    .default('featured'),
  order: z
    .enum(SORT_ORDERS, {
      message: `Order must be one of: ${SORT_ORDERS.join(', ')}.`,
    })
    .optional(),
  page: pageSchema,
  limit: limitSchema,
})

const parseDestinationListQuery = (input) => {
  const parsed = parseWith(listQuerySchema, input)

  return {
    ...parsed,
    order: parsed.order || DEFAULT_ORDER[parsed.sort],
  }
}

// The community gallery is photo-first, so it supports destination/location
// search and pagination but not destination sorting.
const communityGalleryQuerySchema = z.object({
  q: optionalText(SEARCH_MAX_LENGTH, 'Search query'),
  country: optionalText(LOCATION_FILTER_MAX_LENGTH, 'Country'),
  state: optionalText(LOCATION_FILTER_MAX_LENGTH, 'State'),
  page: pageSchema,
  limit: limitSchema,
})

const parseCommunityGalleryQuery = (input) =>
  parseWith(communityGalleryQuerySchema, input)

const optionalCoordinate = (min, max, label) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === null || value === '') return undefined
      const num = Number(value)
      return Number.isNaN(num) ? value : num
    },
    z
      .number({ message: `${label} must be a number.` })
      .min(min, `${label} must be between ${min} and ${max}.`)
      .max(max, `${label} must be between ${min} and ${max}.`)
      .optional()
      .nullable(),
  )

const emptyToNull = (value) =>
  typeof value === 'string' && value.trim() === '' ? null : value

const budgetTierSchema = z
  .preprocess(
    emptyToNull,
    z
      .enum(BUDGET_TIERS, {
        message: `Budget tier must be one of: ${BUDGET_TIERS.join(', ')}.`,
      })
      .nullable(),
  )
  .optional()

const bestSeasonSchema = z
  .preprocess(
    emptyToNull,
    z
      .string({ message: 'Best season must be a string.' })
      .trim()
      .max(
        BEST_SEASON_MAX_LENGTH,
        `Best season must be at most ${BEST_SEASON_MAX_LENGTH} characters long.`,
      )
      .nullable(),
  )
  .optional()

const roadAccessSchema = z
  .preprocess(
    emptyToNull,
    z
      .enum(ROAD_ACCESS_OPTIONS, {
        message: `Road access must be one of: ${ROAD_ACCESS_OPTIONS.join(', ')}.`,
      })
      .nullable(),
  )
  .optional()

const localGuideRecommendedSchema = z
  .preprocess(
    booleanFromForm,
    z.boolean({
      message: 'Local guide recommended must be true or false.',
    }),
  )
  .optional()

const createDestinationSchema = z.object({
  name: z
    .string({ message: 'Destination name must be a string.' })
    .trim()
    .min(2, 'Destination name must be at least 2 characters long.')
    .max(150, 'Destination name must be at most 150 characters long.'),
  country: z.preprocess(
    emptyToUndefined,
    z
      .string({ message: 'Country must be a string.' })
      .trim()
      .min(2, 'Country must be at least 2 characters long.')
      .max(100, 'Country must be at most 100 characters long.')
      .default('Nigeria'),
  ),
  state: optionalText(100, 'State'),
  location: optionalText(255, 'Location'),
  description: z
    .string({ message: 'Description must be a string.' })
    .trim()
    .min(10, 'Description must be at least 10 characters long.')
    .max(4000, 'Description must be at most 4000 characters long.'),
  latitude: optionalCoordinate(-90, 90, 'Latitude'),
  longitude: optionalCoordinate(-180, 180, 'Longitude'),
  budgetTier: budgetTierSchema,
  bestSeason: bestSeasonSchema,
  roadAccess: roadAccessSchema,
  localGuideRecommended: localGuideRecommendedSchema,
  caption: imageCaptionSchema,
  altText: z.preprocess(emptyToUndefined, imageAltTextSchema),
})
  .superRefine((data, ctx) => {
    if (!isNigeriaCountry(data.country)) return
    if (typeof data.state === 'string') {
      const canonical = normalizeStateName(data.state)
      if (!canonical) {
        ctx.addIssue({
          code: 'custom',
          path: ['state'],
          message: 'Select a valid Nigerian state or Federal Capital Territory.',
        })
        return
      }
      if (typeof data.location === 'string') {
        const mismatch = getStateCapitalMismatch(canonical, data.location, {
          allowCommaLocation: true,
        })
        if (mismatch) {
          ctx.addIssue({
            code: 'custom',
            path: ['location'],
            message: mismatch.message,
          })
        }
      }
    }
  })
  .transform((data) => {
    if (isNigeriaCountry(data.country) && typeof data.state === 'string') {
      const canonical = normalizeStateName(data.state)
      if (canonical) {
        return { ...data, state: canonical }
      }
    }
    return data
  })

const updateDestinationSchema = z.object({
  name: z
    .string({ message: 'Destination name must be a string.' })
    .trim()
    .min(2, 'Destination name must be at least 2 characters long.')
    .max(150, 'Destination name must be at most 150 characters long.')
    .optional(),
  country: z
    .string({ message: 'Country must be a string.' })
    .trim()
    .min(2, 'Country must be at least 2 characters long.')
    .max(100, 'Country must be at most 100 characters long.')
    .optional(),
  state: z
    .preprocess(
      (value) => (value === '' ? null : value),
      z
        .string({ message: 'State must be a string.' })
        .trim()
        .max(100, 'State must be at most 100 characters long.')
        .nullable()
        .optional(),
    ),
  location: z
    .preprocess(
      (value) => (value === '' ? null : value),
      z
        .string({ message: 'Location must be a string.' })
        .trim()
        .max(255, 'Location must be at most 255 characters long.')
        .nullable()
        .optional(),
    ),
  description: z
    .string({ message: 'Description must be a string.' })
    .trim()
    .min(10, 'Description must be at least 10 characters long.')
    .max(4000, 'Description must be at most 4000 characters long.')
    .optional(),
  latitude: optionalCoordinate(-90, 90, 'Latitude'),
  longitude: optionalCoordinate(-180, 180, 'Longitude'),
  budgetTier: budgetTierSchema,
  bestSeason: bestSeasonSchema,
  roadAccess: roadAccessSchema,
  localGuideRecommended: localGuideRecommendedSchema,
}).superRefine((data, ctx) => {
  if (
    data.name === undefined &&
    data.country === undefined &&
    data.state === undefined &&
    data.location === undefined &&
    data.description === undefined &&
    data.latitude === undefined &&
    data.longitude === undefined &&
    data.budgetTier === undefined &&
    data.bestSeason === undefined &&
    data.roadAccess === undefined &&
    data.localGuideRecommended === undefined
  ) {
    ctx.addIssue({
      code: 'custom',
      message: 'At least one destination field is required.',
      path: ['name'],
    })
  }

  const explicitlyNigeria =
    data.country !== undefined && isNigeriaCountry(data.country)
  const canonicalState =
    typeof data.state === 'string' ? normalizeStateName(data.state) : null

  if (explicitlyNigeria && typeof data.state === 'string' && !canonicalState) {
    ctx.addIssue({
      code: 'custom',
      path: ['state'],
      message: 'Select a valid Nigerian state or Federal Capital Territory.',
    })
    return
  }

  if (
    canonicalState &&
    (explicitlyNigeria || data.country === undefined) &&
    typeof data.location === 'string'
  ) {
    const mismatch = getStateCapitalMismatch(canonicalState, data.location, {
      allowCommaLocation: true,
    })
    if (mismatch) {
      ctx.addIssue({
        code: 'custom',
        path: ['location'],
        message: mismatch.message,
      })
    }
  }
})
  .transform((data) => {
    if (
      (data.country === undefined || isNigeriaCountry(data.country)) &&
      typeof data.state === 'string'
    ) {
      const canonical = normalizeStateName(data.state)
      if (canonical) {
        return { ...data, state: canonical }
      }
    }
    return data
  })

const parseCreateDestination = (input) =>
  parseWith(createDestinationSchema, input || {})
const parseUpdateDestination = (input) =>
  parseWith(updateDestinationSchema, input || {})

const parseDestinationIdentifier = (input) =>
  parseWith(identifierParamsSchema, input)

module.exports = {
  BEST_SEASON_MAX_LENGTH,
  BUDGET_TIERS,
  DEFAULT_LIMIT,
  DEFAULT_ORDER,
  DEFAULT_PAGE,
  IDENTIFIER_MAX_LENGTH,
  LOCATION_FILTER_MAX_LENGTH,
  MAX_IMAGE_FILE_SIZE,
  MAX_IMAGES_PER_DESTINATION,
  MAX_LIMIT,
  MAX_PAGE,
  ROAD_ACCESS_OPTIONS,
  SEARCH_MAX_LENGTH,
  SORT_FIELDS,
  SORT_ORDERS,
  SUPPORTED_IMAGE_TYPES,
  UUID_PATTERN,
  createDestinationSchema,
  createImageSchema,
  destinationIdParamsSchema,
  imageIdParamsSchema,
  imageIdSchema,
  isUuid,
  listQuerySchema,
  identifierParamsSchema,
  communityGalleryQuerySchema,
  parseCommunityGalleryQuery,
  parseCreateDestination,
  parseCreateImage,
  parseDestinationId,
  parseDestinationIdentifier,
  parseDestinationListQuery,
  parseImageId,
  parseReorderImages,
  parseUpdateDestination,
  parseUpdateImage,
  updateDestinationSchema,
}
