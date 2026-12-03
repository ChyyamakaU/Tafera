'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createAdminService } = require('../services/adminService')
const { createAdminController } = require('../controllers/adminController')
const { createTourGuideService } = require('../services/tourGuideService')
const { createTourGuideController } = require('../controllers/tourGuideController')
const { createSafetyAlertService } = require('../services/safetyAlertService')
const { createSafetyAlertController } = require('../controllers/safetyAlertController')
const { createFeedbackService } = require('../services/feedbackService')
const { createFeedbackController } = require('../controllers/feedbackController')
const {
  createIdentityVerificationService,
  parseAdminIdentityVerificationsQuery,
  parseAdminVerifyIdentity,
  parseIdentityUserIdParam,
} = require('../services/identityVerificationService')
const { createAuthenticate } = require('../middlewares/authenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')
const { createRequireVerifiedEmail } = require('../middlewares/requireVerifiedEmail')
const { createRequireAdmin } = require('../middlewares/requireAdmin')

const createAdminRouter = ({
  adminService,
  tourGuideService,
  identityVerificationService,
  safetyAlertService,
  feedbackService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
  TourGuideProfile,
  TourGuideRequest,
  SafetyAlert,
  SafetyAlertVote,
  Feedback,
  AdminAuditLog,
} = {}) => {
  const service = adminService || createAdminService({ User })
  const controller = createAdminController({ adminService: service })
  const guideService =
    tourGuideService ||
    createTourGuideService({
      User,
      TourGuideProfile,
      TourGuideRequest,
      AdminAuditLog,
    })
  const guideController = createTourGuideController({
    tourGuideService: guideService,
  })
  const identityService =
    identityVerificationService ||
    createIdentityVerificationService({ User, AdminAuditLog })
  const safetyService =
    safetyAlertService ||
    createSafetyAlertService({
      User,
      SafetyAlert,
      SafetyAlertVote,
      TourGuideProfile,
      AdminAuditLog,
    })
  const safetyController = createSafetyAlertController({
    safetyAlertService: safetyService,
  })
  const betaFeedbackService =
    feedbackService || createFeedbackService({ Feedback, User })
  const feedbackController = createFeedbackController({
    feedbackService: betaFeedbackService,
  })

  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const csrfProtection = createCsrfProtection()
  const requireVerifiedEmail = createRequireVerifiedEmail({ User })
  const requireAdmin = createRequireAdmin()

  const protectAdminRead = [authenticate, requireVerifiedEmail, requireAdmin]
  const protectAdminWrite = [
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
    requireAdmin,
  ]

  const router = express.Router()

  // Overview & audit activity
  router.get('/overview', ...protectAdminRead, controller.overview)
  router.get('/audit-logs', ...protectAdminRead, controller.listAuditLogs)

  // Users
  router.get('/users', ...protectAdminRead, controller.listUsers)
  router.get('/users/:userId', ...protectAdminRead, controller.getUserDetail)
  router.patch('/users/:userId/status', ...protectAdminWrite, controller.updateUserStatus)
  router.patch('/users/:userId/role', ...protectAdminWrite, controller.updateUserRole)

  // Destinations & community photos
  router.get('/destinations', ...protectAdminRead, controller.listDestinations)
  router.post('/destinations', ...protectAdminWrite, controller.createDestination)
  router.patch(
    '/destinations/:destinationId',
    ...protectAdminWrite,
    controller.updateDestination,
  )
  router.delete(
    '/destinations/:destinationId',
    ...protectAdminWrite,
    controller.deleteDestination,
  )
  router.get(
    '/destination-images',
    ...protectAdminRead,
    controller.listDestinationPhotos,
  )
  router.delete(
    '/destinations/:destinationId/images/:imageId',
    ...protectAdminWrite,
    controller.deleteDestinationPhoto,
  )

  // Content moderation & reports
  router.get('/reports', ...protectAdminRead, controller.listReports)
  router.patch('/reports/:reportId', ...protectAdminWrite, controller.moderateReport)
  router.delete('/posts/:postId', ...protectAdminWrite, controller.deletePost)
  router.delete('/comments/:commentId', ...protectAdminWrite, controller.deleteComment)

  // Group trips
  router.get('/trips', ...protectAdminRead, controller.listGroupTrips)
  router.get('/trips/:tripId', ...protectAdminRead, controller.getGroupTripDetail)
  router.patch('/trips/:tripId/status', ...protectAdminWrite, controller.updateGroupTripStatus)
  router.delete('/trips/:tripId', ...protectAdminWrite, controller.deleteGroupTrip)

  // Tour guide verification
  router.get('/tour-guides', ...protectAdminRead, guideController.adminList)
  router.patch(
    '/tour-guides/:guideId/verify',
    ...protectAdminWrite,
    guideController.adminVerify,
  )

  // Member NIN + Selfie identity verification
  router.get('/identity-verifications', ...protectAdminRead, (req, res, next) => {
    Promise.resolve()
      .then(async () => {
        const filters = parseAdminIdentityVerificationsQuery(req.query)
        const result = await identityService.listAdminIdentityVerifications(filters)
        res.set('Cache-Control', 'no-store').status(200).json({ data: result })
      })
      .catch(next)
  })
  router.patch(
    '/identity-verifications/:userId/verify',
    ...protectAdminWrite,
    (req, res, next) => {
      Promise.resolve()
        .then(async () => {
          const { userId } = parseIdentityUserIdParam(req.params)
          const input = parseAdminVerifyIdentity(req.body)
          const verification = await identityService.verifyAdminIdentity(
            req.auth.userId,
            userId,
            input,
          )
          res.set('Cache-Control', 'no-store').status(200).json({ data: { verification } })
        })
        .catch(next)
    },
  )

  // Community City Safety Alerts moderation
  router.get('/safety-alerts', ...protectAdminRead, safetyController.adminList)
  router.patch(
    '/safety-alerts/:alertId',
    ...protectAdminWrite,
    safetyController.adminModerate,
  )

  // Public Beta Tester Feedback & Bug Reports queue
  router.get('/feedback', ...protectAdminRead, feedbackController.adminList)
  router.patch(
    '/feedback/:feedbackId',
    ...protectAdminWrite,
    feedbackController.adminUpdate,
  )

  return router
}

const adminRouter = createAdminRouter()

module.exports = adminRouter
module.exports.createAdminRouter = createAdminRouter
