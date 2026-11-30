'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createMessagingService } = require('../services/messagingService')
const { createMessageController } = require('../controllers/messageController')
const { createAuthenticate } = require('../middlewares/authenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')
const {
  createRequireVerifiedEmail,
} = require('../middlewares/requireVerifiedEmail')

const createMessagesRouter = ({
  messagingService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
} = {}) => {
  const service = messagingService || createMessagingService()
  const controller = createMessageController({ messagingService: service })
  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const csrfProtection = createCsrfProtection()
  const requireVerifiedEmail = createRequireVerifiedEmail({ User })

  const router = express.Router()

  router.get(
    '/unread-count',
    authenticate,
    requireVerifiedEmail,
    controller.unreadCount,
  )
  router.get(
    '/recipients',
    authenticate,
    requireVerifiedEmail,
    controller.searchRecipients,
  )
  router.get(
    '/conversations',
    authenticate,
    requireVerifiedEmail,
    controller.listConversations,
  )
  router.post(
    '/conversations',
    authenticate,
    requireVerifiedEmail,
    csrfProtection,
    controller.startConversation,
  )
  router.get(
    '/conversations/:conversationId',
    authenticate,
    requireVerifiedEmail,
    controller.getConversation,
  )
  router.post(
    '/conversations/:conversationId/messages',
    authenticate,
    requireVerifiedEmail,
    csrfProtection,
    controller.sendMessage,
  )
  router.post(
    '/conversations/:conversationId/accept',
    authenticate,
    requireVerifiedEmail,
    csrfProtection,
    controller.acceptRequest,
  )
  router.post(
    '/conversations/:conversationId/decline',
    authenticate,
    requireVerifiedEmail,
    csrfProtection,
    controller.declineRequest,
  )
  router.patch(
    '/conversations/:conversationId/read',
    authenticate,
    requireVerifiedEmail,
    csrfProtection,
    controller.markConversationRead,
  )

  return router
}

const messagesRouter = createMessagesRouter()

module.exports = messagesRouter
module.exports.createMessagesRouter = createMessagesRouter
