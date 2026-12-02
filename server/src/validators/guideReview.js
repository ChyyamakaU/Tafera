'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const GUIDE_REVIEW_LOCATION_MAX_LENGTH = 100
const GUIDE_REVIEW_COMMENT_MAX_LENGTH = 600
const DEFAULT_PAGE = 1
const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50
const MAX_PAGE = 1_000_000

const emptyToNull = (value) => {
  if (value === undefined || value === null) return null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed === '' ? null : trimmed
  }
  return value
}

const guideUserIdParamsSchema = z.object({
  guideUserId: z
    .string({ message: 'Guide ID must be a string.' })
    .trim()
    .regex(UUID_PATTERN, 'Enter a valid guide ID.')
    .transform((value) => value.toLowerCase()),
})

const saveGuideReviewSchema = z.object({
  rating: z
    .number({ message: 'Rating must be an integer between 1 and 5.' })
    .int('Rating must be a whole number between 1 and 5.')
    .min(1, 'Rating must be at least 1 star.')
    .max(5, 'Rating cannot exceed 5 stars.'),
  tripLocation: z
    .preprocess(
      emptyToNull,
      z
        .string({ message: 'Trip destination must be text.' })
        .max(
          GUIDE_REVIEW_LOCATION_MAX_LENGTH,
          `Trip destination must be at most ${GUIDE_REVIEW_LOCATION_MAX_LENGTH} characters long.`,
        )
        .nullable(),
    )
    .optional()
    .transform((val) => (val === undefined ? null : val)),
  comment: z
    .preprocess(
      emptyToNull,
      z
        .string({ message: 'Review comment must be text.' })
        .max(
          GUIDE_REVIEW_COMMENT_MAX_LENGTH,
          `Review comment must be at most ${GUIDE_REVIEW_COMMENT_MAX_LENGTH} characters long.`,
        )
        .nullable(),
    )
    .optional()
    .transform((val) => (val === undefined ? null : val)),
})

const coercePositiveInt = (fallback, max) =>
  z.preprocess((value) => {
    if (value === undefined || value === null || value === '') return fallback
    const num = Number(value)
    return Number.isFinite(num) ? Math.floor(num) : value
  }, z.number().int().min(1).max(max))

const guideReviewListQuerySchema = z.object({
  page: coercePositiveInt(DEFAULT_PAGE, MAX_PAGE).default(DEFAULT_PAGE),
  limit: coercePositiveInt(DEFAULT_LIMIT, MAX_LIMIT).default(DEFAULT_LIMIT),
})

const parseGuideUserId = (params) => parseWith(guideUserIdParamsSchema, params)
const parseGuideReviewInput = (body) => parseWith(saveGuideReviewSchema, body)
const parseGuideReviewListQuery = (query) =>
  parseWith(guideReviewListQuerySchema, query)

module.exports = {
  GUIDE_REVIEW_COMMENT_MAX_LENGTH,
  GUIDE_REVIEW_LOCATION_MAX_LENGTH,
  parseGuideReviewInput,
  parseGuideReviewListQuery,
  parseGuideUserId,
}
