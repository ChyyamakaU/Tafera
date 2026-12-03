'use strict'

const {
  parseAdminFeedbackListQuery,
  parseAdminUpdateFeedback,
  parseFeedbackId,
  parseSubmitFeedback,
} = require('../validators/feedback')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createFeedbackController = ({ feedbackService }) => ({
  submit: asyncHandler(async (req, res) => {
    const input = parseSubmitFeedback(req.body)
    const userId = req.user?.id || req.auth?.userId || null
    const userAgent =
      typeof req.get === 'function'
        ? req.get('user-agent')
        : req.headers?.['user-agent'] || null

    const feedback = await feedbackService.submitFeedback(userId, {
      ...input,
      userAgent,
    })

    noStore(res).status(201).json({
      data: { feedback },
    })
  }),

  adminList: asyncHandler(async (req, res) => {
    const filters = parseAdminFeedbackListQuery(req.query)
    const result = await feedbackService.listAdminFeedback(filters)

    noStore(res).status(200).json({
      data: result,
    })
  }),

  adminUpdate: asyncHandler(async (req, res) => {
    const { feedbackId } = parseFeedbackId(req.params)
    const input = parseAdminUpdateFeedback(req.body)
    const adminUserId = req.user?.id || req.auth?.userId
    const feedback = await feedbackService.updateAdminFeedback(
      adminUserId,
      feedbackId,
      input,
    )

    noStore(res).status(200).json({
      data: { feedback },
    })
  }),
})

module.exports = {
  createFeedbackController,
}
