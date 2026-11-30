'use strict'

const {
  parseChangePassword,
  parseDeleteAccount,
  parseUpdateSettings,
} = require('../validators/settings')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createSettingsController = ({ settingsService }) => ({
  get: asyncHandler(async (req, res) => {
    const settings = await settingsService.getSettings(req.auth.userId)
    noStore(res).status(200).json({ data: { settings } })
  }),

  update: asyncHandler(async (req, res) => {
    const input = parseUpdateSettings(req.body)
    const settings = await settingsService.updateSettings(req.auth.userId, input)
    noStore(res).status(200).json({ data: { settings } })
  }),

  changePassword: asyncHandler(async (req, res) => {
    const input = parseChangePassword(req.body)
    const result = await settingsService.changePassword(req.auth.userId, input, {
      req,
    })
    noStore(res).status(200).json({ data: result })
  }),

  exportData: asyncHandler(async (req, res) => {
    const exported = await settingsService.exportUserData(req.auth.userId)
    noStore(res)
      .set('Content-Disposition', 'attachment; filename="tafera-data-export.json"')
      .status(200)
      .json({ data: exported })
  }),

  deleteAccount: asyncHandler(async (req, res) => {
    const input = parseDeleteAccount(req.body)
    const result = await settingsService.deleteAccount(req.auth.userId, input, {
      req,
      res,
    })
    noStore(res).status(200).json({ data: result })
  }),
})

module.exports = {
  createSettingsController,
}
