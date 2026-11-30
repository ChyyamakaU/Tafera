'use strict'

const { Op } = require('sequelize')
const {
  PUBLIC_PROFILE_QUERY_ATTRIBUTES,
  resolveIsIdentityVerified,
  toPublicProfile,
} = require('../utils/safeUser')
const { normalizeUserPreferences } = require('../utils/userPreferences')
const {
  OFFICIAL_SYSTEM_USERNAME,
  toSafeConversation,
  toSafeDirectMessage,
} = require('../utils/safeMessage')
const {
  SYSTEM_USER_EMAIL,
  buildMessagePreview,
  canonicalParticipants,
} = require('./welcomeMessageService')
const {
  CannotMessageSelfError,
  ConversationNotFoundError,
  RecipientNotFoundError,
  ConversationForbiddenError,
  SystemConversationReadOnlyError,
  VerifiedMembersOnlyError,
} = require('../utils/messageErrors')

const isOfficialSystemUser = (user) => {
  if (!user || typeof user !== 'object') return false
  return (
    user.username === OFFICIAL_SYSTEM_USERNAME ||
    user.email === SYSTEM_USER_EMAIL
  )
}

const createMessagingService = ({
  User,
  Conversation,
  DirectMessage,
  TourGuideProfile,
  Follow,
  now = () => new Date(),
} = {}) => {
  const getModels = () => {
    if (User && Conversation && DirectMessage) {
      return {
        User,
        Conversation,
        DirectMessage,
        TourGuideProfile: TourGuideProfile ?? null,
        Follow: Follow ?? null,
      }
    }
    const registry = require('../models')
    return {
      User: User || registry.User,
      Conversation: Conversation || registry.Conversation,
      DirectMessage: DirectMessage || registry.DirectMessage,
      TourGuideProfile:
        TourGuideProfile !== undefined
          ? TourGuideProfile
          : registry.TourGuideProfile,
      Follow: Follow !== undefined ? Follow : registry.Follow,
    }
  }

  const buildParticipantInclude = (alias, models) => {
    const include = []
    if (models.TourGuideProfile) {
      include.push({
        model: models.TourGuideProfile,
        as: 'tourGuideProfile',
        attributes: ['verificationStatus'],
        required: false,
      })
    }
    return {
      model: models.User,
      as: alias,
      attributes: PUBLIC_PROFILE_QUERY_ATTRIBUTES,
      include,
    }
  }

  const countUnreadByConversation = async (models, conversationIds, viewerUserId) => {
    const map = new Map()
    if (!conversationIds.length) return map

    const unreadRows = await models.DirectMessage.findAll({
      where: {
        conversationId: { [Op.in]: conversationIds },
        senderId: { [Op.ne]: viewerUserId },
        readAt: { [Op.is]: null },
      },
      attributes: ['id', 'conversationId'],
    })

    for (const row of unreadRows) {
      const cid = row.conversationId
      map.set(cid, (map.get(cid) || 0) + 1)
    }
    return map
  }

  const assertMessagingAllowed = ({ sender, recipient, conversation }) => {
    if (conversation && conversation.isSystemConversation) {
      throw new SystemConversationReadOnlyError()
    }
    if (isOfficialSystemUser(recipient)) {
      throw new SystemConversationReadOnlyError()
    }
    const prefs = normalizeUserPreferences(recipient?.preferences)
    if (prefs.allowRequestsFromVerifiedOnly && !resolveIsIdentityVerified(sender)) {
      throw new VerifiedMembersOnlyError()
    }
  }

  const loadConversationWithParticipants = async (models, conversationId) => {
    return models.Conversation.findByPk(conversationId, {
      include: [
        buildParticipantInclude('participantOne', models),
        buildParticipantInclude('participantTwo', models),
      ],
    })
  }

  const listConversations = async (userId) => {
    const models = getModels()
    const rows = await models.Conversation.findAll({
      where: {
        [Op.or]: [
          { participantOneId: userId },
          { participantTwoId: userId },
        ],
      },
      include: [
        buildParticipantInclude('participantOne', models),
        buildParticipantInclude('participantTwo', models),
      ],
      order: [
        ['lastMessageAt', 'DESC'],
        ['updatedAt', 'DESC'],
      ],
    })

    const conversationIds = rows.map((row) => row.id)
    const unreadMap = await countUnreadByConversation(models, conversationIds, userId)

    let totalUnreadCount = 0
    const conversations = rows.map((row) => {
      const unreadCount = unreadMap.get(row.id) || 0
      totalUnreadCount += unreadCount
      return toSafeConversation(row, { viewerUserId: userId, unreadCount })
    })

    return {
      conversations,
      totalUnreadCount,
    }
  }

  const getUnreadCount = async (userId) => {
    const models = getModels()
    const userConversations = await models.Conversation.findAll({
      where: {
        [Op.or]: [
          { participantOneId: userId },
          { participantTwoId: userId },
        ],
      },
      attributes: ['id'],
    })

    if (!userConversations.length) {
      return { unreadCount: 0 }
    }

    const conversationIds = userConversations.map((c) => c.id)
    const unreadCount = await models.DirectMessage.count({
      where: {
        conversationId: { [Op.in]: conversationIds },
        senderId: { [Op.ne]: userId },
        readAt: { [Op.is]: null },
      },
    })

    return { unreadCount: Number(unreadCount) || 0 }
  }

  const markConversationRead = async (userId, conversationId) => {
    const models = getModels()
    const conversation = await models.Conversation.findByPk(conversationId)
    if (!conversation) {
      throw new ConversationNotFoundError()
    }
    if (
      conversation.participantOneId !== userId &&
      conversation.participantTwoId !== userId
    ) {
      throw new ConversationForbiddenError()
    }

    const timestamp = now()
    const result = await models.DirectMessage.update(
      { readAt: timestamp },
      {
        where: {
          conversationId,
          senderId: { [Op.ne]: userId },
          readAt: { [Op.is]: null },
        },
      },
    )

    const markedReadCount = Array.isArray(result) ? Number(result[0]) || 0 : 0
    return {
      conversationId,
      markedReadCount,
    }
  }

  const getConversationMessages = async (
    userId,
    conversationId,
    { page = 1, limit = 50 } = {},
  ) => {
    const models = getModels()
    const conversation = await loadConversationWithParticipants(
      models,
      conversationId,
    )

    if (!conversation) {
      throw new ConversationNotFoundError()
    }
    if (
      conversation.participantOneId !== userId &&
      conversation.participantTwoId !== userId
    ) {
      throw new ConversationForbiddenError()
    }

    // Mark unread incoming messages in this thread as read upon opening.
    const timestamp = now()
    await models.DirectMessage.update(
      { readAt: timestamp },
      {
        where: {
          conversationId,
          senderId: { [Op.ne]: userId },
          readAt: { [Op.is]: null },
        },
      },
    )

    const offset = (page - 1) * limit
    const { rows, count } = await models.DirectMessage.findAndCountAll({
      where: { conversationId },
      include: [buildParticipantInclude('sender', models)],
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    })

    // Return messages in chronological ascending order for chat display.
    const chronological = [...rows].reverse()
    const total = Number(count) || 0
    const totalPages = Math.max(1, Math.ceil(total / limit))

    return {
      conversation: toSafeConversation(conversation, {
        viewerUserId: userId,
        unreadCount: 0,
      }),
      messages: chronological.map((msg) =>
        toSafeDirectMessage(msg, { viewerUserId: userId }),
      ),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages,
      },
    }
  }

  const startOrGetConversation = async (senderId, { recipientId, body } = {}) => {
    if (senderId === recipientId) {
      throw new CannotMessageSelfError()
    }

    const models = getModels()
    const [sender, recipient] = await Promise.all([
      models.User.findByPk(senderId),
      models.User.findByPk(recipientId, {
        include: models.TourGuideProfile
          ? [
              {
                model: models.TourGuideProfile,
                as: 'tourGuideProfile',
                attributes: ['verificationStatus'],
                required: false,
              },
            ]
          : [],
      }),
    ])

    if (!recipient || recipient.status !== 'active') {
      throw new RecipientNotFoundError()
    }

    if (isOfficialSystemUser(recipient)) {
      // Allow opening existing read-only system thread without body,
      // but block initiating or sending a message to the official account.
      if (body) {
        throw new SystemConversationReadOnlyError()
      }
    }

    const [participantOneId, participantTwoId] = canonicalParticipants(
      senderId,
      recipientId,
    )

    let conversation = await models.Conversation.findOne({
      where: { participantOneId, participantTwoId },
    })

    if (!conversation) {
      // Enforce recipient privacy preference and system account restrictions
      // before creating a brand-new thread.
      assertMessagingAllowed({ sender, recipient, conversation: null })

      const timestamp = now()
      try {
        conversation = await models.Conversation.create({
          participantOneId,
          participantTwoId,
          isSystemConversation: false,
          lastMessageAt: body ? timestamp : null,
          lastMessagePreview: body ? buildMessagePreview(body) : null,
        })
      } catch (err) {
        if (err && err.name === 'SequelizeUniqueConstraintError') {
          conversation = await models.Conversation.findOne({
            where: { participantOneId, participantTwoId },
          })
        } else {
          throw err
        }
      }
    } else if (body) {
      assertMessagingAllowed({ sender, recipient, conversation })
    }

    let createdMessage = null
    if (body) {
      const timestamp = now()
      const msg = await models.DirectMessage.create({
        conversationId: conversation.id,
        senderId,
        body,
        readAt: null,
      })

      conversation.lastMessageAt = timestamp
      conversation.lastMessagePreview = buildMessagePreview(body)
      if (typeof conversation.save === 'function') {
        await conversation.save()
      }

      const plainMsg =
        typeof msg.get === 'function' ? msg.get({ plain: true }) : { ...msg }
      createdMessage = toSafeDirectMessage(
        { ...plainMsg, sender },
        { viewerUserId: senderId },
      )
    }

    const hydrated =
      (await loadConversationWithParticipants(models, conversation.id)) ||
      conversation

    const unreadMap = await countUnreadByConversation(
      models,
      [hydrated.id],
      senderId,
    )

    return {
      conversation: toSafeConversation(hydrated, {
        viewerUserId: senderId,
        unreadCount: unreadMap.get(hydrated.id) || 0,
      }),
      message: createdMessage,
    }
  }

  const sendMessage = async (senderId, conversationId, { body }) => {
    const models = getModels()
    const conversation = await models.Conversation.findByPk(conversationId)

    if (!conversation) {
      throw new ConversationNotFoundError()
    }
    if (
      conversation.participantOneId !== senderId &&
      conversation.participantTwoId !== senderId
    ) {
      throw new ConversationForbiddenError()
    }
    if (conversation.isSystemConversation) {
      throw new SystemConversationReadOnlyError()
    }

    const recipientId =
      conversation.participantOneId === senderId
        ? conversation.participantTwoId
        : conversation.participantOneId

    const [sender, recipient] = await Promise.all([
      models.User.findByPk(senderId),
      models.User.findByPk(recipientId),
    ])

    if (!recipient || recipient.status !== 'active') {
      throw new RecipientNotFoundError()
    }

    assertMessagingAllowed({ sender, recipient, conversation })

    const timestamp = now()
    const msg = await models.DirectMessage.create({
      conversationId: conversation.id,
      senderId,
      body,
      readAt: null,
    })

    conversation.lastMessageAt = timestamp
    conversation.lastMessagePreview = buildMessagePreview(body)
    if (typeof conversation.save === 'function') {
      await conversation.save()
    }

    const hydrated =
      (await loadConversationWithParticipants(models, conversation.id)) ||
      conversation

    const plainMsg =
      typeof msg.get === 'function' ? msg.get({ plain: true }) : { ...msg }

    return {
      message: toSafeDirectMessage(
        { ...plainMsg, sender },
        { viewerUserId: senderId },
      ),
      conversation: toSafeConversation(hydrated, {
        viewerUserId: senderId,
        unreadCount: 0,
      }),
    }
  }

  const searchRecipients = async (viewerUserId, { search = '', limit = 15 } = {}) => {
    const models = getModels()
    const where = {
      id: { [Op.ne]: viewerUserId },
      status: 'active',
      username: { [Op.or]: [{ [Op.is]: null }, { [Op.ne]: OFFICIAL_SYSTEM_USERNAME }] },
    }

    const trimmed = String(search || '').trim()
    if (trimmed) {
      const pattern = `%${trimmed}%`
      where[Op.and] = [
        {
          [Op.or]: [
            { fullName: { [Op.iLike]: pattern } },
            { username: { [Op.iLike]: pattern } },
            { city: { [Op.iLike]: pattern } },
            { state: { [Op.iLike]: pattern } },
          ],
        },
      ]
    }

    const include = models.TourGuideProfile
      ? [
          {
            model: models.TourGuideProfile,
            as: 'tourGuideProfile',
            attributes: ['verificationStatus'],
            required: false,
          },
        ]
      : []

    const users = await models.User.findAll({
      where,
      attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES, 'preferences'],
      include,
      order: [['createdAt', 'DESC']],
      limit,
    })

    return {
      recipients: users
        .filter((u) => !isOfficialSystemUser(u))
        .map((u) => {
          const prefs = normalizeUserPreferences(u.preferences)
          return {
            ...toPublicProfile(u),
            allowRequestsFromVerifiedOnly: prefs.allowRequestsFromVerifiedOnly,
          }
        }),
    }
  }

  return {
    listConversations,
    getUnreadCount,
    getConversationMessages,
    startOrGetConversation,
    sendMessage,
    markConversationRead,
    searchRecipients,
  }
}

const messagingService = createMessagingService()

module.exports = {
  createMessagingService,
  messagingService,
}
