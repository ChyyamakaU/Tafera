'use strict'

const {
  parseAdminTourGuidesQuery,
  parseAdminVerifyTourGuide,
  parseCreateTourGuideRequest,
  parseGuideIdParam,
  parseListTourGuidesQuery,
  parseRequestIdParam,
  parseTourGuideApplication,
  parseUpdateTourGuideRequest,
} = require('../validators/tourGuide')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createTourGuideController = ({ tourGuideService }) => ({
  list: asyncHandler(async (req, res) => {
    const filters = parseListTourGuidesQuery(req.query)
    const result = await tourGuideService.listVerifiedTourGuides(filters)
    noStore(res).status(200).json({ data: result })
  }),

  detail: asyncHandler(async (req, res) => {
    const { guideId } = parseGuideIdParam(req.params)
    const guide = await tourGuideService.getVerifiedTourGuide(guideId)
    noStore(res).status(200).json({ data: { guide } })
  }),

  me: asyncHandler(async (req, res) => {
    const dashboard = await tourGuideService.getMyTourGuideDashboard(req.auth.userId)
    noStore(res).status(200).json({ data: dashboard })
  }),

  apply: asyncHandler(async (req, res) => {
    const input = parseTourGuideApplication(req.body)
    const profile = await tourGuideService.applyForTourGuide(
      req.auth.userId,
      input,
      req.file,
    )
    noStore(res).status(201).json({ data: { profile } })
  }),

  createRequest: asyncHandler(async (req, res) => {
    const { guideId } = parseGuideIdParam(req.params)
    const input = parseCreateTourGuideRequest(req.body)
    const request = await tourGuideService.createTourGuideRequest(
      req.auth.userId,
      guideId,
      input,
    )
    noStore(res).status(201).json({ data: { request } })
  }),

  updateRequest: asyncHandler(async (req, res) => {
    const { requestId } = parseRequestIdParam(req.params)
    const input = parseUpdateTourGuideRequest(req.body)
    const request = await tourGuideService.updateTourGuideRequestStatus(
      req.auth.userId,
      requestId,
      input,
    )
    noStore(res).status(200).json({ data: { request } })
  }),

  adminList: asyncHandler(async (req, res) => {
    const filters = parseAdminTourGuidesQuery(req.query)
    const result = await tourGuideService.listAdminTourGuides(filters)
    noStore(res).status(200).json({ data: result })
  }),

  adminVerify: asyncHandler(async (req, res) => {
    const { guideId } = parseGuideIdParam(req.params)
    const input = parseAdminVerifyTourGuide(req.body)
    const application = await tourGuideService.verifyAdminTourGuide(
      req.auth.userId,
      guideId,
      input,
    )
    noStore(res).status(200).json({ data: { application } })
  }),
})

module.exports = {
  createTourGuideController,
}
