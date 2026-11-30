'use strict'

const {
  parseAdminModerateSafetyAlert,
  parseAdminSafetyAlertsQuery,
  parseAlertIdParam,
  parseCreateSafetyAlert,
  parseListSafetyAlertsQuery,
  parseVoteSafetyAlert,
} = require('../validators/safetyAlert')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createSafetyAlertController = ({ safetyAlertService }) => ({
  list: asyncHandler(async (req, res) => {
    const filters = parseListSafetyAlertsQuery(req.query)
    const viewerUserId = req.auth ? req.auth.userId : null
    const viewerRole = req.auth ? req.auth.role : null
    const result = await safetyAlertService.listSafetyAlerts(filters, {
      viewerUserId,
      viewerRole,
    })
    noStore(res).status(200).json({ data: result })
  }),

  create: asyncHandler(async (req, res) => {
    const input = parseCreateSafetyAlert(req.body)
    const alert = await safetyAlertService.createSafetyAlert(req.auth.userId, input)
    noStore(res).status(201).json({ data: { alert } })
  }),

  vote: asyncHandler(async (req, res) => {
    const { alertId } = parseAlertIdParam(req.params)
    const input = parseVoteSafetyAlert(req.body)
    const alert = await safetyAlertService.voteSafetyAlert(
      req.auth.userId,
      alertId,
      input,
    )
    noStore(res).status(200).json({ data: { alert } })
  }),

  resolve: asyncHandler(async (req, res) => {
    const { alertId } = parseAlertIdParam(req.params)
    const alert = await safetyAlertService.resolveSafetyAlert(
      req.auth.userId,
      req.auth.role,
      alertId,
    )
    noStore(res).status(200).json({ data: { alert } })
  }),

  adminList: asyncHandler(async (req, res) => {
    const filters = parseAdminSafetyAlertsQuery(req.query)
    const result = await safetyAlertService.listAdminSafetyAlerts(filters)
    noStore(res).status(200).json({ data: result })
  }),

  adminModerate: asyncHandler(async (req, res) => {
    const { alertId } = parseAlertIdParam(req.params)
    const input = parseAdminModerateSafetyAlert(req.body)
    const alert = await safetyAlertService.moderateAdminSafetyAlert(
      req.auth.userId,
      alertId,
      input,
    )
    noStore(res).status(200).json({ data: { alert } })
  }),
})

module.exports = {
  createSafetyAlertController,
}
