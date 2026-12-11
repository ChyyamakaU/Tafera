'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')
const { UUID_PATTERN, paginationQuerySchema } = require('./social')
const { TourGuideValidationError } = require('../utils/tourGuideErrors')
const {
  getStateCapitalMismatch,
  normalizeStateName,
} = require('../constants/nigeriaStates')

const MAX_SELFIE_FILE_SIZE = 5 * 1024 * 1024 // 5 MB
const SUPPORTED_SELFIE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const NIN_PATTERN = /^\d{11}$/

const VERIFICATION_STATUSES = ['pending', 'verified', 'rejected']
const REQUEST_STATUSES = ['pending', 'accepted', 'declined', 'cancelled', 'completed']
const REQUEST_TRANSITION_STATUSES = ['accepted', 'declined', 'cancelled', 'completed']

const emptyToUndefined = (value) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

const emptyToNull = (value) =>
  typeof value === 'string' && value.trim() === '' ? null : value

const parseStringList = (value) => {
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item.trim() : ''))
      .filter(Boolean)
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return []
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => (typeof item === 'string' ? item.trim() : ''))
            .filter(Boolean)
        }
      } catch {
        // Fall through to comma-separated parsing.
      }
    }
    return trimmed
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return value
}

const dedupeStrings = (items) => {
  const seen = new Set()
  const out = []
  for (const item of items) {
    const key = item.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      out.push(item)
    }
  }
  return out
}

const optionalNumber = (min, max, label) =>
  z.preprocess((value) => {
    if (value === undefined) return undefined
    if (value === null || value === '') return null
    const num = Number(value)
    return Number.isNaN(num) ? value : num
  }, z.number({ message: `${label} must be a number.` }).int(`${label} must be a whole number.`).min(min).max(max).nullable().optional())

const optionalIntegerWithDefault = (defaultVal, min, max, label) =>
  z.preprocess((value) => {
    if (value === undefined || value === null || value === '') return defaultVal
    const num = Number(value)
    return Number.isNaN(num) ? value : num
  }, z.number({ message: `${label} must be a number.` }).int(`${label} must be a whole number.`).min(min).max(max))

const uuidParamSchema = (key, label) =>
  z.object({
    [key]: z
      .string({ message: `${label} must be a valid UUID.` })
      .trim()
      .regex(UUID_PATTERN, `Enter a valid ${label.toLowerCase()}.`)
      .transform((value) => value.toLowerCase()),
  })

const listTourGuidesQuerySchema = paginationQuerySchema.extend({
  city: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  state: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
})

const tourGuideApplicationSchema = z.object({
  city: z
    .string({ message: 'City is required.' })
    .trim()
    .min(2, 'City must be at least 2 characters.')
    .max(100, 'City must be at most 100 characters.'),
  state: z
    .string({ message: 'State is required.' })
    .trim()
    .min(2, 'State must be at least 2 characters.')
    .max(100, 'State must be at most 100 characters.'),
  bio: z
    .string({ message: 'Bio is required.' })
    .trim()
    .min(20, 'Tell travellers a bit more about your guiding experience (at least 20 characters).')
    .max(2000, 'Bio must be at most 2000 characters.'),
  specialties: z.preprocess(
    parseStringList,
    z
      .array(z.string().trim().min(2).max(60))
      .min(1, 'Select at least one tour specialty.')
      .max(10, 'Choose at most 10 specialties.')
      .transform(dedupeStrings),
  ),
  languages: z.preprocess(
    parseStringList,
    z
      .array(z.string().trim().min(2).max(50))
      .min(1, 'Select at least one language.')
      .max(10, 'Choose at most 10 languages.')
      .transform(dedupeStrings),
  ),
  dailyRate: optionalNumber(0, 10_000_000, 'Daily rate'),
  yearsExperience: optionalIntegerWithDefault(0, 0, 60, 'Years of experience'),
  nin: z
    .string({ message: 'NIN is required.' })
    .trim()
    .regex(NIN_PATTERN, 'NIN must be exactly 11 digits.'),
})
  .superRefine((data, ctx) => {
    const canonical = normalizeStateName(data.state)
    if (!canonical) {
      ctx.addIssue({
        code: 'custom',
        path: ['state'],
        message: 'Select a valid Nigerian state or Federal Capital Territory.',
      })
      return
    }
    const mismatch = getStateCapitalMismatch(canonical, data.city)
    if (mismatch) {
      ctx.addIssue({
        code: 'custom',
        path: ['city'],
        message: mismatch.message,
      })
    }
  })
  .transform((data) => ({
    ...data,
    state: normalizeStateName(data.state) || data.state,
  }))

const createTourGuideRequestSchema = z
  .object({
    city: z
      .string({ message: 'City is required.' })
      .trim()
      .min(2, 'City must be at least 2 characters.')
      .max(100, 'City must be at most 100 characters.'),
    state: z
      .string({ message: 'State is required.' })
      .trim()
      .min(2, 'State must be at least 2 characters.')
      .max(100, 'State must be at most 100 characters.'),
    startDate: z
      .string({ message: 'Start date is required.' })
      .trim()
      .regex(DATE_PATTERN, 'Start date must be in YYYY-MM-DD format.'),
    endDate: z
      .string({ message: 'End date is required.' })
      .trim()
      .regex(DATE_PATTERN, 'End date must be in YYYY-MM-DD format.'),
    groupSize: optionalIntegerWithDefault(1, 1, 50, 'Group size'),
    notes: z
      .preprocess(
        emptyToNull,
        z.string().trim().max(1500, 'Notes must be at most 1500 characters.').nullable(),
      )
      .optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    path: ['endDate'],
    message: 'End date must be on or after the start date.',
  })
  .superRefine((data, ctx) => {
    const canonical = normalizeStateName(data.state)
    if (!canonical) {
      ctx.addIssue({
        code: 'custom',
        path: ['state'],
        message: 'Select a valid Nigerian state or Federal Capital Territory.',
      })
      return
    }
    const mismatch = getStateCapitalMismatch(canonical, data.city)
    if (mismatch) {
      ctx.addIssue({
        code: 'custom',
        path: ['city'],
        message: mismatch.message,
      })
    }
  })
  .transform((data) => ({
    ...data,
    state: normalizeStateName(data.state) || data.state,
  }))

const updateTourGuideRequestSchema = z.object({
  status: z.enum(REQUEST_TRANSITION_STATUSES, {
    message: 'Status must be accepted, declined, cancelled, or completed.',
  }),
})

const adminListTourGuidesQuerySchema = paginationQuerySchema.extend({
  status: z.preprocess(
    emptyToUndefined,
    z.enum(VERIFICATION_STATUSES).optional(),
  ),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
})

const adminVerifyTourGuideSchema = z.object({
  status: z.enum(['verified', 'rejected'], {
    message: 'Verification decision must be verified or rejected.',
  }),
  rejectionReason: z
    .preprocess(
      emptyToNull,
      z.string().trim().max(1000, 'Rejection reason must be at most 1000 characters.').nullable(),
    )
    .optional(),
  reason: z
    .preprocess(
      emptyToNull,
      z.string().trim().max(1000, 'Reason must be at most 1000 characters.').nullable(),
    )
    .optional(),
})

const parseOrThrow = (schema, data) => {
  try {
    return parseWith(schema, data)
  } catch (err) {
    if (err.code === 'VALIDATION_ERROR') {
      throw new TourGuideValidationError(err.message, err.details)
    }
    throw err
  }
}

module.exports = {
  MAX_SELFIE_FILE_SIZE,
  SUPPORTED_SELFIE_TYPES,
  VERIFICATION_STATUSES,
  REQUEST_STATUSES,
  parseListTourGuidesQuery: (query) => parseOrThrow(listTourGuidesQuerySchema, query || {}),
  parseGuideIdParam: (params) => parseOrThrow(uuidParamSchema('guideId', 'Guide ID'), params || {}),
  parseRequestIdParam: (params) =>
    parseOrThrow(uuidParamSchema('requestId', 'Request ID'), params || {}),
  parseTourGuideApplication: (body) => parseOrThrow(tourGuideApplicationSchema, body || {}),
  parseCreateTourGuideRequest: (body) => parseOrThrow(createTourGuideRequestSchema, body || {}),
  parseUpdateTourGuideRequest: (body) => parseOrThrow(updateTourGuideRequestSchema, body || {}),
  parseAdminTourGuidesQuery: (query) =>
    parseOrThrow(adminListTourGuidesQuerySchema, query || {}),
  parseAdminVerifyTourGuide: (body) => {
    const parsed = parseOrThrow(adminVerifyTourGuideSchema, body || {})
    return {
      status: parsed.status,
      rejectionReason: parsed.rejectionReason ?? parsed.reason ?? null,
    }
  },
}
