'use strict'

const { createPagination } = require('../utils/pagination')
const {
  PUBLIC_PROFILE_QUERY_ATTRIBUTES,
} = require('../utils/safeUser')
const { toNotification } = require('../utils/safeNotification')
const {
  NotificationNotFoundError,
} = require('../utils/notificationErrors')

const createNotificationService = ({
  Notification,
  User,
  TourGuideProfile,
  Comment,
} = {}) => {
  const notificationModel =
    Notification || require('../models').Notification
  const userModel = User || require('../models').User
  const tourGuideModel =
    TourGuideProfile !== undefined
      ? TourGuideProfile
      : User
        ? null
        : require('../models').TourGuideProfile
  const commentModel =
    Comment !== undefined
      ? Comment
      : Notification
        ? null
        : require('../models').Comment

  const actorInclude = {
    model: userModel,
    as: 'actor',
    attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES, 'status'],
    ...(tourGuideModel
      ? {
          include: [
            {
              model: tourGuideModel,
              as: 'tourGuideProfile',
              attributes: ['verificationStatus'],
              required: false,
            },
          ],
        }
      : {}),
    required: false,
  }

  const normalizeLegacyCommentRefs = async (serializedItems) => {
    if (!commentModel || typeof commentModel.findAll !== 'function') {
      return serializedItems
    }
    const legacyCommentIds = serializedItems
      .filter(
        (item) =>
          item &&
          item.type === 'post_comment' &&
          item.referenceType === 'comment' &&
          item.referenceId,
      )
      .map((item) => item.referenceId)

    if (legacyCommentIds.length === 0) return serializedItems

    try {
      const comments = await commentModel.findAll({
        where: { id: legacyCommentIds },
        attributes: ['id', 'postId'],
      })
      const postIdByCommentId = new Map(
        comments.map((c) => [c.id, c.postId]),
      )
      return serializedItems.map((item) => {
        if (
          item &&
          item.type === 'post_comment' &&
          item.referenceType === 'comment' &&
          postIdByCommentId.has(item.referenceId)
        ) {
          return {
            ...item,
            referenceType: 'post',
            referenceId: postIdByCommentId.get(item.referenceId),
          }
        }
        return item
      })
    } catch {
      return serializedItems
    }
  }

  // Every operation is scoped by the authenticated user ID supplied by the
  // caller. A notification belonging to another user is indistinguishable
  // from a missing notification.
  const listNotifications = async (userId, filters = {}) => {
    const where = { userId }
    const page = filters.page ?? 1
    const limit = filters.limit ?? 20

    if (filters.unreadOnly === true) {
      where.isRead = false
    }

    const { count, rows } = await notificationModel.findAndCountAll({
      where,
      include: [actorInclude],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit,
      offset: (page - 1) * limit,
      distinct: true,
    })

    const serialized = await normalizeLegacyCommentRefs(rows.map(toNotification))

    return {
      notifications: serialized,
      pagination: createPagination({
        page,
        limit,
        total: count,
      }),
    }
  }

  const getUnreadCount = async (userId) => {
    const unreadCount = await notificationModel.count({
      where: { userId, isRead: false },
    })

    return { unreadCount }
  }

  const findOwnedNotification = async (userId, notificationId) => {
    const notification = await notificationModel.findOne({
      where: { id: notificationId, userId },
      include: [actorInclude],
    })

    if (!notification) {
      throw new NotificationNotFoundError()
    }

    return notification
  }

  const markNotificationAsRead = async (userId, notificationId) => {
    const notification = await findOwnedNotification(
      userId,
      notificationId,
    )

    // Re-marking an already-read notification is a no-op so the original
    // readAt timestamp is preserved.
    if (!notification.isRead) {
      await notification.update({
        isRead: true,
        readAt: new Date(),
      })
    }

    return toNotification(notification)
  }

  const markAllNotificationsAsRead = async (userId) => {
    const [updatedCount] = await notificationModel.update(
      {
        isRead: true,
        readAt: new Date(),
      },
      {
        where: { userId, isRead: false },
      },
    )

    return { updatedCount }
  }

  return {
    getUnreadCount,
    listNotifications,
    markAllNotificationsAsRead,
    markNotificationAsRead,
  }
}

const notificationService = createNotificationService()

module.exports = {
  createNotificationService,
  notificationService,
}
