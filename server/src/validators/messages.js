'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')
const { MessageValidationError } = require('../utils/messageErrors')

const uuidSchema = z
  .string({ message: 'A valid identifier is required.' })
  .uuid('Must be a valid UUID.')

const messageBodySchema = z
  .string({ message: 'Message body is required.' })
  .trim()
  .min(1, 'Message cannot be empty.')
  .max(2000, 'Message must be at most 2000 characters.')

const startConversationSchema = z.object({
  recipientId: uuidSchema,
  body: z
    .preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      messageBodySchema.optional(),
    )
    .optional(),
})

const sendMessageSchema = z.object({
  body: messageBodySchema,
})

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

const recipientSearchSchema = z.object({
  search: z
    .string()
    .trim()
    .max(100, 'Search query must be at most 100 characters.')
    .optional()
    .default(''),
  limit: z.coerce.number().int().min(1).max(30).default(15),
})

const parseOrThrow = (schema, data) => {
  try {
    return parseWith(schema, data)
  } catch (err) {
    if (err.code === 'VALIDATION_ERROR') {
      throw new MessageValidationError(err.message, err.details)
    }
    throw err
  }
}

module.exports = {
  parseConversationId: (value) => parseOrThrow(uuidSchema, value),
  parseStartConversation: (body) => parseOrThrow(startConversationSchema, body || {}),
  parseSendMessage: (body) => parseOrThrow(sendMessageSchema, body || {}),
  parseMessagePagination: (query) => parseOrThrow(paginationSchema, query || {}),
  parseRecipientSearch: (query) => parseOrThrow(recipientSearchSchema, query || {}),
}
