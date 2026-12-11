'use strict'

const { wishlistService: defaultWishlistService } = require('../services/wishlistService')
const {
  parseListWishlistQuery,
  parseRemoveWishlistParams,
  parseSaveWishlist,
} = require('../validators/wishlist')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createWishlistController = ({
  wishlistService = defaultWishlistService,
} = {}) => ({
  list: asyncHandler(async (req, res) => {
    const { type } = parseListWishlistQuery(req.query)
    const result = await wishlistService.listWishlists(req.auth.userId, { type })

    noStore(res).status(200).json({ data: result })
  }),

  save: asyncHandler(async (req, res) => {
    const input = parseSaveWishlist(req.body)
    const { item, created } = await wishlistService.saveItem(
      req.auth.userId,
      input,
    )

    noStore(res)
      .status(created ? 201 : 200)
      .json({ data: { item, created } })
  }),

  remove: asyncHandler(async (req, res) => {
    const input = parseRemoveWishlistParams(req.params)
    const result = await wishlistService.removeItem(req.auth.userId, input)

    noStore(res).status(200).json({ data: result })
  }),
})

module.exports = { createWishlistController }
