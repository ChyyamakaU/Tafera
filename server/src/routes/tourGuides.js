'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createTourGuideService } = require('../services/tourGuideService')
const { createTourGuideController } = require('../controllers/tourGuideController')
const { createAuthenticate } = require('../middlewares/authenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')
const { createRequireVerifiedEmail } = require('../middlewares/requireVerifiedEmail')
const { tourGuideSelfieUpload } = require('../middlewares/tourGuideSelfieUpload')

const createTourGuidesRouter = ({
  tourGuideService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
  TourGuideProfile,
  TourGuideRequest,
  cloudinary,
  selfieUpload = tourGuideSelfieUpload,
} = {}) => {
  const service =
    tourGuideService ||
    createTourGuideService({
      User,
      TourGuideProfile,
      TourGuideRequest,
      cloudinary,
    })
  const controller = createTourGuideController({ tourGuideService: service })

  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const csrfProtection = createCsrfProtection()
  const requireVerifiedEmail = createRequireVerifiedEmail({ User })

  const protectVerifiedRead = [authenticate, requireVerifiedEmail]
  const protectVerifiedWrite = [authenticate, csrfProtection, requireVerifiedEmail]

  const router = express.Router()

  // Public verified tour guides directory
  router.get('/', controller.list)

  // Authenticated user's own guide application status & incoming/outgoing requests
  // Registered before /:guideId so 'me' is never matched as a UUID param.
  router.get('/me', ...protectVerifiedRead, controller.me)

  // Submit or resubmit a tour guide verification application (multipart/form-data)
  router.post('/apply', ...protectVerifiedWrite, selfieUpload, controller.apply)

  // Guide or requester updates booking request status
  router.patch('/requests/:requestId', ...protectVerifiedWrite, controller.updateRequest)

  // Public verified tour guide detail
  router.get('/:guideId', controller.detail)

  // Request a verified tour guide
  router.post('/:guideId/requests', ...protectVerifiedWrite, controller.createRequest)

  return router
}

const tourGuidesRouter = createTourGuidesRouter()

module.exports = tourGuidesRouter
module.exports.createTourGuidesRouter = createTourGuidesRouter
