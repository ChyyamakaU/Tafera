'use strict'

class MessageError extends Error {
  constructor(message, { status = 400, code = 'MESSAGE_ERROR', details } = {}) {
    super(message)
    this.name = this.constructor.name
    this.status = status
    this.code = code
    this.expose = true
    if (details !== undefined) {
      this.details = details
    }
  }
}

class MessageValidationError extends MessageError {
  constructor(message = 'Invalid message input.', details) {
    super(message, {
      status: 400,
      code: 'VALIDATION_ERROR',
      details,
    })
  }
}

class CannotMessageSelfError extends MessageError {
  constructor() {
    super('You cannot start a conversation with yourself.', {
      status: 400,
      code: 'CANNOT_MESSAGE_SELF',
    })
  }
}

class ConversationNotFoundError extends MessageError {
  constructor() {
    super('Conversation not found.', {
      status: 404,
      code: 'CONVERSATION_NOT_FOUND',
    })
  }
}

class RecipientNotFoundError extends MessageError {
  constructor() {
    super('Recipient not found.', {
      status: 404,
      code: 'RECIPIENT_NOT_FOUND',
    })
  }
}

class ConversationForbiddenError extends MessageError {
  constructor() {
    super('You do not have access to this conversation.', {
      status: 403,
      code: 'CONVERSATION_FORBIDDEN',
    })
  }
}

class SystemConversationReadOnlyError extends MessageError {
  constructor() {
    super('This is an official read-only announcement thread from Tafera Team.', {
      status: 403,
      code: 'SYSTEM_CONVERSATION_READ_ONLY',
    })
  }
}

class VerifiedMembersOnlyError extends MessageError {
  constructor() {
    super('This member only accepts messages from identity-verified members.', {
      status: 403,
      code: 'VERIFIED_MEMBERS_ONLY',
    })
  }
}

module.exports = {
  MessageError,
  MessageValidationError,
  CannotMessageSelfError,
  ConversationNotFoundError,
  RecipientNotFoundError,
  ConversationForbiddenError,
  SystemConversationReadOnlyError,
  VerifiedMembersOnlyError,
}
