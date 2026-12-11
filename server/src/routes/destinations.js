'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const {
  createDestinationService,
} = require('../services/destinationService')
const {
  createDestinationController,
} = require('../controllers/destinationController')
const {
  createDestinationImageController,
} = require('../controllers/destinationImageController')
const {
  createAuthenticate,
} = require('../middlewares/authenticate')
const {
  createOptionalAuthenticate,
} = require('../middlewares/optionalAuthenticate')
const {
  createCsrfProtection,
} = require('../middlewares/csrfProtection')
const {
  createRequireAdmin,
} = require('../middlewares/requireAdmin')
const {
  createRequireVerifiedEmail,
  createOptionalVerifiedSession,
} = require('../middlewares/requireVerifiedEmail')
const {
  destinationImageUpload,
  optionalDestinationImageUpload,
} = require('../middlewares/destinationImageUpload')

const createDestinationsRouter = ({
  destinationService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
} = {}) => {
  const service = destinationService || createDestinationService()
  const controller = createDestinationController({
    destinationService: service,
  })
  const imageController = createDestinationImageController({
    destinationImageService: service,
  })
  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const optionalAuthenticate = createOptionalAuthenticate({
    User,
    sessions,
    nodeEnv,
  })
  const csrfProtection = createCsrfProtection()
  const requireVerifiedEmail = createRequireVerifiedEmail({ User })
  const optionalVerifiedSession = createOptionalVerifiedSession({ User })
  const requireAdmin = createRequireAdmin()

  const protectUserWrite = [
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
  ]

  const protectAdminWrite = [
    authenticate,
    csrfProtection,
    requireAdmin,
  ]

  const router = express.Router()

  // Destination pages are public reads. No session, CSRF or verified-email
  // middleware applies.
  router.get('/', controller.list)

  // Verified travellers can contribute a destination (with optional cover
  // photo) directly to the community Explore page.
  router.post(
    '/',
    ...protectUserWrite,
    optionalDestinationImageUpload,
    controller.create,
  )

  // Community gallery is public: every traveller contribution is visible
  // without authentication or following its contributor.
  router.get('/community', controller.listCommunity)

  // Personal contributions are private to the authenticated, verified user.
  // These static paths are registered before /:idOrSlug so "community" and
  // "mine" are never interpreted as destination slugs.
  router.get('/mine', authenticate, requireVerifiedEmail, controller.listMine)
  router.get(
    '/mine/:idOrSlug',
    authenticate,
    requireVerifiedEmail,
    controller.mineDetail,
  )

  router.get('/:idOrSlug/guides', controller.listGuides)

  router.get(
    '/:idOrSlug',
    optionalAuthenticate,
    optionalVerifiedSession,
    controller.detail,
  )

  // Owner-only (or admin) destination edits and deletions.
  router.patch('/:destinationId', ...protectUserWrite, controller.update)
  router.delete('/:destinationId', ...protectUserWrite, controller.remove)

  // Image listing is public and consistent with the published destination
  // gallery policy: only images for published destinations are returned.
  router.get('/:destinationId/images', imageController.list)

  // Image-management write routes require authentication, CSRF and admin.
  // The static /reorder route is registered before the parameterized
  // /:imageId route so it is never mistaken for an image ID.
  router.post(
    '/:destinationId/images',
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
    destinationImageUpload,
    imageController.upload,
  )
  router.patch(
    '/:destinationId/images/reorder',
    ...protectAdminWrite,
    imageController.reorder,
  )
  router.patch(
    '/:destinationId/images/:imageId',
    ...protectAdminWrite,
    imageController.update,
  )
  router.delete(
    '/:destinationId/images/:imageId',
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
    imageController.delete,
  )

  return router
}

const destinationsRouter = createDestinationsRouter()

module.exports = destinationsRouter
module.exports.createDestinationsRouter = createDestinationsRouter
