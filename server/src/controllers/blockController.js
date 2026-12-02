'use strict'

const { parseBlockUserId } = require('../validators/safety')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createBlockController = ({ blockService }) => ({
  list: asyncHandler(async (req, res) => {
    const blockedUsers = await blockService.listBlockedUsers(req.auth.userId)
    noStore(res).status(200).json({ data: { blockedUsers } })
  }),

  block: asyncHandler(async (req, res) => {
    const { userId } = parseBlockUserId(req.params)
    const result = await blockService.blockUser(req.auth.userId, userId)
    noStore(res).status(200).json({ data: result })
  }),

  unblock: asyncHandler(async (req, res) => {
    const { userId } = parseBlockUserId(req.params)
    const result = await blockService.unblockUser(req.auth.userId, userId)
    noStore(res).status(200).json({ data: result })
  }),
})

module.exports = { createBlockController }
