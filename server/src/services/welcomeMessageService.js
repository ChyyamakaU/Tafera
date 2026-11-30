'use strict'

const { OFFICIAL_SYSTEM_USERNAME } = require('../utils/safeMessage')

const SYSTEM_USER_EMAIL = 'welcome@tafera.app'
const SYSTEM_USER_FULL_NAME = 'Tafera Team'
const SYSTEM_USER_BIO =
  'Official announcements and welcome updates from the Tafera team.'
// Non-Argon2 sentinel hash: fails passwordService.verifyPassword so the system
// account can never authenticate via password login.
const SYSTEM_UNUSABLE_PASSWORD_HASH = '!system-account-login-disabled!'

const extractFirstName = (fullName) => {
  if (typeof fullName !== 'string') return 'Traveler'
  const trimmed = fullName.trim()
  if (!trimmed) return 'Traveler'
  const firstToken = trimmed.split(/\s+/)[0]
  return firstToken || 'Traveler'
}

const buildWelcomeMessageBody = (fullName) => {
  const firstName = extractFirstName(fullName)
  return [
    `Welcome to Tafera, ${firstName}!`,
    '',
    'We’re glad to have you here. Tafera is built to help you discover Nigeria, plan memorable trips, and connect with a trusted community of travelers.',
    '',
    'Here’s how to get started:',
    '- Explore & Plan: Browse destinations across Nigeria, create your own personal trips, and document your journeys in Scrapbooks.',
    '- Get Verified: Complete your NIN & Selfie verification in your Profile to earn your Verified Member badge, organize Group Trips, and share City Safety Updates.',
    '- Travel with Confidence: Connect with verified local Tour Guides and check live Safety Alerts before you head out.',
    '',
    'If you ever need help, check your Settings or reach out to our team. Safe travels, and welcome to the community, adventurer!',
    '',
    '— The Tafera Team',
  ].join('\n')
}

const buildMessagePreview = (body, maxLength = 140) => {
  const normalized = String(body || '')
    .replace(/\s+/g, ' ')
    .trim()
  if (normalized.length <= maxLength) return normalized
  return `${normalized.slice(0, maxLength - 3).trimEnd()}...`
}

const canonicalParticipants = (userIdA, userIdB) => {
  const a = String(userIdA)
  const b = String(userIdB)
  return a < b ? [a, b] : [b, a]
}

const createWelcomeMessageService = ({
  User,
  Conversation,
  DirectMessage,
  now = () => new Date(),
} = {}) => {
  const getModels = () => {
    if (User && Conversation && DirectMessage) {
      return { User, Conversation, DirectMessage }
    }
    const registry = require('../models')
    return {
      User: User || registry.User,
      Conversation: Conversation || registry.Conversation,
      DirectMessage: DirectMessage || registry.DirectMessage,
    }
  }

  const ensureSystemUser = async () => {
    const { User: UserModel } = getModels()
    if (!UserModel || typeof UserModel.findOne !== 'function') {
      return null
    }

    let systemUser = await UserModel.findOne({
      where: { username: OFFICIAL_SYSTEM_USERNAME },
    })

    if (!systemUser) {
      systemUser = await UserModel.findOne({
        where: { email: SYSTEM_USER_EMAIL },
      })
    }

    if (systemUser) {
      return systemUser
    }

    try {
      return await UserModel.create({
        fullName: SYSTEM_USER_FULL_NAME,
        username: OFFICIAL_SYSTEM_USERNAME,
        email: SYSTEM_USER_EMAIL,
        passwordHash: SYSTEM_UNUSABLE_PASSWORD_HASH,
        bio: SYSTEM_USER_BIO,
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: now(),
        identityVerificationStatus: 'verified',
      })
    } catch (err) {
      if (err && err.name === 'SequelizeUniqueConstraintError') {
        return UserModel.findOne({
          where: { username: OFFICIAL_SYSTEM_USERNAME },
        })
      }
      throw err
    }
  }

  const sendWelcomeMessageIfNeeded = async (user) => {
    if (!user || !user.id) {
      return { created: false, conversation: null, message: null }
    }

    if (
      user.username === OFFICIAL_SYSTEM_USERNAME ||
      user.email === SYSTEM_USER_EMAIL
    ) {
      return { created: false, conversation: null, message: null }
    }

    const { Conversation: ConversationModel, DirectMessage: DirectMessageModel } =
      getModels()

    if (
      !ConversationModel ||
      typeof ConversationModel.findOne !== 'function' ||
      !DirectMessageModel ||
      typeof DirectMessageModel.create !== 'function'
    ) {
      return { created: false, conversation: null, message: null }
    }

    const systemUser = await ensureSystemUser()
    if (!systemUser || !systemUser.id || systemUser.id === user.id) {
      return { created: false, conversation: null, message: null }
    }

    const [participantOneId, participantTwoId] = canonicalParticipants(
      systemUser.id,
      user.id,
    )

    const existing = await ConversationModel.findOne({
      where: { participantOneId, participantTwoId },
    })

    if (existing) {
      return { created: false, conversation: existing, message: null }
    }

    const timestamp = now()
    const body = buildWelcomeMessageBody(user.fullName)
    const preview = buildMessagePreview(body)

    let conversation
    try {
      conversation = await ConversationModel.create({
        participantOneId,
        participantTwoId,
        isSystemConversation: true,
        status: 'accepted',
        requestedById: null,
        respondedAt: timestamp,
        lastMessageAt: timestamp,
        lastMessagePreview: preview,
      })
    } catch (err) {
      if (err && err.name === 'SequelizeUniqueConstraintError') {
        const raced = await ConversationModel.findOne({
          where: { participantOneId, participantTwoId },
        })
        return { created: false, conversation: raced, message: null }
      }
      throw err
    }

    const message = await DirectMessageModel.create({
      conversationId: conversation.id,
      senderId: systemUser.id,
      body,
      readAt: null,
    })

    return { created: true, conversation, message }
  }

  return {
    ensureSystemUser,
    sendWelcomeMessageIfNeeded,
  }
}

const welcomeMessageService = createWelcomeMessageService()

module.exports = {
  SYSTEM_USER_EMAIL,
  SYSTEM_USER_FULL_NAME,
  SYSTEM_UNUSABLE_PASSWORD_HASH,
  extractFirstName,
  buildWelcomeMessageBody,
  buildMessagePreview,
  canonicalParticipants,
  createWelcomeMessageService,
  welcomeMessageService,
}
