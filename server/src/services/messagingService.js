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
} = require('../utils/messageErrors')
const { getBlockedUserIds, isBlockedBetween } = require('./blockService')

const OFFLINE_ACTIVE_WINDOW_MS = 5 * 60 * 1000
const EMAIL_ALERT_COOLDOWN_MS = 30 * 60 * 1000

const isOfficialSystemUser = (user) => {
  if (!user || typeof user !== 'object') return false
  return (
    user.username === OFFICIAL_SYSTEM_USERNAME ||
    user.email === SYSTEM_USER_EMAIL
  )
}

const getConversationStatus = (conversation) => {
  if (!conversation) return 'accepted'
  if (conversation.isSystemConversation) return 'accepted'
  return conversation.status || 'accepted'
}

const getAlertFieldForRecipient = (participantOneId, recipientId) =>
  participantOneId === recipientId
    ? 'participantOneLastEmailAlertAt'
    : 'participantTwoLastEmailAlertAt'

const isUserOfflineForEmailAlert = (user, nowMs) => {
  if (!user || !user.lastActiveAt) return true
  const activeMs = new Date(user.lastActiveAt).getTime()
  if (!Number.isFinite(activeMs)) return true
  return nowMs - activeMs > OFFLINE_ACTIVE_WINDOW_MS
}

const shouldSendOfflineEmailAlert = ({ recipient, lastAlertAt, nowDate }) => {
  if (!recipient || recipient.status !== 'active') return false
  if (isOfficialSystemUser(recipient)) return false
  if (!recipient.email || !String(recipient.email).trim()) return false
  if (!recipient.emailVerifiedAt) return false

  const prefs = normalizeUserPreferences(recipient.preferences)
  if (prefs.emailMessageAlerts === false) return false

  const nowMs = nowDate instanceof Date ? nowDate.getTime() : Date.now()
  if (!isUserOfflineForEmailAlert(recipient, nowMs)) return false

  if (lastAlertAt) {
    const lastAlertMs = new Date(lastAlertAt).getTime()
    if (
      Number.isFinite(lastAlertMs) &&
      nowMs - lastAlertMs < EMAIL_ALERT_COOLDOWN_MS
    ) {
      return false
    }
  }

  return true
}

const createMessagingService = ({
  User,
  Conversation,
  DirectMessage,
  TourGuideProfile,
  Follow,
  UserBlock,
  emailService,
  now = () => new Date(),
} = {}) => {
  const resolveEmailService = () => {
    if (emailService !== undefined) return emailService
    if (User && Conversation && DirectMessage) return null
    return require('./emailService').emailService
  }

  const dispatchOfflineEmailAlert = ({
    recipient,
    sender,
    preview,
    conversationId,
    kind,
  }) => {
    const mailer = resolveEmailService()
    if (!mailer || typeof mailer.sendMessageAlertEmail !== 'function') return
    Promise.resolve()
      .then(() =>
        mailer.sendMessageAlertEmail({
          recipient,
          sender,
          preview,
          conversationId,
          kind,
        }),
      )
      .catch((err) => {
        console.warn(
          '[messaging] failed to send offline email alert:',
          err?.code || err?.message || 'unknown error',
        )
      })
  }
  const getModels = () => {
    if (User && Conversation && DirectMessage) {
      return {
        User,
        Conversation,
        DirectMessage,
        TourGuideProfile: TourGuideProfile ?? null,
        Follow: Follow ?? null,
        UserBlock: UserBlock ?? null,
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
      UserBlock: UserBlock !== undefined ? UserBlock : registry.UserBlock,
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
    if (prefs.allowPrivateMessages === false) {
      throw new PrivateMessagesDisabledError()
    }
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
    const [rows, blockedIds] = await Promise.all([
      models.Conversation.findAll({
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
      }),
      getBlockedUserIds(userId, { UserBlock: models.UserBlock }),
    ])

    const acceptedRows = []
    const incomingRequestRows = []
    const outgoingRequestRows = []

    for (const row of rows) {
      const otherId =
        row.participantOneId === userId ? row.participantTwoId : row.participantOneId
      if (!row.isSystemConversation && otherId && blockedIds.has(otherId)) {
        continue
      }
      const status = getConversationStatus(row)
      if (row.isSystemConversation || status === 'accepted') {
        acceptedRows.push(row)
      } else if (status === 'pending') {
        if (row.requestedById === userId) {
          outgoingRequestRows.push(row)
        } else {
          incomingRequestRows.push(row)
        }
      }
    }

    const acceptedIds = acceptedRows.map((row) => row.id)
    const unreadMap = await countUnreadByConversation(models, acceptedIds, userId)

    let unreadCount = 0
    const conversations = acceptedRows.map((row) => {
      const threadUnread = unreadMap.get(row.id) || 0
      unreadCount += threadUnread
      return toSafeConversation(row, {
        viewerUserId: userId,
        unreadCount: threadUnread,
      })
    })

    const incomingRequests = incomingRequestRows.map((row) =>
      toSafeConversation(row, { viewerUserId: userId, unreadCount: 1 }),
    )
    const outgoingRequests = outgoingRequestRows.map((row) =>
      toSafeConversation(row, { viewerUserId: userId, unreadCount: 0 }),
    )

    const pendingRequestCount = incomingRequests.length

    return {
      conversations,
      incomingRequests,
      outgoingRequests,
      unreadCount,
      pendingRequestCount,
      totalUnreadCount: unreadCount + pendingRequestCount,
    }
  }

  const getUnreadCount = async (userId) => {
    const models = getModels()
    const [userConversations, blockedIds] = await Promise.all([
      models.Conversation.findAll({
        where: {
          [Op.or]: [
            { participantOneId: userId },
            { participantTwoId: userId },
          ],
        },
        attributes: [
          'id',
          'participantOneId',
          'participantTwoId',
          'isSystemConversation',
          'status',
          'requestedById',
        ],
      }),
      getBlockedUserIds(userId, { UserBlock: models.UserBlock }),
    ])

    if (!userConversations.length) {
      return {
        unreadCount: 0,
        unreadMessageCount: 0,
        pendingRequestCount: 0,
      }
    }

    const acceptedIds = []
    let pendingRequestCount = 0

    for (const conv of userConversations) {
      const otherId =
        conv.participantOneId === userId ? conv.participantTwoId : conv.participantOneId
      if (!conv.isSystemConversation && otherId && blockedIds.has(otherId)) {
        continue
      }
      const status = getConversationStatus(conv)
      if (conv.isSystemConversation || status === 'accepted') {
        acceptedIds.push(conv.id)
      } else if (status === 'pending' && conv.requestedById !== userId) {
        pendingRequestCount += 1
      }
    }

    let unreadMessageCount = 0
    if (acceptedIds.length > 0) {
      unreadMessageCount =
        Number(
          await models.DirectMessage.count({
            where: {
              conversationId: { [Op.in]: acceptedIds },
              senderId: { [Op.ne]: userId },
              readAt: { [Op.is]: null },
            },
          }),
        ) || 0
    }

    return {
      unreadCount: unreadMessageCount + pendingRequestCount,
      unreadMessageCount,
      pendingRequestCount,
    }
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

    const status = getConversationStatus(conversation)
    // Mark incoming messages read automatically for accepted / system threads.
    if (conversation.isSystemConversation || status === 'accepted') {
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
    }

    const offset = (page - 1) * limit
    const { rows, count } = await models.DirectMessage.findAndCountAll({
      where: { conversationId },
      include: [buildParticipantInclude('sender', models)],
      order: [['createdAt', 'DESC']],
      limit,
      offset,
    })

    const chronological = [...rows].reverse()
    const total = Number(count) || 0
    const totalPages = Math.max(1, Math.ceil(total / limit))

    const isPendingIncoming =
      !conversation.isSystemConversation &&
      status === 'pending' &&
      conversation.requestedById !== userId

    const otherParticipantId =
      conversation.participantOneId === userId
        ? conversation.participantTwoId
        : conversation.participantOneId
    const isBlocked =
      !conversation.isSystemConversation &&
      Boolean(
        await isBlockedBetween(userId, otherParticipantId, {
          UserBlock: models.UserBlock,
        }),
      )

    return {
      conversation: toSafeConversation(conversation, {
        viewerUserId: userId,
        unreadCount: isPendingIncoming ? 1 : 0,
        isBlocked,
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

    if (
      !isOfficialSystemUser(recipient) &&
      (await isBlockedBetween(senderId, recipientId, { UserBlock: models.UserBlock }))
    ) {
      throw new UserBlockedMessagingError()
    }

    if (isOfficialSystemUser(recipient)) {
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
      // Enforce recipient privacy settings before creating a brand-new request.
      assertMessagingAllowed({ sender, recipient, conversation: null })

      if (!body || !String(body).trim()) {
        throw new MessageValidationError(
          'Please write an introductory message to send a chat request.',
        )
      }

      const timestamp = now()
      const mailer = resolveEmailService()
      const alertField = getAlertFieldForRecipient(participantOneId, recipient.id)
      const sendRequestAlert =
        Boolean(mailer) &&
        shouldSendOfflineEmailAlert({
          recipient,
          lastAlertAt: null,
          nowDate: timestamp,
        })

      try {
        conversation = await models.Conversation.create({
          participantOneId,
          participantTwoId,
          isSystemConversation: false,
          status: 'pending',
          requestedById: senderId,
          respondedAt: null,
          lastMessageAt: timestamp,
          lastMessagePreview: buildMessagePreview(body),
          ...(sendRequestAlert ? { [alertField]: timestamp } : {}),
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

      const msg = await models.DirectMessage.create({
        conversationId: conversation.id,
        senderId,
        body,
        readAt: null,
      })

      if (sendRequestAlert) {
        dispatchOfflineEmailAlert({
          recipient,
          sender,
          preview: body,
          conversationId: conversation.id,
          kind: 'request',
        })
      }

      const hydrated =
        (await loadConversationWithParticipants(models, conversation.id)) ||
        conversation

      const plainMsg =
        typeof msg.get === 'function' ? msg.get({ plain: true }) : { ...msg }

      return {
        conversation: toSafeConversation(hydrated, {
          viewerUserId: senderId,
          unreadCount: 0,
        }),
        message: toSafeDirectMessage(
          { ...plainMsg, sender },
          { viewerUserId: senderId },
        ),
      }
    }

    // Existing conversation found
    const status = getConversationStatus(conversation)
    let createdMessage = null

    if (body) {
      if (conversation.isSystemConversation) {
        throw new SystemConversationReadOnlyError()
      }
      if (status === 'pending') {
        throw new ChatRequestPendingError()
      }
      if (status === 'declined') {
        throw new ChatRequestDeclinedError()
      }

      assertMessagingAllowed({ sender, recipient, conversation })

      const timestamp = now()
      const msg = await models.DirectMessage.create({
        conversationId: conversation.id,
        senderId,
        body,
        readAt: null,
      })

      const mailer = resolveEmailService()
      const alertField = getAlertFieldForRecipient(
        conversation.participantOneId,
        recipient.id,
      )
      const sendReplyAlert =
        Boolean(mailer) &&
        shouldSendOfflineEmailAlert({
          recipient,
          lastAlertAt: conversation[alertField],
          nowDate: timestamp,
        })

      conversation.lastMessageAt = timestamp
      conversation.lastMessagePreview = buildMessagePreview(body)
      if (sendReplyAlert) {
        conversation[alertField] = timestamp
      }
      if (typeof conversation.save === 'function') {
        await conversation.save()
      }

      if (sendReplyAlert) {
        dispatchOfflineEmailAlert({
          recipient,
          sender,
          preview: body,
          conversationId: conversation.id,
          kind: 'reply',
        })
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

    const status = getConversationStatus(conversation)
    if (status === 'pending') {
      throw new ChatRequestPendingError()
    }
    if (status === 'declined') {
      throw new ChatRequestDeclinedError()
    }

    const recipientId =
      conversation.participantOneId === senderId
        ? conversation.participantTwoId
        : conversation.participantOneId

    if (await isBlockedBetween(senderId, recipientId, { UserBlock: models.UserBlock })) {
      throw new UserBlockedMessagingError()
    }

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

    const mailer = resolveEmailService()
    const alertField = getAlertFieldForRecipient(
      conversation.participantOneId,
      recipient.id,
    )
    const sendReplyAlert =
      Boolean(mailer) &&
      shouldSendOfflineEmailAlert({
        recipient,
        lastAlertAt: conversation[alertField],
        nowDate: timestamp,
      })

    conversation.lastMessageAt = timestamp
    conversation.lastMessagePreview = buildMessagePreview(body)
    if (sendReplyAlert) {
      conversation[alertField] = timestamp
    }
    if (typeof conversation.save === 'function') {
      await conversation.save()
    }

    if (sendReplyAlert) {
      dispatchOfflineEmailAlert({
        recipient,
        sender,
        preview: body,
        conversationId: conversation.id,
        kind: 'reply',
      })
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

  const respondToRequest = async (userId, conversationId, nextStatus) => {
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
    if (conversation.isSystemConversation) {
      throw new SystemConversationReadOnlyError()
    }

    const currentStatus = getConversationStatus(conversation)
    if (currentStatus !== 'pending') {
      throw new ChatRequestNotPendingError()
    }
    if (conversation.requestedById === userId) {
      throw new ChatRequestActionForbiddenError()
    }

    const otherParticipantId =
      conversation.participantOneId === userId
        ? conversation.participantTwoId
        : conversation.participantOneId
    if (
      nextStatus === 'accepted' &&
      (await isBlockedBetween(userId, otherParticipantId, {
        UserBlock: models.UserBlock,
      }))
    ) {
      throw new UserBlockedMessagingError()
    }

    const timestamp = now()
    conversation.status = nextStatus
    conversation.respondedAt = timestamp
    if (typeof conversation.save === 'function') {
      await conversation.save()
    }

    if (nextStatus === 'accepted') {
      // Mark the initial intro message as read when the recipient accepts.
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
    }

    const hydrated =
      (await loadConversationWithParticipants(models, conversation.id)) ||
      conversation

    return {
      conversation: toSafeConversation(hydrated, {
        viewerUserId: userId,
        unreadCount: 0,
      }),
    }
  }

  const acceptRequest = (userId, conversationId) =>
    respondToRequest(userId, conversationId, 'accepted')

  const declineRequest = (userId, conversationId) =>
    respondToRequest(userId, conversationId, 'declined')

  const searchRecipients = async (viewerUserId, { search = '', limit = 15 } = {}) => {
    const models = getModels()
    const blockedIds = await getBlockedUserIds(viewerUserId, {
      UserBlock: models.UserBlock,
    })
    const excludedIds = [viewerUserId, ...blockedIds]
    const where = {
      id: excludedIds.length > 1 ? { [Op.notIn]: excludedIds } : { [Op.ne]: viewerUserId },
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
      attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES],
      include,
      order: [['createdAt', 'DESC']],
      limit,
    })

    return {
      recipients: users
        .filter((u) => u.id !== viewerUserId && !isOfficialSystemUser(u) && !blockedIds.has(u.id))
        .map((u) => {
          const prefs = normalizeUserPreferences(u.preferences)
          return {
            ...toPublicProfile(u),
            allowPrivateMessages: prefs.allowPrivateMessages,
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
    acceptRequest,
    declineRequest,
    markConversationRead,
    searchRecipients,
  }
}

const messagingService = createMessagingService()

module.exports = {
  createMessagingService,
  messagingService,
}
