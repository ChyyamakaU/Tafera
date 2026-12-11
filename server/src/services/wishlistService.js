'use strict'

const { Op } = require('sequelize')
const { DestinationNotFoundError } = require('../utils/destinationErrors')
const { TripNotFoundError } = require('../utils/tripErrors')
const {
  PUBLIC_DESTINATION_FIELDS,
  toDestinationSummary,
} = require('../utils/safeDestination')
const {
  TRIP_SUMMARY_ATTRIBUTES,
  toTripSummary,
} = require('../utils/safeTrip')
const {
  resolveIsIdentityVerified,
  resolveIsVerifiedTourGuide,
} = require('../utils/safeUser')

const createWishlistService = ({
  UserWishlist,
  Destination,
  DestinationImage,
  Trip,
  TripParticipant,
  User,
} = {}) => {
  const getModels = () => {
    const models =
      !UserWishlist || !Destination || !Trip ? require('../models') : {}
    return {
      wishlistModel: UserWishlist || models.UserWishlist,
      destinationModel: Destination || models.Destination,
      destinationImageModel: DestinationImage || models.DestinationImage,
      tripModel: Trip || models.Trip,
      participantModel: TripParticipant || models.TripParticipant,
      userModel: User || models.User,
    }
  }

  const listWishlists = async (userId, { type } = {}) => {
    const {
      wishlistModel,
      destinationModel,
      destinationImageModel,
      tripModel,
      participantModel,
      userModel,
    } = getModels()

    const where = { userId }
    if (type) {
      where.itemType = type
    }

    const entries = await wishlistModel.findAll({
      where,
      order: [
        ['createdAt', 'DESC'],
        ['id', 'DESC'],
      ],
    })

    const destinationEntries = entries.filter(
      (entry) => entry.itemType === 'destination',
    )
    const tripEntries = entries.filter((entry) => entry.itemType === 'trip')

    let hydratedDestinations = []
    if (destinationEntries.length > 0 && (!type || type === 'destination')) {
      const destIds = destinationEntries.map((entry) => entry.itemId)
      const destInclude = []
      if (destinationImageModel && destinationModel.associations?.images) {
        destInclude.push({
          model: destinationImageModel,
          as: 'images',
          attributes: ['id', 'imageUrl', 'altText', 'displayOrder', 'isCover'],
          required: false,
          separate: true,
          order: [
            ['displayOrder', 'ASC'],
            ['id', 'ASC'],
          ],
        })
      }
      if (userModel && destinationModel.associations?.creator) {
        destInclude.push({
          model: userModel,
          as: 'creator',
          attributes: ['id', 'fullName', 'username', 'profileImage', 'status'],
          required: false,
        })
      }

      const destinationRows = await destinationModel.findAll({
        where: {
          id: { [Op.in]: destIds },
          status: 'published',
        },
        attributes: [...PUBLIC_DESTINATION_FIELDS],
        include: destInclude,
      })

      const byId = new Map(
        destinationRows
          .map(toDestinationSummary)
          .filter(Boolean)
          .map((item) => [item.id, item]),
      )

      hydratedDestinations = destinationEntries
        .map((entry) => {
          const item = byId.get(entry.itemId)
          if (!item) return null
          return {
            ...item,
            savedAt: entry.createdAt ?? null,
          }
        })
        .filter(Boolean)
    }

    let hydratedTrips = []
    if (tripEntries.length > 0 && (!type || type === 'trip')) {
      const tripIds = tripEntries.map((entry) => entry.itemId)
      const tripInclude = []
      if (userModel && tripModel.associations?.creator) {
        tripInclude.push({
          model: userModel,
          as: 'creator',
          attributes: [
            'id',
            'fullName',
            'username',
            'profileImage',
            'bio',
            'identityVerificationStatus',
            'status',
          ],
          required: false,
        })
      }

      const tripRows = await tripModel.findAll({
        where: {
          id: { [Op.in]: tripIds },
          [Op.or]: [
            { userId },
            { status: { [Op.ne]: 'draft' } },
          ],
        },
        attributes: [...TRIP_SUMMARY_ATTRIBUTES, 'userId'],
        include: tripInclude,
      })

      const hydratedById = new Map()
      for (const row of tripRows) {
        const plain = typeof row.get === 'function' ? row.get({ plain: true }) : row
        const summary = toTripSummary(plain)
        if (!summary) continue

        let spotsRemaining = null
        if (
          plain.maxParticipants !== null &&
          plain.maxParticipants !== undefined &&
          typeof participantModel?.count === 'function'
        ) {
          const approvedCount = Number(
            await participantModel.count({
              where: { tripId: plain.id, status: 'approved' },
            }),
          ) || 0
          spotsRemaining = Math.max(0, Number(plain.maxParticipants) - approvedCount)
        }

        const creator = plain.creator
          ? {
              id: plain.creator.id,
              fullName: plain.creator.fullName,
              username: plain.creator.username ?? null,
              profileImage: plain.creator.profileImage ?? null,
              isIdentityVerified: resolveIsIdentityVerified(plain.creator),
              isVerifiedTourGuide: resolveIsVerifiedTourGuide(plain.creator),
            }
          : null

        hydratedById.set(summary.id, {
          ...summary,
          creator,
          spotsRemaining,
        })
      }

      hydratedTrips = tripEntries
        .map((entry) => {
          const item = hydratedById.get(entry.itemId)
          if (!item) return null
          return {
            ...item,
            savedAt: entry.createdAt ?? null,
          }
        })
        .filter(Boolean)
    }

    return {
      destinations: hydratedDestinations,
      trips: hydratedTrips,
      savedIds: {
        destination: hydratedDestinations.map((item) => item.id),
        trip: hydratedTrips.map((item) => item.id),
      },
    }
  }

  const saveItem = async (userId, { itemType, itemId }) => {
    const { wishlistModel, destinationModel, tripModel } = getModels()

    if (itemType === 'destination') {
      const destination = await destinationModel.findOne({
        where: { id: itemId, status: 'published' },
        attributes: ['id'],
      })
      if (!destination) {
        throw new DestinationNotFoundError()
      }
    } else if (itemType === 'trip') {
      const trip = await tripModel.findOne({
        where: {
          id: itemId,
          [Op.or]: [
            { userId },
            { status: { [Op.ne]: 'draft' } },
          ],
        },
        attributes: ['id'],
      })
      if (!trip) {
        throw new TripNotFoundError()
      }
    }

    try {
      const [record, created] = await wishlistModel.findOrCreate({
        where: { userId, itemType, itemId },
        defaults: { userId, itemType, itemId },
      })

      return {
        created: Boolean(created),
        item: {
          id: record.id,
          itemType: record.itemType,
          itemId: record.itemId,
          savedAt: record.createdAt ?? new Date(),
        },
      }
    } catch (error) {
      if (error.name === 'SequelizeUniqueConstraintError') {
        const existing = await wishlistModel.findOne({
          where: { userId, itemType, itemId },
        })
        return {
          created: false,
          item: {
            id: existing?.id ?? null,
            itemType,
            itemId,
            savedAt: existing?.createdAt ?? null,
          },
        }
      }
      throw error
    }
  }

  const removeItem = async (userId, { itemType, itemId }) => {
    const { wishlistModel } = getModels()
    await wishlistModel.destroy({
      where: { userId, itemType, itemId },
    })

    return {
      removed: true,
      itemType,
      itemId,
    }
  }

  return {
    listWishlists,
    removeItem,
    saveItem,
  }
}

const wishlistService = createWishlistService()

module.exports = {
  createWishlistService,
  wishlistService,
}
