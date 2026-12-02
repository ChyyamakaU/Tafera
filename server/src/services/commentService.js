'use strict'

const { Op } = require('sequelize')
const { createPagination } = require('../utils/pagination')
const {
  PUBLIC_COMMENT_FIELDS,
  toComment,
} = require('../utils/safeComment')
const { PUBLIC_PROFILE_FIELDS } = require('../utils/safeUser')
const {
  CommentAccessDeniedError,
  CommentNotFoundError,
  PostNotFoundError,
} = require('../utils/socialErrors')
const {
  createNotificationCreationService,
} = require('./notificationCreationService')
const { getBlockedUserIds, isBlockedBetween } = require('./blockService')

const createCommentService = ({
  Comment,
  Post,
  User,
  UserBlock,
  Notification,
  sequelize,
  notificationCreationService,
} = {}) => {
  const commentModel = Comment || require('../models').Comment
  const postModel = Post || require('../models').Post
  const userModel = User || require('../models').User
  const userBlockModel =
    UserBlock !== undefined ? UserBlock : Comment ? null : require('../models').UserBlock
  const database =
    sequelize || commentModel.sequelize || require('../models').sequelize
  const notifications =
    notificationCreationService ||
    createNotificationCreationService({
      Notification:
        Notification || require('../models').Notification,
    })

  // Comment authors are filtered at the query level so pagination totals and
  // direct lookups never include content hidden by a suspension.
  const commentAuthorInclude = {
    model: userModel,
    as: 'author',
    attributes: [...PUBLIC_PROFILE_FIELDS, 'status'],
    where: { status: 'active' },
    required: true,
  }

  // A post is public only while its author is active. Reusing the same author
  // filter keeps comment visibility consistent with post visibility.
  const postAuthorInclude = {
    model: userModel,
    as: 'author',
    attributes: ['id'],
    where: { status: 'active' },
    required: true,
  }

  const assertPostVisible = async (postId) => {
    const post = await postModel.findOne({
      where: { id: postId },
      attributes: ['id'],
      include: [postAuthorInclude],
    })

    if (!post) {
      throw new PostNotFoundError()
    }

    return post
  }

  const findVisibleComment = async (postId, commentId) => {
    const comment = await commentModel.findOne({
      // Both identifiers are always part of the lookup, so a comment cannot be
      // reached through the ID of a different post.
      where: { id: commentId, postId },
      attributes: [...PUBLIC_COMMENT_FIELDS, 'userId'],
      include: [commentAuthorInclude],
    })

    if (!comment) {
      throw new CommentNotFoundError()
    }

    return comment
  }

  const getComment = async (postId, commentId) => {
    const comment = await findVisibleComment(postId, commentId)

    return toComment(comment)
  }

  const listComments = async (postId, filters, viewerUserId = null) => {
    const post = await assertPostVisible(postId)
    const blockedIds = viewerUserId
      ? await getBlockedUserIds(viewerUserId, { UserBlock: userBlockModel })
      : new Set()

    const postAuthorId = post.author?.id || post.userId || null
    if (viewerUserId && postAuthorId && blockedIds.has(postAuthorId)) {
      throw new PostNotFoundError()
    }

    const where = { postId }
    if (blockedIds.size > 0) {
      where.userId = { [Op.notIn]: [...blockedIds] }
    }

    const { count, rows } = await commentModel.findAndCountAll({
      where,
      attributes: [...PUBLIC_COMMENT_FIELDS],
      include: [commentAuthorInclude],
      order: [
        ['createdAt', 'ASC'],
        ['id', 'ASC'],
      ],
      limit: filters.limit,
      offset: (filters.page - 1) * filters.limit,
      distinct: true,
    })

    const visibleRows =
      blockedIds.size > 0
        ? rows.filter((row) => !blockedIds.has(row?.author?.id || row?.userId))
        : rows

    return {
      comments: visibleRows.map(toComment).filter(Boolean),
      pagination: createPagination({
        page: filters.page,
        limit: filters.limit,
        total: count,
      }),
    }
  }

  const listUserComments = async (userId, filters) => {
    const { count, rows } = await commentModel.findAndCountAll({
      where: { userId },
      attributes: [...PUBLIC_COMMENT_FIELDS],
      include: [
        commentAuthorInclude,
        {
          model: postModel,
          as: 'post',
          attributes: ['id', 'content', 'createdAt'],
          required: true,
          include: [postAuthorInclude],
        },
      ],
      order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: filters.limit,
      offset: (filters.page - 1) * filters.limit,
      distinct: true,
    })

    return {
      comments: rows.map((row) => {
        const comment = toComment(row)
        if (!comment) return null
        const post = row.get({ plain: true }).post
        return { ...comment, post: { id: post.id, content: post.content, createdAt: post.createdAt } }
      }).filter(Boolean),
      pagination: createPagination({ page: filters.page, limit: filters.limit, total: count }),
    }
  }

  const createComment = async (userId, postId, input) => {
    const post = await assertPostVisible(postId)
    const recipientId = post.author.id

    if (
      recipientId &&
      recipientId !== userId &&
      (await isBlockedBetween(userId, recipientId, { UserBlock: userBlockModel }))
    ) {
      throw new PostNotFoundError()
    }

    // Commenting on your own post is normal, but there is nobody else to
    // notify. Skip the actor lookup and notification entirely in that case.
    const notifyAuthor = recipientId !== userId
    const actor = notifyAuthor
      ? await userModel.findByPk(userId, {
          attributes: ['id', 'fullName'],
        })
      : null

    let comment

    // The comment and its notification are one unit of work. If notification
    // creation fails, the transaction rolls the comment back so a comment can
    // never exist without the notification its author should receive.
    await database.transaction(async (transaction) => {
      // auth owns the userId value; validated input can only contain content.
      comment = await commentModel.create(
        {
          ...input,
          postId,
          userId,
        },
        { transaction },
      )

      if (!notifyAuthor) return

      await notifications.createNotification({
        recipientId,
        actorId: userId,
        type: 'post_comment',
        message: `${actor.fullName} commented on your post.`,
        referenceType: 'post',
        referenceId: postId,
        transaction,
      })
    })

    return getComment(postId, comment.id)
  }

  const findMutableComment = async (userId, postId, commentId) => {
    await assertPostVisible(postId)

    const comment = await findVisibleComment(postId, commentId)

    // Comments are public, so a different author can be told that the resource
    // exists without revealing anything that is not already public.
    if (comment.userId !== userId) {
      throw new CommentAccessDeniedError()
    }

    return comment
  }

  const updateComment = async (userId, postId, commentId, input) => {
    const comment = await findMutableComment(userId, postId, commentId)

    await comment.update(input)

    return getComment(postId, commentId)
  }

  const deleteComment = async (userId, postId, commentId) => {
    const comment = await findMutableComment(userId, postId, commentId)

    await comment.destroy()
  }

  return {
    createComment,
    deleteComment,
    listComments,
    listUserComments,
    updateComment,
  }
}

const commentService = createCommentService()

module.exports = {
  createCommentService,
  commentService,
}
