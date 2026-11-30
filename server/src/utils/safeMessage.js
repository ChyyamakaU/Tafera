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
  { viewerUserId = null, unreadCount = 0 } = {},
) => {
  const source = toPlain(conversation)
  if (!source) return null

  const isOne = viewerUserId && source.participantOneId === viewerUserId
  const rawOther = isOne ? source.participantTwo : source.participantOne
  const isSystem = Boolean(source.isSystemConversation)

  return {
    id: source.id,
    isSystemConversation: isSystem,
    lastMessageAt: source.lastMessageAt ?? null,
    lastMessagePreview: source.lastMessagePreview ?? null,
    unreadCount: Number(unreadCount) || 0,
    otherParticipant: toSafeParticipant(rawOther, isSystem),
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
