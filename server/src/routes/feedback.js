'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createFeedbackService } = require('../services/feedbackService')
const { createFeedbackController } = require('../controllers/feedbackController')
const { createAuthenticate } = require('../middlewares/authenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')

const createFeedbackRouter = ({
  feedbackService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
  rateLimiter,
} = {}) => {
  const service = feedbackService || createFeedbackService()
  const controller = createFeedbackController({ feedbackService: service })
  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const csrfProtection = createCsrfProtection()

  const router = express.Router()
  const middlewares = [
    ...(rateLimiter ? [rateLimiter] : []),
    authenticate,
    csrfProtection,
  ]

  router.post('/', ...middlewares, controller.submit)

  return router
}

const feedbackRouter = createFeedbackRouter()

module.exports = feedbackRouter
module.exports.createFeedbackRouter = createFeedbackRouter
