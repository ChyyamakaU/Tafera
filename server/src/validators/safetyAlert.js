'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')
const { UUID_PATTERN, paginationQuerySchema } = require('./social')
const { TourGuideValidationError } = require('../utils/tourGuideErrors')
const {
  getStateCapitalMismatch,
  normalizeStateName,
} = require('../constants/nigeriaStates')

const SAFETY_ALERT_CATEGORIES = [
  'road_closure',
  'weather_flooding',
  'curfew_restriction',
  'transit_issue',
  'scam_advisory',
  'general_safety',
]

const SAFETY_ALERT_SEVERITIES = ['advisory', 'caution', 'high_alert']
const SAFETY_ALERT_STATUSES = ['active', 'resolved', 'expired', 'removed']
const SAFETY_ALERT_VOTE_TYPES = ['confirm', 'resolved', 'flag']

const emptyToUndefined = (value) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

const parseBoolean = (value) => {
  if (typeof value === 'boolean') return value
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (normalized === 'true' || normalized === '1') return true
    if (normalized === 'false' || normalized === '0') return false
  }
  return value
}

const listSafetyAlertsQuerySchema = paginationQuerySchema.extend({
  state: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  city: z.preprocess(emptyToUndefined, z.string().trim().max(100).optional()),
  category: z.preprocess(
    emptyToUndefined,
    z.enum(SAFETY_ALERT_CATEGORIES).optional(),
  ),
  severity: z.preprocess(
    emptyToUndefined,
    z.enum(SAFETY_ALERT_SEVERITIES).optional(),
  ),
  status: z.preprocess(
    emptyToUndefined,
    z.enum(['active', 'resolved', 'all']).optional().default('active'),
  ),
})

const createSafetyAlertSchema = z.object({
  city: z
    .string({ message: 'City is required.' })
    .trim()
    .min(2, 'City must be at least 2 characters.')
    .max(100, 'City must be at most 100 characters.'),
  state: z
    .string({ message: 'Nigerian state is required.' })
    .trim()
    .min(2, 'State must be at least 2 characters.')
    .max(100, 'State must be at most 100 characters.'),
  corridorOrLandmark: z
    .string({ message: 'Corridor or landmark is required.' })
    .trim()
    .min(3, 'Provide a coarse area, road corridor, or landmark (at least 3 characters).')
    .max(180, 'Corridor or landmark must be at most 180 characters.'),
  category: z.enum(SAFETY_ALERT_CATEGORIES, {
    message: 'Select a valid safety category.',
  }),
  severity: z
    .enum(SAFETY_ALERT_SEVERITIES, {
      message: 'Severity must be advisory, caution, or high_alert.',
    })
    .optional()
    .default('advisory'),
  title: z
    .string({ message: 'Alert headline is required.' })
    .trim()
    .min(5, 'Headline must be at least 5 characters.')
    .max(160, 'Headline must be at most 160 characters.'),
  summary: z
    .string({ message: 'Alert summary is required.' })
    .trim()
    .min(15, 'Share clear, actionable safety details (at least 15 characters).')
    .max(2000, 'Summary must be at most 2000 characters.'),
  hideReporterIdentity: z
    .preprocess(parseBoolean, z.boolean())
    .optional()
    .default(false),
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

const voteSafetyAlertSchema = z.object({
  voteType: z.enum(SAFETY_ALERT_VOTE_TYPES, {
    message: 'Vote type must be confirm, resolved, or flag.',
  }),
})

const alertIdParamSchema = z.object({
  alertId: z
    .string({ message: 'Alert ID must be a valid UUID.' })
    .trim()
    .regex(UUID_PATTERN, 'Enter a valid alert id.')
    .transform((value) => value.toLowerCase()),
})

const adminSafetyAlertsQuerySchema = paginationQuerySchema.extend({
  status: z.preprocess(emptyToUndefined, z.enum(SAFETY_ALERT_STATUSES).optional()),
  flaggedOnly: z.preprocess(
    (value) => (emptyToUndefined(value) === undefined ? undefined : parseBoolean(value)),
    z.boolean().optional(),
  ),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
})

const adminModerateSafetyAlertSchema = z
  .object({
    isAdminVerified: z.preprocess(
      (value) => (value === undefined ? undefined : parseBoolean(value)),
      z.boolean().optional(),
    ),
    status: z.enum(['active', 'resolved', 'removed']).optional(),
  })
  .refine(
    (data) => data.isAdminVerified !== undefined || data.status !== undefined,
    { message: 'Provide isAdminVerified or status to update.' },
  )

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
  SAFETY_ALERT_CATEGORIES,
  SAFETY_ALERT_SEVERITIES,
  SAFETY_ALERT_STATUSES,
  SAFETY_ALERT_VOTE_TYPES,
  parseListSafetyAlertsQuery: (query) => parseOrThrow(listSafetyAlertsQuerySchema, query || {}),
  parseCreateSafetyAlert: (body) => parseOrThrow(createSafetyAlertSchema, body || {}),
  parseVoteSafetyAlert: (body) => parseOrThrow(voteSafetyAlertSchema, body || {}),
  parseAlertIdParam: (params) => parseOrThrow(alertIdParamSchema, params || {}),
  parseAdminSafetyAlertsQuery: (query) =>
    parseOrThrow(adminSafetyAlertsQuerySchema, query || {}),
  parseAdminModerateSafetyAlert: (body) =>
    parseOrThrow(adminModerateSafetyAlertSchema, body || {}),
}
