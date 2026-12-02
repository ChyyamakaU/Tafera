'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createBlockService } = require('../services/blockService')
const { createBlockController } = require('../controllers/blockController')
const { createAuthenticate } = require('../middlewares/authenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')

const createBlocksRouter = ({
  blockService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
} = {}) => {
  const service = blockService || createBlockService()
  const controller = createBlockController({ blockService: service })
  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const csrfProtection = createCsrfProtection()

  const router = express.Router()

  router.get('/', authenticate, controller.list)
  router.post('/:userId', authenticate, csrfProtection, controller.block)
  router.delete('/:userId', authenticate, csrfProtection, controller.unblock)

  return router
}

const blocksRouter = createBlocksRouter()

module.exports = blocksRouter
module.exports.createBlocksRouter = createBlocksRouter
