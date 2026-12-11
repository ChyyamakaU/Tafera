'use strict'

const {
  parseCommunityGalleryQuery,
  parseCreateDestination,
  parseDestinationId,
  parseDestinationIdentifier,
  parseDestinationListQuery,
  parseUpdateDestination,
} = require('../validators/destination')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createDestinationController = ({ destinationService }) => ({
  list: asyncHandler(async (req, res) => {
    const filters = parseDestinationListQuery(req.query)
    const { destinations, pagination } =
      await destinationService.listDestinations(filters)

    noStore(res).status(200).json({
      data: { destinations, pagination },
    })
  }),

  create: asyncHandler(async (req, res) => {
    const input = parseCreateDestination(req.body || {})
    const destination = await destinationService.createDestination(
      req.auth.userId,
      input,
      req.file || null,
    )

    noStore(res).status(201).json({
      data: { destination },
    })
  }),

  update: asyncHandler(async (req, res) => {
    const { destinationId } = parseDestinationId(req.params)
    const input = parseUpdateDestination(req.body || {})
    const destination = await destinationService.updateDestination(
      destinationId,
      input,
      {
        userId: req.auth.userId,
        role: req.auth.role,
      },
    )

    noStore(res).status(200).json({
      data: { destination },
    })
  }),

  remove: asyncHandler(async (req, res) => {
    const { destinationId } = parseDestinationId(req.params)
    await destinationService.deleteDestination(destinationId, {
      userId: req.auth.userId,
      role: req.auth.role,
    })

    noStore(res).status(204).end()
  }),

  detail: asyncHandler(async (req, res) => {
    const { idOrSlug } = parseDestinationIdentifier(req.params)
    const viewerUserId = req.auth ? req.auth.userId : null
    const destination =
      await destinationService.getDestination(idOrSlug, viewerUserId)

    noStore(res).status(200).json({
      data: { destination },
    })
  }),

  listCommunity: asyncHandler(async (req, res) => {
    const filters = parseCommunityGalleryQuery(req.query)
    const { photos, pagination } =
      await destinationService.listCommunityImages(filters)

    noStore(res).status(200).json({
      data: { photos, pagination },
    })
  }),

  listMine: asyncHandler(async (req, res) => {
    const destinations =
      await destinationService.listMyDestinationContributions(req.auth.userId)

    noStore(res).status(200).json({
      data: { destinations },
    })
  }),

  mineDetail: asyncHandler(async (req, res) => {
    const { idOrSlug } = parseDestinationIdentifier(req.params)
    const destination =
      await destinationService.getMyDestinationContributions(
        idOrSlug,
        req.auth.userId,
      )

    noStore(res).status(200).json({
      data: { destination },
    })
  }),

  listGuides: asyncHandler(async (req, res) => {
    const { idOrSlug } = parseDestinationIdentifier(req.params)
    const guides = await destinationService.listMatchingVerifiedGuides(
      idOrSlug,
      { limit: 4 },
    )

    noStore(res).status(200).json({
      data: { guides },
    })
  }),
})

module.exports = { createDestinationController }
