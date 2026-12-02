'use strict'

const {
  parseGuideReviewInput,
  parseGuideReviewListQuery,
  parseGuideUserId,
} = require('../validators/guideReview')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createGuideReviewController = ({ guideReviewService }) => ({
  list: asyncHandler(async (req, res) => {
    const { guideUserId } = parseGuideUserId(req.params)
    const filters = parseGuideReviewListQuery(req.query)
    const viewerUserId = req.auth ? req.auth.userId : null
    const data = await guideReviewService.listGuideReviews(
      guideUserId,
      filters,
      viewerUserId,
    )

    noStore(res).status(200).json({ data })
  }),

  upsert: asyncHandler(async (req, res) => {
    const { guideUserId } = parseGuideUserId(req.params)
    const input = parseGuideReviewInput(req.body)
    const result = await guideReviewService.upsertGuideReview(
      guideUserId,
      req.auth.userId,
      input,
    )

    noStore(res)
      .status(result.created ? 201 : 200)
      .json({
        data: {
          review: result.review,
          averageRating: result.averageRating,
          reviewCount: result.reviewCount,
        },
      })
  }),

  removeMine: asyncHandler(async (req, res) => {
    const { guideUserId } = parseGuideUserId(req.params)
    const data = await guideReviewService.deleteMyGuideReview(
      guideUserId,
      req.auth.userId,
    )

    noStore(res).status(200).json({ data })
  }),
})

module.exports = {
  createGuideReviewController,
}
