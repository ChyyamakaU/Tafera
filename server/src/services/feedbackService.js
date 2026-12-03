'use strict'

const { createPagination } = require('../utils/pagination')
const {
  PUBLIC_PROFILE_QUERY_ATTRIBUTES,
  toPublicProfile,
} = require('../utils/safeUser')

const MAX_USER_AGENT_LENGTH = 300

class FeedbackNotFoundError extends Error {
  constructor(message = 'Feedback item not found.') {
    super(message)
    this.name = 'FeedbackNotFoundError'
    this.status = 404
    this.code = 'FEEDBACK_NOT_FOUND'
    this.expose = true
  }
}

const truncateUserAgent = (value) => {
  if (typeof value !== 'string') return null
  const cleaned = value.trim()
  if (!cleaned) return null
  return cleaned.slice(0, MAX_USER_AGENT_LENGTH)
}

const serializeFeedback = (row, { includeAdminFields = false } = {}) => {
  if (!row) return null
  const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row

  const base = {
    id: plain.id,
    category: plain.category,
    message: plain.message,
    pageUrl: plain.pageUrl ?? null,
    status: plain.status || 'open',
    createdAt: plain.createdAt,
  }

  if (!includeAdminFields) {
    return base
  }

  return {
    ...base,
    userAgent: plain.userAgent ?? null,
    adminNote: plain.adminNote ?? null,
    reviewedBy: plain.reviewedBy ?? null,
    reviewedAt: plain.reviewedAt ?? null,
    updatedAt: plain.updatedAt,
    submitter: plain.submitter ? toPublicProfile(plain.submitter) : null,
    reviewer: plain.reviewer ? toPublicProfile(plain.reviewer) : null,
  }
}

const createFeedbackService = ({ Feedback, User } = {}) => {
  const modelsProvided = Boolean(Feedback || User)
  const loadModel = (name) => (modelsProvided ? null : require('../models')[name])

  const feedbackModel = Feedback || loadModel('Feedback')
  const userModel = User || loadModel('User')

  const buildUserIncludes = () => {
    if (!userModel) return []
    return [
      {
        model: userModel,
        as: 'submitter',
        attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES],
        required: false,
      },
      {
        model: userModel,
        as: 'reviewer',
        attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES],
        required: false,
      },
    ]
  }

  const submitFeedback = async (
    userId,
    { category = 'bug', message, pageUrl = null, userAgent = null },
  ) => {
    const created = await feedbackModel.create({
      userId: userId || null,
      category,
      message,
      pageUrl: pageUrl ?? null,
      userAgent: truncateUserAgent(userAgent),
      status: 'open',
    })

    return serializeFeedback(created, { includeAdminFields: false })
  }

  const listAdminFeedback = async ({
    page = 1,
    limit = 20,
    status,
    category,
  } = {}) => {
    const where = {}
    if (status) where.status = status
    if (category) where.category = category

    const { count, rows } = await feedbackModel.findAndCountAll({
      where,
      include: buildUserIncludes(),
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
      limit,
      offset: (page - 1) * limit,
      distinct: true,
    })

    return {
      feedback: (rows || []).map((row) =>
        serializeFeedback(row, { includeAdminFields: true }),
      ),
      pagination: createPagination({
        page,
        limit,
        total: Number(count) || 0,
      }),
    }
  }

  const updateAdminFeedback = async (
    adminUserId,
    feedbackId,
    { status, adminNote },
  ) => {
    const record = await feedbackModel.findByPk(feedbackId, {
      include: buildUserIncludes(),
    })

    if (!record) {
      throw new FeedbackNotFoundError()
    }

    const patch = {
      status,
      reviewedBy: adminUserId,
      reviewedAt: new Date(),
    }
    if (adminNote !== undefined) {
      patch.adminNote = adminNote
    }

    if (typeof record.update === 'function') {
      await record.update(patch)
    } else {
      Object.assign(record, patch)
      if (typeof record.save === 'function') {
        await record.save()
      }
    }

    const refreshed =
      (await feedbackModel.findByPk(feedbackId, {
        include: buildUserIncludes(),
      })) || record

    return serializeFeedback(refreshed, { includeAdminFields: true })
  }

  return {
    submitFeedback,
    listAdminFeedback,
    updateAdminFeedback,
  }
}

const feedbackService = createFeedbackService()

module.exports = {
  FeedbackNotFoundError,
  createFeedbackService,
  feedbackService,
  serializeFeedback,
  truncateUserAgent,
}
