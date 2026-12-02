'use strict'

const {
  parsePopularDestinationsQuery,
  parseSearchQuery,
} = require('../validators/search')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createSearchController = ({ searchService }) => ({
  search: asyncHandler(async (req, res) => {
    const input = parseSearchQuery(req.query)
    const result = await searchService.search({
      ...input,
      viewerUserId: req.auth?.userId || null,
    })

    noStore(res).status(200).json({ data: result })
  }),

  popularDestinations: asyncHandler(async (req, res) => {
    const { limit } = parsePopularDestinationsQuery(req.query)
    const destinations = await searchService.getPopularDestinations({ limit })

    noStore(res).status(200).json({ data: { destinations } })
  }),
})

module.exports = { createSearchController }
