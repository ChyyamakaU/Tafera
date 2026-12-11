'use strict'

const { Op } = require('sequelize')
const https = require('node:https')
const cloudinary = require('../config/cloudinary')
const { uploadBuffer } = require('../utils/cloudinaryUpload')
const { logSecurityEvent } = require('../utils/securityLog')
const { ValidationError } = require('../utils/authErrors')
const {
  getCapitalForState,
  getStateCapitalMismatch,
  isNigeriaCountry,
  normalizeStateName,
} = require('../constants/nigeriaStates')
const {
  CloudinaryDeleteError,
  CloudinaryUploadError,
  DestinationAccessDeniedError,
  DestinationImageLimitExceededError,
  DestinationImageNotFoundError,
  DestinationInUseError,
  DestinationNotFoundError,
  InvalidImageFileError,
} = require('../utils/destinationErrors')
const {
  PUBLIC_DESTINATION_FIELDS,
  toCommunityDestinationImage,
  toContributionDestination,
  toDestinationDetail,
  toDestinationSummary,
  toPublicDestinationImage,
} = require('../utils/safeDestination')
const { toPublicTourGuide } = require('../utils/safeTourGuide')
const {
  MAX_IMAGE_FILE_SIZE,
  MAX_IMAGES_PER_DESTINATION,
  SUPPORTED_IMAGE_TYPES,
} = require('../validators/destination')

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const destinationCloudinaryAgent = new https.Agent({ family: 4, keepAlive: true })

const SORT_COLUMNS = Object.freeze({
  featured: 'featured',
  name: 'name',
  country: 'country',
  createdAt: 'createdAt',
})

const DEFAULT_ORDER = Object.freeze({
  featured: 'desc',
  name: 'asc',
  country: 'asc',
  createdAt: 'desc',
})

const isUuid = (value) =>
  typeof value === 'string' && UUID_PATTERN.test(value)

// Postgres LIKE patterns treat backslash, percent and underscore specially.
// Escape them so user input is matched literally instead of acting as a
// wildcard or escape sequence.
const escapeLikePattern = (value) => value.replace(/[\\%_]/g, '\\$&')

const buildWhere = ({ q, country, state, featured }) => {
  const where = { status: 'published' }

  if (country) {
    where.country = { [Op.iLike]: escapeLikePattern(country) }
  }

  if (state) {
    where.state = { [Op.iLike]: escapeLikePattern(state) }
  }

  if (featured !== undefined) {
    where.featured = featured
  }

  if (q) {
    const pattern = `%${escapeLikePattern(q)}%`

    where[Op.or] = [
      'name',
      'slug',
      'country',
      'state',
      'location',
      'description',
    ].map((field) => ({ [field]: { [Op.iLike]: pattern } }))
  }

  return where
}

const toSlugBase = (name) => {
  const slug = String(name || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  return slug || 'destination'
}

const generateUniqueSlug = async (destinationModel, name, excludeId = null) => {
  const base = toSlugBase(name)
  let candidate = base
  let suffix = 2

  for (let attempt = 0; attempt < 50; attempt += 1) {
    const where = excludeId
      ? { slug: candidate, id: { [Op.ne]: excludeId } }
      : { slug: candidate }
    const existing = await destinationModel.findOne({
      where,
      attributes: ['id'],
    })
    if (!existing) return candidate
    candidate = `${base}-${suffix}`
    suffix += 1
  }

  return `${base}-${Date.now()}`
}

const buildOrder = ({ sort, order }) => {
  const direction = (order || DEFAULT_ORDER[sort]).toUpperCase()
  const clauses = [[SORT_COLUMNS[sort], direction]]

  // Featured destinations are prioritized first, with newest additions surfaced
  // ahead of older ones, followed by alphabetical order.
  if (sort === 'featured') {
    clauses.push(['createdAt', 'DESC'])
    clauses.push(['name', 'ASC'])
  }

  // A stable final key prevents rows from moving between pages when several
  // destinations share the same sort value.
  clauses.push(['id', 'ASC'])

  return clauses
}

const createDestinationService = ({
  Destination,
  DestinationImage,
  TripDestination,
  TourGuideProfile,
  User,
  cloudinaryService,
} = {}) => {
  const destinationModel = Destination || require('../models').Destination
  const imageModel =
    DestinationImage || require('../models').DestinationImage
  const tripDestinationModel =
    TripDestination ||
    destinationModel.associations?.tripStops?.target ||
    (Destination ? null : require('../models').TripDestination)
  const tourGuideModel =
    TourGuideProfile || (Destination ? null : require('../models').TourGuideProfile)
  const userModel =
    User ||
    destinationModel.associations?.creator?.target ||
    imageModel.sequelize?.models?.User ||
    require('../models').User
  const cloudinaryServiceInstance =
    cloudinaryService || require('../config/cloudinary')

  const creatorInclude =
    userModel && destinationModel.associations?.creator
      ? {
          model: userModel,
          as: 'creator',
          attributes: ['id', 'fullName', 'username', 'profileImage', 'status'],
          required: false,
        }
      : null

  const imageInclude = {
    model: imageModel,
    as: 'images',
    attributes: [
      'id',
      'imageUrl',
      'altText',
      'caption',
      'displayOrder',
      'isCover',
      'createdAt',
    ],
    include: [{
      model: userModel,
      as: 'contributor',
      attributes: ['id', 'fullName', 'username', 'profileImage'],
      required: false,
    }],
    required: false,
    separate: true,
    order: [
      ['displayOrder', 'ASC'],
      ['id', 'ASC'],
    ],
  }

  // The Explore list needs only the pre-existing public cover fields. Keeping
  // the list projection independent from contribution metadata lets public
  // destination discovery continue to work while a deployment is rolling out
  // the additive gallery-contributor migration.
  const destinationSummaryImageInclude = {
    model: imageModel,
    as: 'images',
    attributes: ['id', 'imageUrl', 'altText', 'displayOrder', 'isCover'],
    required: false,
    separate: true,
    order: [['displayOrder', 'ASC'], ['id', 'ASC']],
  }

  const listDestinations = async (filters) => {
    const include = [destinationSummaryImageInclude]
    if (creatorInclude) include.push(creatorInclude)

    const { count, rows } = await destinationModel.findAndCountAll({
      where: buildWhere(filters),
      attributes: [...PUBLIC_DESTINATION_FIELDS],
      include,
      order: buildOrder(filters),
      limit: filters.limit,
      offset: (filters.page - 1) * filters.limit,
      distinct: true,
    })

    const total = Number(count) || 0
    const totalPages =
      total === 0 ? 0 : Math.ceil(total / filters.limit)

    return {
      destinations: rows.map(toDestinationSummary),
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages,
        hasNextPage: filters.page < totalPages,
        hasPreviousPage: filters.page > 1 && total > 0,
      },
    }
  }

  const getDestination = async (identifier, viewerUserId = null) => {
    const where = { status: 'published' }

    if (isUuid(identifier)) {
      where[Op.or] = [
        { id: identifier },
        { slug: identifier },
      ]
    } else {
      where.slug = identifier
    }

    const include = [imageInclude]
    if (creatorInclude) include.push(creatorInclude)

    const attributes = viewerUserId
      ? [...PUBLIC_DESTINATION_FIELDS, 'createdBy']
      : [...PUBLIC_DESTINATION_FIELDS]

    const destination = await destinationModel.findOne({
      where,
      attributes,
      include,
    })

    if (!destination) {
      throw new DestinationNotFoundError()
    }

    return toDestinationDetail(destination, viewerUserId)
  }

  const createDestination = async (userId, input = {}, file = null) => {
    const slug = await generateUniqueSlug(destinationModel, input.name)

    let uploadResult = null
    if (file) {
      try {
        uploadResult = await uploadBuffer(
          cloudinaryServiceInstance,
          file.buffer,
          {
            resource_type: 'image',
            folder: 'tafera/destinations',
            agent: destinationCloudinaryAgent,
          },
        )
      } catch (error) {
        logSecurityEvent('cloudinary_upload_failed', {
          providerCode: error.code || error.name || 'UNKNOWN',
          ...(Number.isInteger(error.http_code) ? { providerStatus: error.http_code } : {}),
        })
        throw new CloudinaryUploadError()
      }
    }

    let createdDestination
    try {
      const executeCreate = async (transaction) => {
        const destination = await destinationModel.create(
          {
            name: input.name,
            slug,
            country: input.country || 'Nigeria',
            state: input.state ?? null,
            location: input.location ?? null,
            description: input.description,
            latitude: input.latitude ?? null,
            longitude: input.longitude ?? null,
            budgetTier: input.budgetTier ?? null,
            bestSeason: input.bestSeason ?? null,
            roadAccess: input.roadAccess ?? null,
            localGuideRecommended: Boolean(input.localGuideRecommended),
            featured: false,
            status: 'published',
            createdBy: userId,
          },
          transaction ? { transaction } : undefined,
        )

        if (uploadResult) {
          await imageModel.create(
            {
              destinationId: destination.id,
              userId,
              imageUrl: uploadResult.secure_url,
              publicId: uploadResult.public_id,
              altText: input.altText || input.name,
              caption: input.caption || null,
              isCover: true,
              displayOrder: 1,
            },
            transaction ? { transaction } : undefined,
          )
        }

        return destination
      }

      if (destinationModel.sequelize?.transaction) {
        createdDestination = await destinationModel.sequelize.transaction(executeCreate)
      } else {
        createdDestination = await executeCreate(null)
      }
    } catch (error) {
      if (uploadResult) {
        try {
          await cloudinaryServiceInstance.uploader.destroy(uploadResult.public_id)
        } catch (deleteError) {
          logSecurityEvent('cloudinary_cleanup_failed', {
            error: deleteError.message,
            publicId: uploadResult.public_id,
          })
        }
      }
      throw error
    }

    if (destinationModel.associations?.creator || destinationModel.associations?.images) {
      const include = [imageInclude]
      if (creatorInclude) include.push(creatorInclude)
      const hydrated = await destinationModel.findOne({
        where: { id: createdDestination.id },
        include,
      })
      if (hydrated) {
        return toDestinationDetail(hydrated, userId)
      }
    }

    return toDestinationDetail(createdDestination, userId)
  }

  const updateDestination = async (
    destinationId,
    input = {},
    { userId, role } = {},
  ) => {
    const destination = await destinationModel.findByPk(destinationId)
    if (!destination) {
      throw new DestinationNotFoundError()
    }

    const isOwner = Boolean(userId && destination.createdBy === userId)
    if (!isOwner && role !== 'admin') {
      throw new DestinationAccessDeniedError()
    }

    const updates = {}
    if (input.name !== undefined) {
      updates.name = input.name
      if (input.name !== destination.name) {
        updates.slug = await generateUniqueSlug(
          destinationModel,
          input.name,
          destination.id,
        )
      }
    }
    if (input.country !== undefined) updates.country = input.country
    if (input.state !== undefined) updates.state = input.state ?? null
    if (input.location !== undefined) updates.location = input.location ?? null

    const nextCountry =
      input.country !== undefined ? input.country : destination.country
    if (isNigeriaCountry(nextCountry)) {
      const prevState = normalizeStateName(destination.state)
      if (updates.state !== undefined && updates.state !== null) {
        const canonical = normalizeStateName(updates.state)
        if (!canonical) {
          throw new ValidationError([
            {
              field: 'state',
              message: 'Select a valid Nigerian state or Federal Capital Territory.',
            },
          ])
        }
        updates.state = canonical
      }

      const nextState =
        updates.state !== undefined ? updates.state : prevState

      if (
        updates.location !== undefined &&
        typeof updates.location === 'string' &&
        nextState
      ) {
        const mismatch = getStateCapitalMismatch(nextState, updates.location, {
          allowCommaLocation: true,
        })
        if (mismatch) {
          throw new ValidationError([
            { field: 'location', message: mismatch.message },
          ])
        }
      }

      if (
        updates.state !== undefined &&
        nextState &&
        nextState !== prevState &&
        input.location === undefined
      ) {
        updates.location = getCapitalForState(nextState)
      }
    }
    if (input.description !== undefined) updates.description = input.description
    if (input.latitude !== undefined) updates.latitude = input.latitude ?? null
    if (input.longitude !== undefined) updates.longitude = input.longitude ?? null
    if (input.budgetTier !== undefined) updates.budgetTier = input.budgetTier ?? null
    if (input.bestSeason !== undefined) updates.bestSeason = input.bestSeason ?? null
    if (input.roadAccess !== undefined) updates.roadAccess = input.roadAccess ?? null
    if (input.localGuideRecommended !== undefined) {
      updates.localGuideRecommended = Boolean(input.localGuideRecommended)
    }

    if (Object.keys(updates).length > 0) {
      await destination.update(updates)
    }

    if (destinationModel.associations?.creator || destinationModel.associations?.images) {
      const include = [imageInclude]
      if (creatorInclude) include.push(creatorInclude)
      const hydrated = await destinationModel.findOne({
        where: { id: destination.id },
        include,
      })
      if (hydrated) {
        return toDestinationDetail(hydrated, userId)
      }
    }

    return toDestinationDetail(destination, userId)
  }

  const deleteDestination = async (
    destinationId,
    { userId, role } = {},
  ) => {
    const destination = await destinationModel.findByPk(destinationId)
    if (!destination) {
      throw new DestinationNotFoundError()
    }

    const isOwner = Boolean(userId && destination.createdBy === userId)
    if (!isOwner && role !== 'admin') {
      throw new DestinationAccessDeniedError()
    }

    if (tripDestinationModel) {
      const linkedStops = await tripDestinationModel.count({
        where: { destinationId: destination.id },
      })
      if (linkedStops > 0) {
        throw new DestinationInUseError()
      }
    }

    const images = (await imageModel.findAll({
      where: { destinationId: destination.id },
    })) || []

    const executeDelete = async (transaction) => {
      for (const image of images) {
        if (!image.publicId) continue
        try {
          const destroyResult = await cloudinaryServiceInstance.uploader.destroy(
            image.publicId,
          )
          if (destroyResult && destroyResult.result === 'not found') {
            // Already removed on Cloudinary.
          }
        } catch (deleteError) {
          logSecurityEvent('cloudinary_delete_failed', {
            error: deleteError.message,
            publicId: image.publicId,
          })
          throw new CloudinaryDeleteError()
        }
      }

      if (typeof imageModel.destroy === 'function') {
        await imageModel.destroy({
          where: { destinationId: destination.id },
          ...(transaction ? { transaction } : {}),
        })
      }

      await destination.destroy(transaction ? { transaction } : undefined)
    }

    if (destinationModel.sequelize?.transaction) {
      await destinationModel.sequelize.transaction(executeDelete)
    } else {
      await executeDelete(null)
    }
  }

  const uploadDestinationImage = async (
    destinationId,
    file,
    { altText, caption, isCover, userId, role } = {},
  ) => {
    // Travellers may contribute to published destinations. Admins retain the
    // ability to manage images on drafts as before.
    const destination = await destinationModel.findByPk(destinationId)
    if (!destination || (destination.status !== 'published' && role !== 'admin')) {
      throw new DestinationNotFoundError()
    }

    // Upload to Cloudinary before creating the database record.
    let uploadResult
    try {
      uploadResult = await uploadBuffer(
        cloudinaryServiceInstance,
        file.buffer,
        {
          resource_type: 'image',
          folder: 'tafera/destinations',
          agent: destinationCloudinaryAgent,
        },
      )
    } catch (error) {
      logSecurityEvent('cloudinary_upload_failed', {
        providerCode: error.code || error.name || 'UNKNOWN',
        ...(Number.isInteger(error.http_code) ? { providerStatus: error.http_code } : {}),
      })
      throw new CloudinaryUploadError()
    }

    // Lock the parent destination row and perform count + create inside a
    // transaction so concurrent uploads cannot both pass the 10-image limit.
    let createdImage
    try {
      createdImage = await destinationModel.sequelize.transaction(
        async (transaction) => {
          // Lock the destination row to serialize per-destination writes.
          await destinationModel.findByPk(destinationId, {
            lock: transaction.LOCK.UPDATE,
            transaction,
          })

          const existingCount = await imageModel.count({
            where: { destinationId },
            transaction,
          })

          if (existingCount >= MAX_IMAGES_PER_DESTINATION) {
            // Compensation: delete the uploaded Cloudinary asset since we
            // will not create the database record.
            try {
              await cloudinaryServiceInstance.uploader.destroy(
                uploadResult.public_id,
              )
            } catch (deleteError) {
              logSecurityEvent('cloudinary_cleanup_failed', {
                error: deleteError.message,
                publicId: uploadResult.public_id,
              })
            }
            throw new DestinationImageLimitExceededError()
          }

          // Determine cover status: if this is the first image and no cover
          // preference was explicitly set, it becomes the cover. Otherwise
          // only one image per destination may be the cover.
          const hasExistingCover = await imageModel.count({
            where: {
              destinationId,
              isCover: true,
            },
            transaction,
          })

          const shouldBeCover =
            isCover === true ||
            (existingCount === 0 && hasExistingCover === 0)

          return imageModel.create({
            destinationId,
            userId: userId || null,
            imageUrl: uploadResult.secure_url,
            publicId: uploadResult.public_id,
            altText: altText || null,
            caption: caption || null,
            isCover: shouldBeCover,
            displayOrder: existingCount + 1,
          }, { transaction })
        },
      )
    } catch (error) {
      if (error instanceof DestinationImageLimitExceededError) {
        throw error
      }

      // Compensation: database create failed after Cloudinary upload
      // succeeded. Attempt to delete the uploaded Cloudinary asset.
      try {
        await cloudinaryServiceInstance.uploader.destroy(
          uploadResult.public_id,
        )
      } catch (deleteError) {
        logSecurityEvent('cloudinary_cleanup_failed', {
          error: deleteError.message,
          publicId: uploadResult.public_id,
        })
      }
      throw error
    }

    return toPublicDestinationImage(createdImage)
  }

  const listDestinationImages = async (destinationId) => {
    // Verify destination exists and is published. Draft destinations are
    // hidden from public image listings, consistent with the public detail
    // policy.
    const destination = await destinationModel.findOne({
      where: {
        id: destinationId,
        status: 'published',
      },
    })
    if (!destination) {
      throw new DestinationNotFoundError()
    }

    const images = await imageModel.findAll({
      where: { destinationId },
      include: [{
        model: userModel,
        as: 'contributor',
        attributes: ['id', 'fullName', 'username', 'profileImage'],
        required: false,
      }],
      order: [['displayOrder', 'ASC'], ['id', 'ASC']],
    })

    return images.map(toPublicDestinationImage)
  }

  // Public community gallery: every traveller-contributed photo across all
  // published destinations. Deliberately not filtered by follows or by the
  // caller's identity so public visitors can browse the whole community.
  const listCommunityImages = async ({ q, country, state, page, limit }) => {
    const destinationWhere = { status: 'published' }

    if (country) {
      destinationWhere.country = { [Op.iLike]: escapeLikePattern(country) }
    }

    if (state) {
      destinationWhere.state = { [Op.iLike]: escapeLikePattern(state) }
    }

    if (q) {
      const pattern = `%${escapeLikePattern(q)}%`
      destinationWhere[Op.or] = [
        'name',
        'slug',
        'country',
        'state',
        'location',
      ].map((field) => ({ [field]: { [Op.iLike]: pattern } }))
    }

    const { count, rows } = await imageModel.findAndCountAll({
      // Seeded/admin gallery images have no contributor. The community gallery
      // shows only real traveller contributions.
      where: { userId: { [Op.ne]: null } },
      include: [
        {
          model: destinationModel,
          as: 'destination',
          where: destinationWhere,
          required: true,
          attributes: ['id', 'name', 'slug', 'country', 'state', 'location'],
        },
        {
          model: userModel,
          as: 'contributor',
          attributes: ['id', 'fullName', 'username', 'profileImage'],
          required: false,
        },
      ],
      order: [['createdAt', 'DESC'], ['id', 'ASC']],
      limit,
      offset: (page - 1) * limit,
      distinct: true,
    })

    const total = Number(count) || 0
    const totalPages = total === 0 ? 0 : Math.ceil(total / limit)

    return {
      photos: rows.map(toCommunityDestinationImage).filter(Boolean),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && total > 0,
      },
    }
  }

  // Personal contributions: all destinations created by this user PLUS any
  // published destinations where this user has contributed at least one photo.
  const listMyDestinationContributions = async (userId) => {
    const contributed = await imageModel.findAll({
      where: { userId },
      attributes: ['destinationId'],
      group: ['destinationId'],
      raw: true,
    })

    const contributedIds = contributed
      .map((row) => row.destinationId)
      .filter(Boolean)

    const where =
      contributedIds.length > 0
        ? {
            [Op.or]: [
              { createdBy: userId },
              {
                id: { [Op.in]: contributedIds },
                status: 'published',
              },
            ],
          }
        : { createdBy: userId }

    const destinations = await destinationModel.findAll({
      where,
      attributes: [...PUBLIC_DESTINATION_FIELDS, 'createdBy'],
      include: [{
        model: imageModel,
        as: 'images',
        where: { userId },
        required: false,
        attributes: [
          'id',
          'imageUrl',
          'altText',
          'caption',
          'displayOrder',
          'isCover',
          'createdAt',
        ],
        separate: true,
        order: [['displayOrder', 'ASC'], ['id', 'ASC']],
      }],
      order: [['createdAt', 'DESC'], ['name', 'ASC'], ['id', 'ASC']],
    })

    return destinations
      .map((dest) => toContributionDestination(dest, userId))
      .filter(Boolean)
  }

  const getMyDestinationContributions = async (identifier, userId) => {
    const idWhere = isUuid(identifier)
      ? { [Op.or]: [{ id: identifier }, { slug: identifier }] }
      : { slug: identifier }

    const include = []
    if (creatorInclude) include.push(creatorInclude)

    const destinationRow = await destinationModel.findOne({
      where: {
        [Op.and]: [
          idWhere,
          { [Op.or]: [{ status: 'published' }, { createdBy: userId }] },
        ],
      },
      attributes: [...PUBLIC_DESTINATION_FIELDS, 'createdBy'],
      include,
    })

    if (!destinationRow) {
      throw new DestinationNotFoundError()
    }

    const destination = toDestinationDetail(destinationRow, userId)

    const images = await imageModel.findAll({
      where: { destinationId: destination.id, userId },
      include: [{
        model: userModel,
        as: 'contributor',
        attributes: ['id', 'fullName', 'username', 'profileImage'],
        required: false,
      }],
      order: [['displayOrder', 'ASC'], ['id', 'ASC']],
    })

    return {
      ...destination,
      isCreator: Boolean(destinationRow.createdBy && destinationRow.createdBy === userId),
      images: images.map(toPublicDestinationImage),
      contributedPhotoCount: images.length,
    }
  }

  const updateDestinationImage = async (
    imageId,
    { altText, displayOrder, isCover } = {},
  ) => {
    const image = await imageModel.findByPk(imageId)
    if (!image) {
      throw new DestinationImageNotFoundError()
    }

    const destination = await destinationModel.findByPk(image.destinationId)
    if (!destination) {
      throw new DestinationNotFoundError()
    }

    const updates = {}
    if (altText !== undefined) updates.altText = altText
    if (displayOrder !== undefined) updates.displayOrder = displayOrder
    if (isCover !== undefined) updates.isCover = isCover

    if (Object.keys(updates).length === 0) {
      return toPublicDestinationImage(image)
    }

    // Lock the parent destination row so concurrent cover changes and
    // deletions cannot bypass the single-cover rule.
    await destinationModel.sequelize.transaction(async (transaction) => {
      // Lock the destination row to serialize per-destination writes.
      await destinationModel.findByPk(image.destinationId, {
        lock: transaction.LOCK.UPDATE,
        transaction,
      })

      // Re-fetch the image inside the transaction to get the locked row
      // state and ensure we operate on the latest version.
      const lockedImage = await imageModel.findByPk(imageId, {
        lock: transaction.LOCK.UPDATE,
        transaction,
      })

      if (!lockedImage) {
        throw new DestinationImageNotFoundError()
      }

      const wasAlreadyCover = lockedImage.isCover === true

      await lockedImage.update(updates, { transaction })

      // If setting this image as cover, unset cover on all other images
      // for the same destination within the same transaction. Check the
      // pre-update cover state so we don't skip this after the instance has
      // been mutated in place.
      if (isCover === true && !wasAlreadyCover) {
        await imageModel.update(
          { isCover: false },
          {
            where: {
              destinationId: lockedImage.destinationId,
              id: { [Op.ne]: imageId },
              isCover: true,
            },
            transaction,
          },
        )
      }
    })

    return toPublicDestinationImage(await imageModel.findByPk(imageId))
  }

  const deleteDestinationImage = async (
    imageId,
    { destinationId, userId, role } = {},
  ) => {
    const image = await imageModel.findByPk(imageId)
    if (!image) {
      throw new DestinationImageNotFoundError()
    }

    if (destinationId && image.destinationId !== destinationId) {
      throw new DestinationImageNotFoundError()
    }

    if (role !== 'admin' && (!userId || image.userId !== userId)) {
      throw new DestinationImageNotFoundError()
    }

    const destination = await destinationModel.findByPk(image.destinationId)
    if (!destination) {
      throw new DestinationNotFoundError()
    }

    const wasCover = image.isCover === true

    await destinationModel.sequelize.transaction(async (transaction) => {
      // Lock the destination row to serialize cover promotion with deletion.
      await destinationModel.findByPk(image.destinationId, {
        lock: transaction.LOCK.UPDATE,
        transaction,
      })

      // Re-fetch the image inside the transaction.
      const lockedImage = await imageModel.findByPk(imageId, {
        lock: transaction.LOCK.UPDATE,
        transaction,
      })

      if (!lockedImage) {
        throw new DestinationImageNotFoundError()
      }

      const wasCoverNow = lockedImage.isCover === true

      // Attempt Cloudinary deletion BEFORE destroying the database record.
      // If Cloudinary throws, we roll back and preserve the DB record.
      try {
        const destroyResult = await cloudinaryServiceInstance.uploader.destroy(
          lockedImage.publicId,
        )

        // Cloudinary returns { result: 'not found' } (resolved, not thrown)
        // when the asset does not exist. Treat that as successful deletion.
        if (
          destroyResult &&
          destroyResult.result === 'not found'
        ) {
          // Asset already gone; consider deletion successful.
        }
      } catch (deleteError) {
        logSecurityEvent('cloudinary_delete_failed', {
          error: deleteError.message,
          publicId: lockedImage.publicId,
        })
        throw new CloudinaryDeleteError()
      }

      // Cloudinary deletion succeeded (or asset not found). Now destroy the
      // database record within the same transaction.
      await lockedImage.destroy({ transaction })

      // If the deleted image was the cover, promote the next image by
      // displayOrder and then ID within the same transaction.
      if (wasCoverNow) {
        const nextImage = await imageModel.findOne({
          where: {
            destinationId: lockedImage.destinationId,
          },
          order: [['displayOrder', 'ASC'], ['id', 'ASC']],
          transaction,
        })

        if (nextImage) {
          await nextImage.update({ isCover: true }, { transaction })
        }
      }
    })
  }

  const reorderDestinationImages = async (destinationId, imageIds) => {
    // Verify destination exists.
    const destination = await destinationModel.findByPk(destinationId)
    if (!destination) {
      throw new DestinationNotFoundError()
    }

    // Verify all supplied images belong to this destination.
    const images = await imageModel.findAll({
      where: {
        id: imageIds,
        destinationId,
      },
    })

    if (images.length !== imageIds.length) {
      throw new DestinationImageNotFoundError()
    }

    // Sort images according to the requested order.
    const orderedImages = imageIds.map((id) =>
      images.find((image) => image.id === id),
    )

    // Lock the parent destination row so concurrent reordering cannot
    // interleave with cover changes or uploads.
    await imageModel.sequelize.transaction(async (transaction) => {
      await destinationModel.findByPk(destinationId, {
        lock: transaction.LOCK.UPDATE,
        transaction,
      })

      await Promise.all(
        orderedImages.map((image, index) =>
          image.update(
            { displayOrder: index + 1 },
            { transaction },
          ),
        ),
      )
    })

    const updatedImages = await imageModel.findAll({
      where: {
        id: imageIds,
        destinationId,
      },
      order: [['displayOrder', 'ASC'], ['id', 'ASC']],
    })

    return updatedImages.map(toPublicDestinationImage)
  }

  const normalizeAreaText = (value) =>
    String(value || '')
      .trim()
      .toLowerCase()
      .replace(/\s+state$/i, '')
      .replace(/\s+/g, ' ')

  const scoreGuideForDestination = (guide, destination) => {
    const destState = normalizeAreaText(destination.state)
    const destLocation = normalizeAreaText(destination.location)
    const destName = normalizeAreaText(destination.name)
    const guideState = normalizeAreaText(guide.state)
    const guideCity = normalizeAreaText(guide.city)
    const specialties = Array.isArray(guide.specialties)
      ? guide.specialties.map((item) => normalizeAreaText(item)).filter(Boolean)
      : []

    let score = 0

    const stateExact = Boolean(destState && guideState && destState === guideState)
    const cityMatchesLocation = Boolean(
      guideCity &&
        guideCity.length >= 3 &&
        ((destLocation && (destLocation.includes(guideCity) || guideCity.includes(destLocation))) ||
          (destName && destName.includes(guideCity))),
    )

    if (stateExact && cityMatchesLocation) {
      score += 100
    } else if (stateExact) {
      score += 60
    } else if (cityMatchesLocation) {
      score += 50
    } else if (
      destState &&
      guideState &&
      (destState.includes(guideState) || guideState.includes(destState))
    ) {
      score += 35
    }

    if (specialties.length > 0) {
      const destTokens = [destState, destLocation, destName].filter(
        (token) => token && token.length >= 3,
      )
      if (
        destTokens.some((token) =>
          specialties.some((spec) => spec.includes(token) || token.includes(spec)),
        )
      ) {
        score += 25
      }
    }

    return score
  }

  const listMatchingVerifiedGuides = async (identifier, { limit = 4 } = {}) => {
    const where = { status: 'published' }
    if (isUuid(identifier)) {
      where[Op.or] = [{ id: identifier }, { slug: identifier }]
    } else {
      where.slug = identifier
    }

    const destination = await destinationModel.findOne({
      where,
      attributes: ['id', 'name', 'slug', 'country', 'state', 'location'],
    })

    if (!destination) {
      throw new DestinationNotFoundError()
    }

    const guideRepo = tourGuideModel || require('../models').TourGuideProfile
    if (!guideRepo || typeof guideRepo.findAll !== 'function') {
      return []
    }

    const guideInclude = userModel
      ? [
          {
            model: userModel,
            as: 'user',
            where: { status: 'active' },
            attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
            required: true,
          },
        ]
      : []

    const verifiedRows = await guideRepo.findAll({
      where: { verificationStatus: 'verified' },
      include: guideInclude,
      order: [
        ['verifiedAt', 'DESC'],
        ['createdAt', 'DESC'],
      ],
    })

    const maxResults = Math.min(Math.max(Number(limit) || 4, 1), 10)

    const ranked = verifiedRows
      .map((row) => toPublicTourGuide(row))
      .filter(Boolean)
      .map((guide) => ({
        guide,
        score: scoreGuideForDestination(guide, destination),
      }))
      .filter((entry) => entry.score > 0)
      .sort((left, right) => {
        if (right.score !== left.score) return right.score - left.score
        const rightTime = right.guide.verifiedAt ? new Date(right.guide.verifiedAt).getTime() : 0
        const leftTime = left.guide.verifiedAt ? new Date(left.guide.verifiedAt).getTime() : 0
        return rightTime - leftTime
      })
      .slice(0, maxResults)
      .map((entry) => entry.guide)

    return ranked
  }

  return {
    createDestination,
    updateDestination,
    deleteDestination,
    getDestination,
    listDestinations,
    listMatchingVerifiedGuides,
    uploadDestinationImage,
    listDestinationImages,
    listCommunityImages,
    listMyDestinationContributions,
    getMyDestinationContributions,
    updateDestinationImage,
    deleteDestinationImage,
    reorderDestinationImages,
  }
}

const destinationService = createDestinationService()

module.exports = {
  createDestinationService,
  destinationService,
}
