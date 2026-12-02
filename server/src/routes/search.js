'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createSearchService } = require('../services/searchService')
const { createSearchController } = require('../controllers/searchController')
const { createAuthenticate } = require('../middlewares/authenticate')
const {
  createRequireVerifiedEmail,
} = require('../middlewares/requireVerifiedEmail')

const createSearchRouter = ({
  searchService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
} = {}) => {
  const service = searchService || createSearchService()
  const controller = createSearchController({ searchService: service })
  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const requireVerifiedEmail = createRequireVerifiedEmail({ User })

  const router = express.Router()

  router.get('/', authenticate, requireVerifiedEmail, controller.search)
  router.get(
    '/destinations',
    authenticate,
    requireVerifiedEmail,
    controller.popularDestinations,
  )

  return router
}

const searchRouter = createSearchRouter()

module.exports = searchRouter
module.exports.createSearchRouter = createSearchRouter
