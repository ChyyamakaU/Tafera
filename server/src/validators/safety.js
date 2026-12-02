'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')
const { UUID_PATTERN } = require('./social')
const {
  ADMIN_REVIEW_STATUSES,
  REPORT_REASONS,
  REPORT_TARGET_TYPES,
  parseCreateReport,
  parseReportId,
  parseReportListQuery,
  parseUpdateReportStatus,
} = require('./report')

const SAFETY_DETAILS_MAX_LENGTH = 500

const uuidSchema = (label) =>
  z
    .string({ message: `${label} must be a string.` })
    .trim()
    .regex(UUID_PATTERN, `Enter a valid ${label.toLowerCase()}.`)
    .transform((value) => value.toLowerCase())

const blockUserIdParamsSchema = z.object({
  userId: uuidSchema('User ID'),
})

const emptyToNull = (value) =>
  typeof value === 'string' && value.trim() === '' ? null : value

const safetyCreateReportSchema = z.object({
  targetType: z.enum(REPORT_TARGET_TYPES, {
    message: `Target type must be one of: ${REPORT_TARGET_TYPES.join(', ')}.`,
  }),
  targetId: uuidSchema('Target ID'),
  reason: z.enum(REPORT_REASONS, {
    message: `Reason must be one of: ${REPORT_REASONS.join(', ')}.`,
  }),
  details: z
    .preprocess(
      emptyToNull,
      z
        .string({ message: 'Details must be a string.' })
        .trim()
        .max(
          SAFETY_DETAILS_MAX_LENGTH,
          `Details must be at most ${SAFETY_DETAILS_MAX_LENGTH} characters long.`,
        )
        .nullable(),
    )
    .optional(),
})

const safetyAdminReportReviewSchema = z.object({
  status: z.enum(ADMIN_REVIEW_STATUSES, {
    message: `Status must be one of: ${ADMIN_REVIEW_STATUSES.join(', ')}.`,
  }),
  resolutionNote: z
    .preprocess(
      emptyToNull,
      z
        .string({ message: 'Resolution note must be a string.' })
        .trim()
        .max(
          SAFETY_DETAILS_MAX_LENGTH,
          `Resolution note must be at most ${SAFETY_DETAILS_MAX_LENGTH} characters long.`,
        )
        .nullable(),
    )
    .optional(),
})

const parseBlockUserId = (input) => parseWith(blockUserIdParamsSchema, input)
const parseSafetyCreateReport = (input) => parseWith(safetyCreateReportSchema, input)
const parseSafetyAdminReportReview = (input) =>
  parseWith(safetyAdminReportReviewSchema, input)

module.exports = {
  SAFETY_DETAILS_MAX_LENGTH,
  blockUserIdParamsSchema,
  parseBlockUserId,
  parseCreateReport,
  parseReportId,
  parseReportListQuery,
  parseSafetyAdminReportReview,
  parseSafetyCreateReport,
  parseUpdateReportStatus,
  safetyAdminReportReviewSchema,
  safetyCreateReportSchema,
}
