'use strict'

const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createAuthService } = require('../services/authService')
const {
  emailVerificationService,
} = require('../services/emailVerificationService')
const { welcomeMessageService } = require('../services/welcomeMessageService')
const {
  parseRegistration,
  parseLogin,
  parseVerifyEmail,
  parseSupabaseGoogle,
} = require('../validators/auth')
const { toPublicUser } = require('../utils/safeUser')
const { getCsrfToken } = require('../utils/csrf')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const resolveVerifiedTourGuideFlag = async (user, TourGuideProfile) => {
  if (!user || !user.id) return false
  if (typeof user.isVerifiedTourGuide === 'boolean') {
    return user.isVerifiedTourGuide
  }
  if (user.tourGuideProfile !== undefined) {
    return user.tourGuideProfile?.verificationStatus === 'verified'
  }
  if (TourGuideProfile === null) return false

  try {
    const model = TourGuideProfile || require('../models').TourGuideProfile
    if (!model || typeof model.findOne !== 'function') return false
    const record = await model.findOne({
      where: { userId: user.id, verificationStatus: 'verified' },
      attributes: ['id'],
    })
    return Boolean(record)
  } catch {
    return false
  }
}

const createAuthController = ({
  authService,
  sessions = sessionService,
  verifications = emailVerificationService,
  welcomeMessages,
  TourGuideProfile,
  nodeEnv = env.NODE_ENV,
} = {}) => {
  const activeWelcomeMessages =
    welcomeMessages !== undefined
      ? welcomeMessages
      : verifications === emailVerificationService
        ? welcomeMessageService
        : null
  const service =
    authService ||
    createAuthService({
      sessions,
      verifications,
      welcomeMessages: activeWelcomeMessages,
      TourGuideProfile,
      nodeEnv,
    })

  return {
    register: asyncHandler(async (req, res) => {
      const input = parseRegistration(req.body)
      const result = await service.register(input, { req, res })

      noStore(res).status(201).json({ data: result })
    }),

    login: asyncHandler(async (req, res) => {
      const input = parseLogin(req.body)
      const result = await service.login(input, { req, res })

      noStore(res).status(200).json({ data: result })
    }),

    supabaseGoogle: asyncHandler(async (req, res) => {
      const input = parseSupabaseGoogle(req.body)
      const result = await service.authenticateWithSupabaseGoogle(input, {
        req,
        res,
      })

      noStore(res).status(200).json({ data: result })
    }),

    logout: asyncHandler(async (req, res) => {
      await service.logout({ req, res })

      noStore(res).status(204).end()
    }),

    me: asyncHandler(async (req, res) => {
      const isVerifiedTourGuide = await resolveVerifiedTourGuideFlag(
        req.user,
        TourGuideProfile,
      )
      noStore(res).status(200).json({
        data: { user: { ...toPublicUser(req.user), isVerifiedTourGuide } },
      })
    }),

    verifyEmail: asyncHandler(async (req, res) => {
      const { token } = parseVerifyEmail(req.body)
      const { user } = await verifications.verify(token)

      if (
        activeWelcomeMessages &&
        typeof activeWelcomeMessages.sendWelcomeMessageIfNeeded === 'function'
      ) {
        try {
          await activeWelcomeMessages.sendWelcomeMessageIfNeeded(user)
        } catch {
          // Best-effort: email verification must never fail due to welcome DM delivery.
        }
      }

      const isVerifiedTourGuide = await resolveVerifiedTourGuideFlag(
        user,
        TourGuideProfile,
      )

      noStore(res).status(200).json({
        data: { user: { ...toPublicUser(user), isVerifiedTourGuide } },
      })
    }),

    resendVerification: asyncHandler(async (req, res) => {
      const result = await verifications.resend(req.auth.userId)

      if (result.alreadyVerified) {
        noStore(res).status(200).json({
          data: { alreadyVerified: true, sent: false },
        })
        return
      }

      noStore(res).status(202).json({
        data: { alreadyVerified: false, sent: true },
      })
    }),

    csrf: asyncHandler(async (req, res) => {
      if (!req.session || typeof req.session.csrfSecret !== 'string') {
        await sessions.createAnonymousSession(req, { res, nodeEnv })
      }

      noStore(res).status(200).json({
        data: { csrfToken: getCsrfToken(req.session) },
      })
    }),
  }
}

module.exports = { createAuthController }
