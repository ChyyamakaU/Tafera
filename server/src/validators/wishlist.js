'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')
const { uuidSchema } = require('./trip')

const WISHLIST_ITEM_TYPES = Object.freeze(['destination', 'trip'])

const itemTypeSchema = z.enum(WISHLIST_ITEM_TYPES, {
  message: `Item type must be one of: ${WISHLIST_ITEM_TYPES.join(', ')}.`,
})

const saveWishlistSchema = z.object({
  itemType: itemTypeSchema,
  itemId: uuidSchema('Item ID'),
})

const removeWishlistParamsSchema = z.object({
  itemType: itemTypeSchema,
  itemId: uuidSchema('Item ID'),
})

const listWishlistQuerySchema = z.object({
  type: itemTypeSchema.optional(),
})

const parseSaveWishlist = (input) => parseWith(saveWishlistSchema, input || {})
const parseRemoveWishlistParams = (input) =>
  parseWith(removeWishlistParamsSchema, input || {})
const parseListWishlistQuery = (input) =>
  parseWith(listWishlistQuerySchema, input || {})

module.exports = {
  WISHLIST_ITEM_TYPES,
  itemTypeSchema,
  listWishlistQuerySchema,
  parseListWishlistQuery,
  parseRemoveWishlistParams,
  parseSaveWishlist,
  removeWishlistParamsSchema,
  saveWishlistSchema,
}
