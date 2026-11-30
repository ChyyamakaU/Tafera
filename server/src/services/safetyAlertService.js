'use strict'

const { Op } = require('sequelize')
const { createPagination } = require('../utils/pagination')
const {
  toAdminSafetyAlert,
  toPublicSafetyAlert,
} = require('../utils/safeSafetyAlert')
const {
  TourGuideConflictError,
  TourGuideForbiddenError,
  TourGuideNotFoundError,
} = require('../utils/tourGuideErrors')
const { createAuditLogService } = require('./auditLogService')

const DEFAULT_TTL_MS = 48 * 60 * 60 * 1000
const CONFIRM_EXTEND_MS = 12 * 60 * 60 * 1000
const RESOLVED_VOTE_THRESHOLD = 3

const SEVERITY_RANK = {
  high_alert: 3,
  caution: 2,
  advisory: 1,
}

const escapeLike = (value) => value.replace(/[%_\\]/g, '\\$&')

const sortAlertsByPriority = (alerts) =>
  [...alerts].sort((a, b) => {
    const adminDiff = Number(Boolean(b.isAdminVerified)) - Number(Boolean(a.isAdminVerified))
    if (adminDiff !== 0) return adminDiff
    const sevDiff = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0)
    if (sevDiff !== 0) return sevDiff
    const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0
    const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0
    return timeB - timeA
  })

const createSafetyAlertService = ({
  SafetyAlert,
  SafetyAlertVote,
  User,
  TourGuideProfile,
  AdminAuditLog,
  auditLogService,
  now = () => new Date(),
} = {}) => {
  const getModels = () => {
    const models = !SafetyAlert || !SafetyAlertVote || !User ? require('../models') : {}
    return {
      alertModel: SafetyAlert || models.SafetyAlert,
      voteModel: SafetyAlertVote || models.SafetyAlertVote,
      userModel: User || models.User,
      guideModel: TourGuideProfile || models.TourGuideProfile,
      auditLogModel: AdminAuditLog || models.AdminAuditLog,
    }
  }

  const getAuditService = () => {
    if (auditLogService) return auditLogService
    const { auditLogModel } = getModels()
    return auditLogModel ? createAuditLogService({ AdminAuditLog: auditLogModel }) : null
  }

  const buildAuthorInclude = (includeEmail = false) => {
    const { userModel, guideModel } = getModels()
    if (!userModel) return []
    const attributes = includeEmail
      ? ['id', 'fullName', 'email', 'username', 'profileImage', 'identityVerificationStatus']
      : ['id', 'fullName', 'username', 'profileImage', 'identityVerificationStatus']

    const nested =
      guideModel && userModel.associations?.tourGuideProfile
        ? [
            {
              model: guideModel,
              as: 'tourGuideProfile',
              attributes: ['verificationStatus'],
              required: false,
            },
          ]
        : []

    return [
      {
        model: userModel,
        as: 'author',
        attributes,
        include: nested,
        required: false,
      },
    ]
  }

  const getViewerVotesMap = async (viewerUserId, alertIds) => {
    const map = new Map()
    if (!viewerUserId || !alertIds.length) return map
    const { voteModel } = getModels()
    if (!voteModel || typeof voteModel.findAll !== 'function') return map

    const rows = await voteModel.findAll({
      where: {
        userId: viewerUserId,
        alertId: { [Op.in]: alertIds },
      },
      attributes: ['alertId', 'voteType'],
    })

    for (const row of rows) {
      const list = map.get(row.alertId) || []
      list.push(row.voteType)
      map.set(row.alertId, list)
    }
    return map
  }

  const listSafetyAlerts = async (
    {
      page = 1,
      limit = 20,
      state,
      city,
      category,
      severity,
      status = 'active',
    } = {},
    { viewerUserId = null, viewerRole = null } = {},
  ) => {
    const { alertModel } = getModels()
    const currentNow = now()
    const offset = (page - 1) * limit

    const where = {}
    if (status === 'active') {
      where.status = 'active'
      where.expiresAt = { [Op.gt]: currentNow }
    } else if (status === 'resolved') {
      where.status = 'resolved'
    } else {
      where.status = { [Op.in]: ['active', 'resolved'] }
    }

    if (state) {
      where.state = { [Op.iLike]: `%${escapeLike(state)}%` }
    }
    if (city) {
      where.city = { [Op.iLike]: `%${escapeLike(city)}%` }
    }
    if (category) {
      where.category = category
    }
    if (severity) {
      where.severity = severity
    }

    const { rows, count } = await alertModel.findAndCountAll({
      where,
      include: buildAuthorInclude(false),
      order: [
        ['isAdminVerified', 'DESC'],
        ['createdAt', 'DESC'],
      ],
      limit,
      offset,
      distinct: true,
    })

    const alertIds = rows.map((row) => row.id)
    const votesMap = await getViewerVotesMap(viewerUserId, alertIds)

    const serialized = sortAlertsByPriority(
      rows
        .map((row) =>
          toPublicSafetyAlert(row, {
            viewerUserId,
            viewerRole,
            myVotes: votesMap.get(row.id) || [],
          }),
        )
        .filter(Boolean),
    )

    return {
      alerts: serialized,
      pagination: createPagination({ page, limit, total: Number(count) || 0 }),
    }
  }

  const createSafetyAlert = async (authorId, input) => {
    const { alertModel } = getModels()
    const currentNow = now()
    const expiresAt = new Date(currentNow.getTime() + DEFAULT_TTL_MS)

    const created = await alertModel.create({
      authorId,
      city: input.city,
      state: input.state,
      corridorOrLandmark: input.corridorOrLandmark,
      category: input.category,
      severity: input.severity || 'advisory',
      title: input.title,
      summary: input.summary,
      status: 'active',
      isAdminVerified: false,
      hideReporterIdentity: Boolean(input.hideReporterIdentity),
      confirmCount: 1,
      resolvedVoteCount: 0,
      flagCount: 0,
      expiresAt,
      resolvedAt: null,
    })

    const hydrated =
      (await alertModel.findOne({
        where: { id: created.id },
        include: buildAuthorInclude(false),
      })) || created

    return toPublicSafetyAlert(hydrated, { viewerUserId: authorId, myVotes: [] })
  }

  const voteSafetyAlert = async (userId, alertId, { voteType }) => {
    const { alertModel, voteModel } = getModels()
    const currentNow = now()

    const alert = await alertModel.findOne({
      where: { id: alertId, status: { [Op.ne]: 'removed' } },
      include: buildAuthorInclude(false),
    })

    if (!alert) {
      throw new TourGuideNotFoundError('Safety alert not found.')
    }

    const isExpired =
      alert.status === 'active' &&
      alert.expiresAt &&
      new Date(alert.expiresAt).getTime() <= currentNow.getTime()

    if ((alert.status !== 'active' || isExpired) && voteType !== 'flag') {
      throw new TourGuideConflictError('This safety alert is no longer active.')
    }

    const existingVote = await voteModel.findOne({
      where: { alertId, userId, voteType },
    })

    if (existingVote) {
      throw new TourGuideConflictError(
        'You have already recorded this action on this safety alert.',
      )
    }

    await voteModel.create({ alertId, userId, voteType })

    const patch = {}
    if (voteType === 'confirm') {
      patch.confirmCount = Number(alert.confirmCount || 0) + 1
      const baseTime = Math.max(
        currentNow.getTime(),
        alert.expiresAt ? new Date(alert.expiresAt).getTime() : currentNow.getTime(),
      )
      patch.expiresAt = new Date(baseTime + CONFIRM_EXTEND_MS)
    } else if (voteType === 'resolved') {
      const nextResolvedCount = Number(alert.resolvedVoteCount || 0) + 1
      patch.resolvedVoteCount = nextResolvedCount
      if (nextResolvedCount >= RESOLVED_VOTE_THRESHOLD) {
        patch.status = 'resolved'
        patch.resolvedAt = currentNow
      }
    } else if (voteType === 'flag') {
      patch.flagCount = Number(alert.flagCount || 0) + 1
    }

    await alert.update(patch)
    const votesMap = await getViewerVotesMap(userId, [alert.id])

    return toPublicSafetyAlert(alert, {
      viewerUserId: userId,
      myVotes: votesMap.get(alert.id) || [voteType],
    })
  }

  const resolveSafetyAlert = async (actorUserId, actorRole, alertId) => {
    const { alertModel } = getModels()
    const alert = await alertModel.findOne({
      where: { id: alertId, status: { [Op.ne]: 'removed' } },
      include: buildAuthorInclude(false),
    })

    if (!alert) {
      throw new TourGuideNotFoundError('Safety alert not found.')
    }

    if (alert.authorId !== actorUserId && actorRole !== 'admin') {
      throw new TourGuideForbiddenError(
        'Only the alert author or an administrator can mark this alert resolved.',
      )
    }

    await alert.update({
      status: 'resolved',
      resolvedAt: now(),
    })

    const votesMap = await getViewerVotesMap(actorUserId, [alert.id])
    return toPublicSafetyAlert(alert, {
      viewerUserId: actorUserId,
      viewerRole: actorRole,
      myVotes: votesMap.get(alert.id) || [],
    })
  }

  const listAdminSafetyAlerts = async ({
    page = 1,
    limit = 25,
    status,
    flaggedOnly = false,
    search,
  } = {}) => {
    const { alertModel } = getModels()
    const offset = (page - 1) * limit

    const where = {}
    if (status) {
      where.status = status
    }
    if (flaggedOnly) {
      where.flagCount = { [Op.gt]: 0 }
    }
    if (search) {
      const pattern = `%${escapeLike(search)}%`
      where[Op.or] = [
        { title: { [Op.iLike]: pattern } },
        { city: { [Op.iLike]: pattern } },
        { state: { [Op.iLike]: pattern } },
        { corridorOrLandmark: { [Op.iLike]: pattern } },
      ]
    }

    const { rows, count } = await alertModel.findAndCountAll({
      where,
      include: buildAuthorInclude(true),
      order: [
        ['flagCount', 'DESC'],
        ['createdAt', 'DESC'],
      ],
      limit,
      offset,
      distinct: true,
    })

    return {
      alerts: rows.map(toAdminSafetyAlert).filter(Boolean),
      pagination: createPagination({ page, limit, total: Number(count) || 0 }),
    }
  }

  const moderateAdminSafetyAlert = async (
    adminId,
    alertId,
    { isAdminVerified, status },
  ) => {
    const { alertModel } = getModels()
    const alert = await alertModel.findOne({
      where: { id: alertId },
      include: buildAuthorInclude(true),
    })

    if (!alert) {
      throw new TourGuideNotFoundError('Safety alert not found.')
    }

    const previousState = {
      status: alert.status,
      isAdminVerified: alert.isAdminVerified,
    }

    const patch = {}
    if (isAdminVerified !== undefined) {
      patch.isAdminVerified = Boolean(isAdminVerified)
    }
    if (status !== undefined) {
      patch.status = status
      if (status === 'resolved') {
        patch.resolvedAt = now()
      }
    }

    await alert.update(patch)

    const audit = getAuditService()
    if (audit && typeof audit.recordAction === 'function') {
      try {
        await audit.recordAction({
          adminId,
          action: 'safety_alert.moderate',
          targetType: 'safety_alert',
          targetId: alert.id,
          metadata: { previousState, nextState: patch },
        })
      } catch {
        // Audit failure must not block moderation.
      }
    }

    return toAdminSafetyAlert(alert)
  }

  return {
    listSafetyAlerts,
    createSafetyAlert,
    voteSafetyAlert,
    resolveSafetyAlert,
    listAdminSafetyAlerts,
    moderateAdminSafetyAlert,
  }
}

module.exports = {
  DEFAULT_TTL_MS,
  CONFIRM_EXTEND_MS,
  RESOLVED_VOTE_THRESHOLD,
  createSafetyAlertService,
}
