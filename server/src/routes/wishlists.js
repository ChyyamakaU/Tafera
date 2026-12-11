'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createWishlistService } = require('../services/wishlistService')
const { createWishlistController } = require('../controllers/wishlistController')
const { createAuthenticate } = require('../middlewares/authenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')

const createWishlistsRouter = ({
  wishlistService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
} = {}) => {
  const service = wishlistService || createWishlistService()
  const controller = createWishlistController({ wishlistService: service })
  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const csrfProtection = createCsrfProtection()

  const router = express.Router()

  router.get('/', authenticate, controller.list)
  router.post('/', authenticate, csrfProtection, controller.save)
  router.delete(
    '/:itemType/:itemId',
    authenticate,
    csrfProtection,
    controller.remove,
  )

  return router
}

const wishlistsRouter = createWishlistsRouter()

module.exports = wishlistsRouter
module.exports.createWishlistsRouter = createWishlistsRouter
