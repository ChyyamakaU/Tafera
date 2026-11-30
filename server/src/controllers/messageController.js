'use strict'

const {
  parseConversationId,
  parseStartConversation,
  parseSendMessage,
  parseMessagePagination,
  parseRecipientSearch,
} = require('../validators/messages')
const { messagingService: defaultMessagingService } = require('../services/messagingService')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createMessageController = ({
  messagingService = defaultMessagingService,
} = {}) => ({
  listConversations: asyncHandler(async (req, res) => {
    const data = await messagingService.listConversations(req.auth.userId)
    noStore(res).status(200).json({ data })
  }),

  unreadCount: asyncHandler(async (req, res) => {
    const data = await messagingService.getUnreadCount(req.auth.userId)
    noStore(res).status(200).json({ data })
  }),

  searchRecipients: asyncHandler(async (req, res) => {
    const query = parseRecipientSearch(req.query)
    const data = await messagingService.searchRecipients(req.auth.userId, query)
    noStore(res).status(200).json({ data })
  }),

  getConversation: asyncHandler(async (req, res) => {
    const conversationId = parseConversationId(req.params.conversationId)
    const pagination = parseMessagePagination(req.query)
    const data = await messagingService.getConversationMessages(
      req.auth.userId,
      conversationId,
      pagination,
    )
    noStore(res).status(200).json({ data })
  }),

  startConversation: asyncHandler(async (req, res) => {
    const input = parseStartConversation(req.body)
    const data = await messagingService.startOrGetConversation(
      req.auth.userId,
      input,
    )
    noStore(res).status(201).json({ data })
  }),

  sendMessage: asyncHandler(async (req, res) => {
    const conversationId = parseConversationId(req.params.conversationId)
    const input = parseSendMessage(req.body)
    const data = await messagingService.sendMessage(
      req.auth.userId,
      conversationId,
      input,
    )
    noStore(res).status(201).json({ data })
  }),

  acceptRequest: asyncHandler(async (req, res) => {
    const conversationId = parseConversationId(req.params.conversationId)
    const data = await messagingService.acceptRequest(
      req.auth.userId,
      conversationId,
    )
    noStore(res).status(200).json({ data })
  }),

  declineRequest: asyncHandler(async (req, res) => {
    const conversationId = parseConversationId(req.params.conversationId)
    const data = await messagingService.declineRequest(
      req.auth.userId,
      conversationId,
    )
    noStore(res).status(200).json({ data })
  }),

  markConversationRead: asyncHandler(async (req, res) => {
    const conversationId = parseConversationId(req.params.conversationId)
    const data = await messagingService.markConversationRead(
      req.auth.userId,
      conversationId,
    )
    noStore(res).status(200).json({ data })
  }),
})

module.exports = { createMessageController }
