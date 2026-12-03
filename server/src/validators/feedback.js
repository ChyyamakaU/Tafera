'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')

const FEEDBACK_CATEGORIES = Object.freeze([
  'bug',
  'feature_request',
  'ux_polish',
  'other',
])

const FEEDBACK_STATUSES = Object.freeze(['open', 'reviewed', 'resolved'])

const FEEDBACK_MESSAGE_MIN_LENGTH = 10
const FEEDBACK_MESSAGE_MAX_LENGTH = 1500
const FEEDBACK_PAGE_URL_MAX_LENGTH = 300
const FEEDBACK_ADMIN_NOTE_MAX_LENGTH = 500
const DEFAULT_PAGE = 1
const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50
const MAX_PAGE = 1_000_000

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const emptyToNull = (value) => {
  if (value === undefined || value === null) return null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed === '' ? null : trimmed
  }
  return value
}

const emptyToUndefined = (value) => {
  if (value === undefined || value === null) return undefined
  if (typeof value === 'string' && value.trim() === '') return undefined
  return value
}

const submitFeedbackSchema = z.object({
  category: z.enum(FEEDBACK_CATEGORIES, {
    message: 'Choose a valid feedback category.',
  }).default('bug'),
  message: z
    .string({ message: 'Feedback message is required.' })
    .trim()
    .min(
      FEEDBACK_MESSAGE_MIN_LENGTH,
      `Please provide at least ${FEEDBACK_MESSAGE_MIN_LENGTH} characters of detail.`,
    )
    .max(
      FEEDBACK_MESSAGE_MAX_LENGTH,
      `Feedback message must be at most ${FEEDBACK_MESSAGE_MAX_LENGTH} characters long.`,
    ),
  pageUrl: z
    .preprocess(
      emptyToNull,
      z
        .string({ message: 'Page URL must be text.' })
        .max(
          FEEDBACK_PAGE_URL_MAX_LENGTH,
          `Page URL must be at most ${FEEDBACK_PAGE_URL_MAX_LENGTH} characters long.`,
        )
        .nullable(),
    )
    .optional()
    .transform((val) => (val === undefined ? null : val)),
})

const feedbackIdParamsSchema = z.object({
  feedbackId: z
    .string({ message: 'Feedback ID must be a string.' })
    .trim()
    .regex(UUID_PATTERN, 'Enter a valid feedback ID.')
    .transform((value) => value.toLowerCase()),
})

const adminUpdateFeedbackSchema = z.object({
  status: z.enum(FEEDBACK_STATUSES, {
    message: 'Status must be open, reviewed, or resolved.',
  }),
  adminNote: z
    .preprocess(
      emptyToNull,
      z
        .string({ message: 'Admin note must be text.' })
        .max(
          FEEDBACK_ADMIN_NOTE_MAX_LENGTH,
          `Admin note must be at most ${FEEDBACK_ADMIN_NOTE_MAX_LENGTH} characters long.`,
        )
        .nullable(),
    )
    .optional(),
})

const coercePositiveInt = (fallback, max) =>
  z.preprocess((value) => {
    if (value === undefined || value === null || value === '') return fallback
    const num = Number(value)
    return Number.isFinite(num) ? Math.floor(num) : value
  }, z.number().int().min(1).max(max))

const adminFeedbackListQuerySchema = z.object({
  page: coercePositiveInt(DEFAULT_PAGE, MAX_PAGE).default(DEFAULT_PAGE),
  limit: coercePositiveInt(DEFAULT_LIMIT, MAX_LIMIT).default(DEFAULT_LIMIT),
  status: z
    .preprocess(emptyToUndefined, z.enum(FEEDBACK_STATUSES).optional())
    .optional(),
  category: z
    .preprocess(emptyToUndefined, z.enum(FEEDBACK_CATEGORIES).optional())
    .optional(),
})

const parseSubmitFeedback = (body) => parseWith(submitFeedbackSchema, body)
const parseFeedbackId = (params) => parseWith(feedbackIdParamsSchema, params)
const parseAdminUpdateFeedback = (body) =>
  parseWith(adminUpdateFeedbackSchema, body)
const parseAdminFeedbackListQuery = (query) =>
  parseWith(adminFeedbackListQuerySchema, query)

module.exports = {
  FEEDBACK_ADMIN_NOTE_MAX_LENGTH,
  FEEDBACK_CATEGORIES,
  FEEDBACK_MESSAGE_MAX_LENGTH,
  FEEDBACK_MESSAGE_MIN_LENGTH,
  FEEDBACK_PAGE_URL_MAX_LENGTH,
  FEEDBACK_STATUSES,
  parseAdminFeedbackListQuery,
  parseAdminUpdateFeedback,
  parseFeedbackId,
  parseSubmitFeedback,
}
