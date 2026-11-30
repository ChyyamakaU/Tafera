'use strict'

const crypto = require('crypto')
const { Op } = require('sequelize')
const env = require('../config/env')
const defaultCloudinary = require('../config/cloudinary')
const { uploadBuffer } = require('../utils/cloudinaryUpload')
const { createPagination } = require('../utils/pagination')
const { logSecurityEvent } = require('../utils/securityLog')
const {
  toAdminTourGuide,
  toOwnerTourGuide,
  toPublicTourGuide,
  toTourGuideRequest,
} = require('../utils/safeTourGuide')
const {
  InvalidSelfieImageError,
  TourGuideConflictError,
  TourGuideForbiddenError,
  TourGuideNotFoundError,
  TourGuideRequestNotFoundError,
  TourGuideUploadError,
} = require('../utils/tourGuideErrors')
const { createAuditLogService } = require('./auditLogService')

const NIN_HASH_DOMAIN = 'tafera:tour-guide-nin:v1'
const CLOUDINARY_FOLDER = 'tafera/tour-guide-verifications'

const escapeLike = (value) => value.replace(/[%_\\]/g, '\\$&')

const hashNin = (nin, secret = env.SESSION_SECRET) =>
  crypto
    .createHmac('sha256', `${secret}:${NIN_HASH_DOMAIN}`)
    .update(String(nin).trim())
    .digest('hex')

const createTourGuideService = ({
  TourGuideProfile,
  TourGuideRequest,
  User,
  AdminAuditLog,
  cloudinary = defaultCloudinary,
  auditLogService,
  ninSecret = env.SESSION_SECRET,
} = {}) => {
  const getModels = () => {
    const models =
      !TourGuideProfile || !TourGuideRequest || !User ? require('../models') : {}
    return {
      guideModel: TourGuideProfile || models.TourGuideProfile,
      requestModel: TourGuideRequest || models.TourGuideRequest,
      userModel: User || models.User,
      auditLogModel: AdminAuditLog || models.AdminAuditLog,
    }
  }

  const getAuditService = () => {
    if (auditLogService) return auditLogService
    const { auditLogModel } = getModels()
    return auditLogModel ? createAuditLogService({ AdminAuditLog: auditLogModel }) : null
  }

  const destroyCloudinaryAsset = async (publicId) => {
    if (!publicId || typeof cloudinary?.uploader?.destroy !== 'function') return
    try {
      await cloudinary.uploader.destroy(publicId)
    } catch {
      logSecurityEvent('cloudinary_delete_failed', {
        operation: 'tour_guide_selfie_cleanup',
        outcome: 'failure',
      })
    }
  }

  const listVerifiedTourGuides = async ({
    page = 1,
    limit = 12,
    city,
    state,
    search,
  } = {}) => {
    const { guideModel, userModel } = getModels()
    const offset = (page - 1) * limit

    const where = { verificationStatus: 'verified' }
    if (city) {
      where.city = { [Op.iLike]: `%${escapeLike(city)}%` }
    }
    if (state) {
      where.state = { [Op.iLike]: `%${escapeLike(state)}%` }
    }
    if (search) {
      const pattern = `%${escapeLike(search)}%`
      where[Op.or] = [
        { city: { [Op.iLike]: pattern } },
        { state: { [Op.iLike]: pattern } },
        { bio: { [Op.iLike]: pattern } },
        { '$user.full_name$': { [Op.iLike]: pattern } },
      ]
    }

    const { rows, count } = await guideModel.findAndCountAll({
      where,
      include: [
        {
          model: userModel,
          as: 'user',
          where: { status: 'active' },
          attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
          required: true,
        },
      ],
      order: [
        ['verifiedAt', 'DESC'],
        ['createdAt', 'DESC'],
      ],
      limit,
      offset,
      distinct: true,
      subQuery: false,
    })

    const guides = rows.map(toPublicTourGuide).filter(Boolean)

    return {
      guides,
      pagination: createPagination({ page, limit, total: count }),
    }
  }

  const getVerifiedTourGuide = async (guideId) => {
    const { guideModel, userModel } = getModels()
    const profile = await guideModel.findOne({
      where: { id: guideId, verificationStatus: 'verified' },
      include: [
        {
          model: userModel,
          as: 'user',
          where: { status: 'active' },
          attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
          required: true,
        },
      ],
    })

    const safe = toPublicTourGuide(profile)
    if (!safe) {
      throw new TourGuideNotFoundError()
    }
    return safe
  }

  const getMyTourGuideDashboard = async (userId) => {
    const { guideModel, requestModel, userModel } = getModels()

    const profile = await guideModel.findOne({
      where: { userId },
      include: [
        {
          model: userModel,
          as: 'user',
          attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
          required: false,
        },
      ],
    })

    let incomingRequests = []
    if (profile && profile.verificationStatus === 'verified') {
      const incoming = await requestModel.findAll({
        where: { guideProfileId: profile.id },
        include: [
          {
            model: userModel,
            as: 'requester',
            attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
            required: false,
          },
        ],
        order: [['createdAt', 'DESC']],
      })
      incomingRequests = incoming.map(toTourGuideRequest).filter(Boolean)
    }

    const outgoing = await requestModel.findAll({
      where: { requesterId: userId },
      include: [
        {
          model: guideModel,
          as: 'guideProfile',
          attributes: ['id', 'userId', 'city', 'state', 'dailyRate'],
          include: [
            {
              model: userModel,
              as: 'user',
              attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
              required: false,
            },
          ],
          required: false,
        },
      ],
      order: [['createdAt', 'DESC']],
    })

    return {
      profile: toOwnerTourGuide(profile),
      incomingRequests,
      outgoingRequests: outgoing.map(toTourGuideRequest).filter(Boolean),
    }
  }

  const applyForTourGuide = async (userId, input, file) => {
    if (!file || !file.buffer) {
      throw new InvalidSelfieImageError('A selfie verification photo is required.')
    }

    const { guideModel, userModel } = getModels()
    const existing = await guideModel.findOne({ where: { userId } })

    if (existing && existing.verificationStatus === 'verified') {
      throw new TourGuideConflictError(
        'Your tour guide profile is already verified.',
      )
    }

    let uploadResult
    try {
      uploadResult = await uploadBuffer(cloudinary, file.buffer, {
        folder: CLOUDINARY_FOLDER,
        resource_type: 'image',
      })
    } catch (err) {
      logSecurityEvent('cloudinary_upload_failed', {
        operation: 'tour_guide_selfie',
        providerCode: err?.code || 'UPLOAD_FAILED',
      })
      throw new TourGuideUploadError()
    }

    const selfieImageUrl = uploadResult?.secure_url || uploadResult?.url
    const selfiePublicId = uploadResult?.public_id
    if (!selfieImageUrl || !selfiePublicId) {
      throw new TourGuideUploadError()
    }

    const ninLast4 = input.nin.slice(-4)
    const ninHash = hashNin(input.nin, ninSecret)
    const previousPublicId = existing?.selfiePublicId || null

    let savedProfile
    try {
      const payload = {
        city: input.city,
        state: input.state,
        bio: input.bio,
        specialties: input.specialties,
        languages: input.languages,
        dailyRate: input.dailyRate ?? null,
        yearsExperience: input.yearsExperience ?? 0,
        verificationStatus: 'pending',
        rejectionReason: null,
        ninLast4,
        ninHash,
        selfieImageUrl,
        selfiePublicId,
        verifiedAt: null,
        verifiedBy: null,
      }

      if (existing) {
        await existing.update(payload)
        savedProfile = existing
      } else {
        savedProfile = await guideModel.create({
          userId,
          ...payload,
        })
      }
    } catch (err) {
      await destroyCloudinaryAsset(selfiePublicId)
      throw err
    }

    if (previousPublicId && previousPublicId !== selfiePublicId) {
      await destroyCloudinaryAsset(previousPublicId)
    }

    const withUser =
      (await guideModel.findOne({
        where: { id: savedProfile.id },
        include: [
          {
            model: userModel,
            as: 'user',
            attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
            required: false,
          },
        ],
      })) || savedProfile

    return toOwnerTourGuide(withUser)
  }

  const createTourGuideRequest = async (requesterId, guideId, input) => {
    const { guideModel, requestModel, userModel } = getModels()

    const guideProfile = await guideModel.findOne({
      where: { id: guideId, verificationStatus: 'verified' },
      include: [
        {
          model: userModel,
          as: 'user',
          where: { status: 'active' },
          attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
          required: true,
        },
      ],
    })

    if (!guideProfile) {
      throw new TourGuideNotFoundError()
    }

    if (guideProfile.userId === requesterId) {
      throw new TourGuideConflictError(
        'You cannot request yourself as a tour guide.',
      )
    }

    const created = await requestModel.create({
      guideProfileId: guideProfile.id,
      requesterId,
      city: input.city,
      state: input.state,
      startDate: input.startDate,
      endDate: input.endDate,
      groupSize: input.groupSize ?? 1,
      notes: input.notes ?? null,
      status: 'pending',
    })

    const hydrated =
      (await requestModel.findOne({
        where: { id: created.id },
        include: [
          {
            model: userModel,
            as: 'requester',
            attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
            required: false,
          },
          {
            model: guideModel,
            as: 'guideProfile',
            attributes: ['id', 'userId', 'city', 'state', 'dailyRate'],
            include: [
              {
                model: userModel,
                as: 'user',
                attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
                required: false,
              },
            ],
            required: false,
          },
        ],
      })) || created

    return toTourGuideRequest(hydrated)
  }

  const updateTourGuideRequestStatus = async (actorUserId, requestId, { status }) => {
    const { guideModel, requestModel, userModel } = getModels()

    const request = await requestModel.findOne({
      where: { id: requestId },
      include: [
        {
          model: userModel,
          as: 'requester',
          attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
          required: false,
        },
        {
          model: guideModel,
          as: 'guideProfile',
          attributes: ['id', 'userId', 'city', 'state', 'dailyRate', 'verificationStatus'],
          include: [
            {
              model: userModel,
              as: 'user',
              attributes: ['id', 'fullName', 'username', 'profileImage', 'bio'],
              required: false,
            },
          ],
          required: false,
        },
      ],
    })

    if (!request) {
      throw new TourGuideRequestNotFoundError()
    }

    const isRequester = request.requesterId === actorUserId
    const isVerifiedGuide =
      request.guideProfile?.userId === actorUserId &&
      request.guideProfile?.verificationStatus === 'verified'

    if (!isRequester && !isVerifiedGuide) {
      throw new TourGuideForbiddenError()
    }

    if (status === 'cancelled') {
      if (!isRequester) {
        throw new TourGuideForbiddenError('Only the traveller who submitted this request can cancel it.')
      }
      if (!['pending', 'accepted'].includes(request.status)) {
        throw new TourGuideConflictError('Only pending or accepted requests can be cancelled.')
      }
    } else if (status === 'accepted' || status === 'declined') {
      if (!isVerifiedGuide) {
        throw new TourGuideForbiddenError('Only the assigned verified tour guide can respond to this request.')
      }
      if (request.status !== 'pending') {
        throw new TourGuideConflictError('Only pending requests can be accepted or declined.')
      }
    } else if (status === 'completed') {
      if (!isVerifiedGuide) {
        throw new TourGuideForbiddenError('Only the assigned verified tour guide can mark this request completed.')
      }
      if (request.status !== 'accepted') {
        throw new TourGuideConflictError('Only accepted requests can be marked as completed.')
      }
    }

    await request.update({ status })
    return toTourGuideRequest(request)
  }

  const listAdminTourGuides = async ({
    page = 1,
    limit = 20,
    status,
    search,
  } = {}) => {
    const { guideModel, userModel } = getModels()
    const offset = (page - 1) * limit

    const where = {}
    if (status) {
      where.verificationStatus = status
    }
    if (search) {
      const pattern = `%${escapeLike(search)}%`
      where[Op.or] = [
        { city: { [Op.iLike]: pattern } },
        { state: { [Op.iLike]: pattern } },
        { '$user.full_name$': { [Op.iLike]: pattern } },
        { '$user.email$': { [Op.iLike]: pattern } },
      ]
    }

    const { rows, count } = await guideModel.findAndCountAll({
      where,
      include: [
        {
          model: userModel,
          as: 'user',
          attributes: ['id', 'fullName', 'email', 'username', 'profileImage', 'status'],
          required: false,
        },
      ],
      order: [['createdAt', 'DESC']],
      limit,
      offset,
      distinct: true,
      subQuery: false,
    })

    return {
      applications: rows.map(toAdminTourGuide).filter(Boolean),
      pagination: createPagination({ page, limit, total: count }),
    }
  }

  const verifyAdminTourGuide = async (
    adminId,
    guideId,
    { status, rejectionReason = null },
  ) => {
    const { guideModel, userModel } = getModels()

    const profile = await guideModel.findOne({
      where: { id: guideId },
      include: [
        {
          model: userModel,
          as: 'user',
          attributes: ['id', 'fullName', 'email', 'username', 'profileImage', 'status'],
          required: false,
        },
      ],
    })

    if (!profile) {
      throw new TourGuideNotFoundError('Tour guide application not found.')
    }

    const previousStatus = profile.verificationStatus
    const nextValues =
      status === 'verified'
        ? {
            verificationStatus: 'verified',
            verifiedAt: new Date(),
            verifiedBy: adminId,
            rejectionReason: null,
          }
        : {
            verificationStatus: 'rejected',
            verifiedAt: null,
            verifiedBy: adminId,
            rejectionReason:
              rejectionReason || 'Verification details could not be approved. Please resubmit clear documents.',
          }

    await profile.update(nextValues)

    // Coupling: approving a Tour Guide application (which already required NIN +
    // Selfie) automatically verifies the user's community identity as well.
    if (status === 'verified' && profile.userId) {
      const identityPatch = {
        identityVerificationStatus: 'verified',
        identityVerifiedAt: nextValues.verifiedAt,
        identityVerifiedBy: adminId,
        identityRejectionReason: null,
        ...(profile.ninLast4 ? { identityNinLast4: profile.ninLast4 } : {}),
        ...(profile.selfieImageUrl ? { identitySelfieUrl: profile.selfieImageUrl } : {}),
        ...(profile.selfiePublicId ? { identitySelfiePublicId: profile.selfiePublicId } : {}),
      }

      if (profile.user && typeof profile.user.update === 'function') {
        await profile.user.update(identityPatch)
      } else if (typeof userModel?.update === 'function') {
        await userModel.update(identityPatch, { where: { id: profile.userId } })
      } else if (typeof userModel?.findByPk === 'function') {
        const applicantUser = await userModel.findByPk(profile.userId)
        if (applicantUser && typeof applicantUser.update === 'function') {
          await applicantUser.update(identityPatch)
        } else if (applicantUser) {
          Object.assign(applicantUser, identityPatch)
        }
      }
    }

    const audit = getAuditService()
    if (audit && typeof audit.recordAction === 'function') {
      try {
        await audit.recordAction({
          adminId,
          action:
            status === 'verified'
              ? 'tour_guide.verify'
              : 'tour_guide.reject',
          targetType: 'tour_guide_profile',
          targetId: profile.id,
          reason: nextValues.rejectionReason,
          metadata: {
            applicantUserId: profile.userId,
            previousStatus,
            nextStatus: status,
          },
        })
      } catch {
        // Audit logging failure must not roll back a valid admin decision.
      }
    }

    return toAdminTourGuide(profile)
  }

  return {
    listVerifiedTourGuides,
    getVerifiedTourGuide,
    getMyTourGuideDashboard,
    applyForTourGuide,
    createTourGuideRequest,
    updateTourGuideRequestStatus,
    listAdminTourGuides,
    verifyAdminTourGuide,
  }
}

module.exports = {
  hashNin,
  createTourGuideService,
}
