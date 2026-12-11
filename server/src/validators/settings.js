'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')
const { passwordSchema } = require('./password')
const { PASSWORD_MAX_LENGTH } = require('../config/password')
const { TourGuideValidationError } = require('../utils/tourGuideErrors')
const {
  getStateCapitalMismatch,
  normalizeStateName,
} = require('../constants/nigeriaStates')

const emptyToNull = (value) =>
  typeof value === 'string' && value.trim() === '' ? null : value

const notificationsPatchSchema = z
  .object({
    groupTrips: z.boolean().optional(),
    tourGuides: z.boolean().optional(),
    social: z.boolean().optional(),
    safetyAlerts: z.boolean().optional(),
    emailDigest: z.boolean().optional(),
  })
  .strict()

const updateSettingsSchema = z
  .object({
    profileVisibility: z.enum(['public', 'members_only']).optional(),
    defaultAnonymousSafetyAlerts: z.boolean().optional(),
    allowPrivateMessages: z.boolean().optional(),
    showOnlineStatus: z.boolean().optional(),
    emailMessageAlerts: z.boolean().optional(),
    allowRequestsFromVerifiedOnly: z.boolean().optional(),
    homeState: z
      .preprocess(
        emptyToNull,
        z.string().trim().max(100, 'Home state must be at most 100 characters.').nullable(),
      )
      .optional(),
    homeCity: z
      .preprocess(
        emptyToNull,
        z.string().trim().max(100, 'Home city must be at most 100 characters.').nullable(),
      )
      .optional(),
    currency: z.enum(['NGN', 'USD']).optional(),
    notifications: notificationsPatchSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one setting to update.',
  })
  .superRefine((data, ctx) => {
    if (typeof data.homeState === 'string') {
      const canonical = normalizeStateName(data.homeState)
      if (!canonical) {
        ctx.addIssue({
          code: 'custom',
          path: ['homeState'],
          message: 'Select a valid Nigerian state or Federal Capital Territory.',
        })
        return
      }
      if (typeof data.homeCity === 'string') {
        const mismatch = getStateCapitalMismatch(canonical, data.homeCity)
        if (mismatch) {
          ctx.addIssue({
            code: 'custom',
            path: ['homeCity'],
            message: mismatch.message,
          })
        }
      }
    }
  })
  .transform((data) => {
    if (typeof data.homeState === 'string') {
      const canonical = normalizeStateName(data.homeState)
      if (canonical) {
        return { ...data, homeState: canonical }
      }
    }
    return data
  })

const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({ message: 'Current password is required.' })
      .min(1, 'Current password is required.')
      .max(PASSWORD_MAX_LENGTH, 'Current password is too long.'),
    newPassword: passwordSchema,
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    path: ['newPassword'],
    message: 'New password must be different from your current password.',
  })

const deleteAccountSchema = z.object({
  currentPassword: z
    .string({ message: 'Current password is required to delete your account.' })
    .min(1, 'Current password is required to delete your account.')
    .max(PASSWORD_MAX_LENGTH, 'Current password is too long.'),
  confirmation: z
    .string()
    .trim()
    .optional()
    .refine((val) => val === undefined || val === 'DELETE', {
      message: 'Type DELETE to confirm account deletion.',
    }),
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
  parseUpdateSettings: (body) => parseOrThrow(updateSettingsSchema, body || {}),
  parseChangePassword: (body) => parseOrThrow(changePasswordSchema, body || {}),
  parseDeleteAccount: (body) => parseOrThrow(deleteAccountSchema, body || {}),
}
