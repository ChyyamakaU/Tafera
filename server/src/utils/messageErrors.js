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

class PrivateMessagesDisabledError extends MessageError {
  constructor() {
    super('This member has paused private messages.', {
      status: 403,
      code: 'PRIVATE_MESSAGES_DISABLED',
    })
  }
}

class ChatRequestPendingError extends MessageError {
  constructor() {
    super('Waiting for the recipient to accept your chat request.', {
      status: 403,
      code: 'CHAT_REQUEST_PENDING',
    })
  }
}

class ChatRequestDeclinedError extends MessageError {
  constructor() {
    super('This chat request was declined.', {
      status: 403,
      code: 'CHAT_REQUEST_DECLINED',
    })
  }
}

class ChatRequestActionForbiddenError extends MessageError {
  constructor() {
    super('Only the recipient of a pending chat request can respond to it.', {
      status: 403,
      code: 'CHAT_REQUEST_ACTION_FORBIDDEN',
    })
  }
}

class ChatRequestNotPendingError extends MessageError {
  constructor() {
    super('This chat request is no longer pending.', {
      status: 409,
      code: 'CHAT_REQUEST_NOT_PENDING',
    })
  }
}

class UserBlockedMessagingError extends MessageError {
  constructor() {
    super('Messaging is unavailable because one of you has blocked the other.', {
      status: 403,
      code: 'USER_BLOCKED',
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
  PrivateMessagesDisabledError,
  ChatRequestPendingError,
  ChatRequestDeclinedError,
  ChatRequestActionForbiddenError,
  ChatRequestNotPendingError,
  UserBlockedMessagingError,
}
