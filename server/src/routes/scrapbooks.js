'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const {
  createScrapbookService,
} = require('../services/scrapbookService')
const {
  createScrapbookImageController,
} = require('../controllers/scrapbookImageController')
const {
  createScrapbookJournalController,
} = require('../controllers/scrapbookJournalController')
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
  createRequireVerifiedEmail,
  createOptionalVerifiedSession,
} = require('../middlewares/requireVerifiedEmail')
const {
  scrapbookImageUpload,
} = require('../middlewares/scrapbookImageUpload')

const createScrapbooksRouter = ({
  scrapbookService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
} = {}) => {
  const service = scrapbookService || createScrapbookService()
  const imageController = createScrapbookImageController({
    scrapbookImageService: service,
  })
  const journalController = createScrapbookJournalController({
    scrapbookJournalService: service,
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

  // Private scrapbook reads and writes require a verified account.
  const protectScrapbookWrite = [
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
  ]

  const router = express.Router()

  // Public platform scrapbook feed: readable by anyone, returns only public
  // scrapbooks across all active users, ordered newest first.
  router.get('/public', journalController.listPublic)

  // Authenticated user's own scrapbooks (both private and public).
  router.get('/mine', authenticate, requireVerifiedEmail, journalController.list)

  // Backwards-compatible owner listing route.
  router.get('/', authenticate, requireVerifiedEmail, journalController.list)

  router.post('/', ...protectScrapbookWrite, journalController.create)

  // Public scrapbooks can be viewed by anyone; private scrapbooks can only be
  // viewed by their verified owner.
  router.get(
    '/:journalId',
    optionalAuthenticate,
    optionalVerifiedSession,
    journalController.get,
  )

  router.patch(
    '/:journalId',
    ...protectScrapbookWrite,
    journalController.update,
  )

  router.delete(
    '/:journalId',
    ...protectScrapbookWrite,
    journalController.delete,
  )

  router.patch(
    '/:journalId/visibility',
    ...protectScrapbookWrite,
    journalController.setVisibility,
  )

  router.post(
    '/:journalId/trip',
    ...protectScrapbookWrite,
    journalController.linkTrip,
  )

  router.delete(
    '/:journalId/trip',
    ...protectScrapbookWrite,
    journalController.unlinkTrip,
  )

  // Listing a journal's images is open for public scrapbooks and restricted to
  // the verified owner for private scrapbooks.
  router.get(
    '/:journalId/images',
    optionalAuthenticate,
    optionalVerifiedSession,
    imageController.list,
  )

  router.post(
    '/:journalId/images',
    ...protectScrapbookWrite,
    scrapbookImageUpload,
    imageController.upload,
  )

  // The static /reorder route is registered before the parameterized
  // /:imageId route so it is never mistaken for an image ID.
  router.patch(
    '/:journalId/images/reorder',
    ...protectScrapbookWrite,
    imageController.reorder,
  )

  router.patch(
    '/:journalId/images/:imageId',
    ...protectScrapbookWrite,
    imageController.update,
  )

  router.delete(
    '/:journalId/images/:imageId',
    ...protectScrapbookWrite,
    imageController.delete,
  )

  return router
}

const scrapbooksRouter = createScrapbooksRouter()

module.exports = scrapbooksRouter
module.exports.createScrapbooksRouter = createScrapbooksRouter
