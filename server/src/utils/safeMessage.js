'use strict'

const { toPublicProfile } = require('./safeUser')

const OFFICIAL_SYSTEM_USERNAME = 'tafera'

const toPlain = (value) => {
  if (!value || typeof value !== 'object') return null
  return typeof value.get === 'function' ? value.get({ plain: true }) : value
}

const toSafeParticipant = (user, isSystemConversation = false) => {
  const profile = toPublicProfile(user)
  if (!profile) return null
  return {
    ...profile,
    isOfficialSystem: Boolean(
      isSystemConversation || profile.username === OFFICIAL_SYSTEM_USERNAME,
    ),
  }
}

const toSafeConversation = (
  conversation,
  { viewerUserId = null, unreadCount = 0, isBlocked = false } = {},
) => {
  const source = toPlain(conversation)
  if (!source) return null

  const isOne = viewerUserId && source.participantOneId === viewerUserId
  const rawOther = isOne ? source.participantTwo : source.participantOne
  const isSystem = Boolean(source.isSystemConversation)
  const otherParticipant = toSafeParticipant(rawOther, isSystem)
  const status = isSystem ? 'accepted' : source.status || 'accepted'
  const requestedById = source.requestedById ?? null

  return {
    id: source.id,
    isSystemConversation: isSystem,
    status,
    requestedById,
    respondedAt: source.respondedAt ?? null,
    isIncomingRequest: Boolean(
      !isSystem &&
        status === 'pending' &&
        viewerUserId &&
        requestedById &&
        requestedById !== viewerUserId,
    ),
    isOutgoingRequest: Boolean(
      !isSystem &&
        status === 'pending' &&
        viewerUserId &&
        requestedById === viewerUserId,
    ),
    recipientAcceptsPrivateMessages: isSystem
      ? false
      : otherParticipant?.allowPrivateMessages !== false,
    ...(isBlocked ? { isBlocked: true } : {}),
    lastMessageAt: source.lastMessageAt ?? null,
    lastMessagePreview: source.lastMessagePreview ?? null,
    unreadCount: Number(unreadCount) || 0,
    otherParticipant,
    createdAt: source.createdAt ?? null,
    updatedAt: source.updatedAt ?? null,
  }
}

const toSafeDirectMessage = (message, { viewerUserId = null } = {}) => {
  const source = toPlain(message)
  if (!source) return null

  return {
    id: source.id,
    conversationId: source.conversationId,
    senderId: source.senderId,
    body: source.body,
    readAt: source.readAt ?? null,
    isRead: Boolean(source.readAt),
    isOwnMessage: Boolean(viewerUserId && source.senderId === viewerUserId),
    sender: toSafeParticipant(source.sender, false),
    createdAt: source.createdAt ?? null,
  }
}

module.exports = {
  OFFICIAL_SYSTEM_USERNAME,
  toSafeConversation,
  toSafeDirectMessage,
}
