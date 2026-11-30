'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createSafetyAlertService } = require('../services/safetyAlertService')
const { createSafetyAlertController } = require('../controllers/safetyAlertController')
const { createAuthenticate } = require('../middlewares/authenticate')
const { createOptionalAuthenticate } = require('../middlewares/optionalAuthenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')
const {
  createRequireVerifiedEmail,
  createOptionalVerifiedSession,
} = require('../middlewares/requireVerifiedEmail')
const { createRequireIdentityVerified } = require('../middlewares/requireIdentityVerified')

const createSafetyAlertsRouter = ({
  safetyAlertService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
  SafetyAlert,
  SafetyAlertVote,
  TourGuideProfile,
} = {}) => {
  const service =
    safetyAlertService ||
    createSafetyAlertService({
      User,
      SafetyAlert,
      SafetyAlertVote,
      TourGuideProfile,
    })
  const controller = createSafetyAlertController({ safetyAlertService: service })

  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const optionalAuthenticate = createOptionalAuthenticate({ User, sessions, nodeEnv })
  const csrfProtection = createCsrfProtection()
  const requireVerifiedEmail = createRequireVerifiedEmail({ User })
  const optionalVerifiedSession = createOptionalVerifiedSession({ User })
  const requireIdentityVerified = createRequireIdentityVerified({ User })

  const router = express.Router()

  // Publicly browsable safety updates feed
  router.get('/', optionalAuthenticate, optionalVerifiedSession, controller.list)

  // Only NIN + Selfie verified members/guides can publish safety updates
  router.post(
    '/',
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
    requireIdentityVerified,
    controller.create,
  )

  // Community corroboration / resolution / flagging by email-verified members
  router.post(
    '/:alertId/vote',
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
    controller.vote,
  )

  // Author or admin can mark an alert resolved
  router.patch(
    '/:alertId/resolve',
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
    controller.resolve,
  )

  return router
}

const safetyAlertsRouter = createSafetyAlertsRouter()

module.exports = safetyAlertsRouter
module.exports.createSafetyAlertsRouter = createSafetyAlertsRouter
