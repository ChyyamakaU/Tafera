'use strict'

const { Op } = require('sequelize')
const { ProfileNotFoundError } = require('../utils/profileErrors')
const {
  CannotBlockSelfError,
  CannotBlockSystemAccountError,
} = require('../utils/blockErrors')
const {
  PUBLIC_PROFILE_QUERY_ATTRIBUTES,
  toPublicProfile,
} = require('../utils/safeUser')
const { OFFICIAL_SYSTEM_USERNAME } = require('../utils/safeMessage')
const { SYSTEM_USER_EMAIL } = require('./welcomeMessageService')

const isOfficialSystemAccount = (user) => {
  if (!user || typeof user !== 'object') return false
  return (
    user.username === OFFICIAL_SYSTEM_USERNAME ||
    user.email === SYSTEM_USER_EMAIL
  )
}

/**
 * Shared bidirectional helper:
 * Returns a deduplicated Set of user IDs where either
 * blockerId === viewerId OR blockedId === viewerId.
 */
const getBlockedUserIds = async (viewerId, { UserBlock } = {}) => {
  if (!viewerId) return new Set()
  const blockModel = UserBlock !== undefined ? UserBlock : require('../models').UserBlock
  if (!blockModel || typeof blockModel.findAll !== 'function') {
    return new Set()
  }

  const rows = await blockModel.findAll({
    where: {
      [Op.or]: [{ blockerId: viewerId }, { blockedId: viewerId }],
    },
    attributes: ['blockerId', 'blockedId'],
    raw: true,
  })

  const ids = new Set()
  for (const row of rows || []) {
    if (!row) continue
    if (row.blockerId === viewerId && row.blockedId && row.blockedId !== viewerId) {
      ids.add(row.blockedId)
    } else if (row.blockedId === viewerId && row.blockerId && row.blockerId !== viewerId) {
      ids.add(row.blockerId)
    }
  }
  return ids
}

const isBlockedBetween = async (userAId, userBId, { UserBlock } = {}) => {
  if (!userAId || !userBId || userAId === userBId) return false
  const blockModel = UserBlock !== undefined ? UserBlock : require('../models').UserBlock
  if (!blockModel) return false

  if (typeof blockModel.findOne === 'function') {
    const existing = await blockModel.findOne({
      where: {
        [Op.or]: [
          { blockerId: userAId, blockedId: userBId },
          { blockerId: userBId, blockedId: userAId },
        ],
      },
      attributes: ['id'],
    })
    return Boolean(existing)
  }

  const blocked = await getBlockedUserIds(userAId, { UserBlock: blockModel })
  return blocked.has(userBId)
}

const createBlockService = ({
  UserBlock,
  User,
  Follow,
  TourGuideProfile,
  sequelize,
} = {}) => {
  const modelsProvided = Boolean(UserBlock || User)
  const loadModel = (name) => (modelsProvided ? null : require('../models')[name])

  const blockModel = UserBlock || loadModel('UserBlock')
  const userModel = User || loadModel('User')
  const followModel = Follow !== undefined ? Follow : loadModel('Follow')
  const tourGuideModel =
    TourGuideProfile !== undefined ? TourGuideProfile : loadModel('TourGuideProfile')
  const database =
    sequelize ||
    blockModel?.sequelize ||
    (modelsProvided ? null : require('../models').sequelize)

  const runInTransaction = async (work) => {
    if (database && typeof database.transaction === 'function') {
      return database.transaction(work)
    }
    return work(undefined)
  }

  const blockUser = async (blockerId, blockedId) => {
    if (blockerId === blockedId) {
      throw new CannotBlockSelfError()
    }

    const target = await userModel.findOne({
      where: { id: blockedId, status: 'active' },
      attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES, 'email', 'status'],
    })

    if (!target) {
      throw new ProfileNotFoundError()
    }

    if (isOfficialSystemAccount(target)) {
      throw new CannotBlockSystemAccountError()
    }

    let record
    await runInTransaction(async (transaction) => {
      const txOptions = transaction ? { transaction } : {}
      try {
        const [foundOrCreated] = await blockModel.findOrCreate({
          where: { blockerId, blockedId },
          defaults: { blockerId, blockedId },
          ...txOptions,
        })
        record = foundOrCreated
      } catch (error) {
        if (error?.name !== 'SequelizeUniqueConstraintError') {
          throw error
        }
        record = await blockModel.findOne({
          where: { blockerId, blockedId },
          ...txOptions,
        })
      }

      // Automatically sever any follow relationships in BOTH directions.
      if (followModel && typeof followModel.destroy === 'function') {
        await followModel.destroy({
          where: {
            [Op.or]: [
              { followerId: blockerId, followingId: blockedId },
              { followerId: blockedId, followingId: blockerId },
            ],
          },
          ...txOptions,
        })
      }
    })

    return {
      blocked: true,
      user: toPublicProfile(target),
      blockedAt: record?.createdAt || new Date(),
    }
  }

  const unblockUser = async (blockerId, blockedId) => {
    if (blockerId === blockedId) {
      return { blocked: false, userId: blockedId }
    }
    await blockModel.destroy({
      where: { blockerId, blockedId },
    })
    return {
      blocked: false,
      userId: blockedId,
    }
  }

  const listBlockedUsers = async (blockerId) => {
    const userInclude = {
      model: userModel,
      as: 'blockedUser',
      attributes: [...PUBLIC_PROFILE_QUERY_ATTRIBUTES, 'status'],
      required: true,
      ...(tourGuideModel && userModel?.associations?.tourGuideProfile
        ? {
            include: [
              {
                model: tourGuideModel,
                as: 'tourGuideProfile',
                attributes: ['verificationStatus'],
                required: false,
              },
            ],
          }
        : {}),
    }

    const rows = await blockModel.findAll({
      where: { blockerId },
      attributes: ['id', 'blockedId', 'createdAt'],
      include: [userInclude],
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
    })

    return (rows || [])
      .filter((row) => row && row.blockedUser)
      .map((row) => ({
        ...toPublicProfile(row.blockedUser),
        blockedAt: row.createdAt,
      }))
  }

  return {
    blockUser,
    unblockUser,
    listBlockedUsers,
    getBlockedUserIds: (viewerId) => getBlockedUserIds(viewerId, { UserBlock: blockModel }),
    isBlockedBetween: (a, b) => isBlockedBetween(a, b, { UserBlock: blockModel }),
  }
}

const blockService = createBlockService()

module.exports = {
  blockService,
  createBlockService,
  getBlockedUserIds,
  isBlockedBetween,
}
