'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createGuideReviewService } = require('../services/guideReviewService')
const {
  createGuideReviewController,
} = require('../controllers/guideReviewController')
const { createAuthenticate } = require('../middlewares/authenticate')
const {
  createOptionalAuthenticate,
} = require('../middlewares/optionalAuthenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')

const createGuidesRouter = ({
  guideReviewService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
} = {}) => {
  const service = guideReviewService || createGuideReviewService()
  const controller = createGuideReviewController({
    guideReviewService: service,
  })
  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const optionalAuthenticate = createOptionalAuthenticate({
    User,
    sessions,
    nodeEnv,
  })
  const csrfProtection = createCsrfProtection()

  const router = express.Router()

  router.get('/:guideUserId/reviews', optionalAuthenticate, controller.list)
  router.post(
    '/:guideUserId/reviews',
    authenticate,
    csrfProtection,
    controller.upsert,
  )
  router.delete(
    '/:guideUserId/reviews/me',
    authenticate,
    csrfProtection,
    controller.removeMine,
  )

  return router
}

const guidesRouter = createGuidesRouter()

module.exports = guidesRouter
module.exports.createGuidesRouter = createGuidesRouter
