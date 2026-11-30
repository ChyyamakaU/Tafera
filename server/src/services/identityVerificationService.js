'use strict'

const { z } = require('zod')
const { Op } = require('sequelize')
const env = require('../config/env')
const defaultCloudinary = require('../config/cloudinary')
const { uploadBuffer } = require('../utils/cloudinaryUpload')
const { createPagination } = require('../utils/pagination')
const { logSecurityEvent } = require('../utils/securityLog')
const { maskNin } = require('../utils/safeTourGuide')
const { hashNin } = require('./tourGuideService')
const { parseWith } = require('../validators/auth')
const { UUID_PATTERN, paginationQuerySchema } = require('../validators/social')
const {
  InvalidSelfieImageError,
  TourGuideConflictError,
  TourGuideNotFoundError,
  TourGuideUploadError,
  TourGuideValidationError,
} = require('../utils/tourGuideErrors')
const { createAuditLogService } = require('./auditLogService')

const CLOUDINARY_FOLDER = 'tafera/identity-verifications'
const NIN_PATTERN = /^\d{11}$/
const IDENTITY_STATUSES = ['unverified', 'pending', 'verified', 'rejected']

const escapeLike = (value) => value.replace(/[%_\\]/g, '\\$&')

const emptyToUndefined = (value) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

const emptyToNull = (value) =>
  typeof value === 'string' && value.trim() === '' ? null : value

const submitIdentitySchema = z.object({
  nin: z
    .string({ message: 'NIN is required.' })
    .trim()
    .regex(NIN_PATTERN, 'NIN must be exactly 11 digits.'),
})

const adminIdentityListQuerySchema = paginationQuerySchema.extend({
  status: z.preprocess(emptyToUndefined, z.enum(IDENTITY_STATUSES).optional()),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(120).optional()),
})

const adminVerifyIdentitySchema = z.object({
  status: z.enum(['verified', 'rejected'], {
    message: 'Verification decision must be verified or rejected.',
  }),
  rejectionReason: z
    .preprocess(
      emptyToNull,
      z.string().trim().max(1000, 'Rejection reason must be at most 1000 characters.').nullable(),
    )
    .optional(),
  reason: z
    .preprocess(
      emptyToNull,
      z.string().trim().max(1000, 'Reason must be at most 1000 characters.').nullable(),
    )
    .optional(),
})

const userIdParamSchema = z.object({
  userId: z
    .string({ message: 'User ID must be a valid UUID.' })
    .trim()
    .regex(UUID_PATTERN, 'Enter a valid user id.')
    .transform((value) => value.toLowerCase()),
})

const parseOrThrow = (schema, data) => {
  try {
    return parseWith(schema, data)
  } catch (err) {
    if (err.code === 'VALIDATION_ERROR') {
      throw new TourGuideValidationError(err.message, err.details)
    }
    throw err
  }
}

const toPlain = (value) => {
  if (!value || typeof value !== 'object') return null
  return typeof value.get === 'function' ? value.get({ plain: true }) : value
}

// Owner serializer: returns own verification status, masked NIN, and selfie preview.
// NEVER exposes identityNinHash or raw NIN.
const toOwnerIdentityVerification = (user) => {
  const source = toPlain(user)
  if (!source) return null
  const status = source.identityVerificationStatus || 'unverified'
  return {
    status,
    isIdentityVerified: status === 'verified',
    ninLast4: source.identityNinLast4 ?? null,
    maskedNin: maskNin(source.identityNinLast4),
    selfieImageUrl: source.identitySelfieUrl ?? null,
    rejectionReason: source.identityRejectionReason ?? null,
    verifiedAt: source.identityVerifiedAt ?? null,
  }
}

// Admin serializer: includes user identity metadata + masked NIN + selfie photo.
// NEVER exposes identityNinHash or passwordHash.
const toAdminIdentityVerification = (user) => {
  const source = toPlain(user)
  if (!source) return null
  const status = source.identityVerificationStatus || 'unverified'
  return {
    userId: source.id,
    fullName: source.fullName,
    email: source.email ?? null,
    username: source.username ?? null,
    profileImage: source.profileImage ?? null,
    status,
    isIdentityVerified: status === 'verified',
    ninLast4: source.identityNinLast4 ?? null,
    maskedNin: maskNin(source.identityNinLast4),
    selfieImageUrl: source.identitySelfieUrl ?? null,
    rejectionReason: source.identityRejectionReason ?? null,
    verifiedAt: source.identityVerifiedAt ?? null,
    verifiedBy: source.identityVerifiedBy ?? null,
    updatedAt: source.updatedAt ?? null,
  }
}

const createIdentityVerificationService = ({
  User,
  AdminAuditLog,
  cloudinary = defaultCloudinary,
  auditLogService,
  ninSecret = env.SESSION_SECRET,
} = {}) => {
  const getModels = () => {
    const models = !User ? require('../models') : {}
    return {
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
        operation: 'identity_selfie_cleanup',
        outcome: 'failure',
      })
    }
  }

  const getMyIdentityVerification = async (userId) => {
    const { userModel } = getModels()
    const user = await userModel.findByPk(userId)
    if (!user) {
      throw new TourGuideNotFoundError('User account not found.')
    }
    return toOwnerIdentityVerification(user)
  }

  const submitIdentityVerification = async (userId, { nin }, file) => {
    if (!file || !file.buffer) {
      throw new InvalidSelfieImageError('A selfie verification photo is required.')
    }

    const { userModel } = getModels()
    const user = await userModel.findByPk(userId)
    if (!user) {
      throw new TourGuideNotFoundError('User account not found.')
    }

    if (user.identityVerificationStatus === 'verified') {
      throw new TourGuideConflictError('Your identity is already verified.')
    }

    let uploadResult
    try {
      uploadResult = await uploadBuffer(cloudinary, file.buffer, {
        folder: CLOUDINARY_FOLDER,
        resource_type: 'image',
      })
    } catch (err) {
      logSecurityEvent('cloudinary_upload_failed', {
        operation: 'identity_selfie',
        providerCode: err?.code || 'UPLOAD_FAILED',
      })
      throw new TourGuideUploadError()
    }

    const selfieUrl = uploadResult?.secure_url || uploadResult?.url
    const selfiePublicId = uploadResult?.public_id
    if (!selfieUrl || !selfiePublicId) {
      throw new TourGuideUploadError()
    }

    const ninLast4 = nin.slice(-4)
    const ninHash = hashNin(nin, ninSecret)
    const previousPublicId = user.identitySelfiePublicId || null

    try {
      await user.update({
        identityVerificationStatus: 'pending',
        identityNinLast4: ninLast4,
        identityNinHash: ninHash,
        identitySelfieUrl: selfieUrl,
        identitySelfiePublicId: selfiePublicId,
        identityRejectionReason: null,
        identityVerifiedAt: null,
        identityVerifiedBy: null,
      })
    } catch (err) {
      await destroyCloudinaryAsset(selfiePublicId)
      throw err
    }

    if (previousPublicId && previousPublicId !== selfiePublicId) {
      await destroyCloudinaryAsset(previousPublicId)
    }

    return toOwnerIdentityVerification(user)
  }

  const listAdminIdentityVerifications = async ({
    page = 1,
    limit = 20,
    status,
    search,
  } = {}) => {
    const { userModel } = getModels()
    const offset = (page - 1) * limit

    const where = {
      identityVerificationStatus: status || { [Op.in]: ['pending', 'verified', 'rejected'] },
    }

    if (search) {
      const pattern = `%${escapeLike(search)}%`
      where[Op.or] = [
        { fullName: { [Op.iLike]: pattern } },
        { email: { [Op.iLike]: pattern } },
        { username: { [Op.iLike]: pattern } },
      ]
    }

    const { rows, count } = await userModel.findAndCountAll({
      where,
      order: [['updatedAt', 'DESC']],
      limit,
      offset,
    })

    return {
      verifications: rows.map(toAdminIdentityVerification).filter(Boolean),
      pagination: createPagination({ page, limit, total: count }),
    }
  }

  const verifyAdminIdentity = async (
    adminId,
    userId,
    { status, rejectionReason = null },
  ) => {
    const { userModel } = getModels()
    const user = await userModel.findByPk(userId)
    if (!user) {
      throw new TourGuideNotFoundError('User verification submission not found.')
    }

    const previousStatus = user.identityVerificationStatus || 'unverified'
    const nextValues =
      status === 'verified'
        ? {
            identityVerificationStatus: 'verified',
            identityVerifiedAt: new Date(),
            identityVerifiedBy: adminId,
            identityRejectionReason: null,
          }
        : {
            identityVerificationStatus: 'rejected',
            identityVerifiedAt: null,
            identityVerifiedBy: adminId,
            identityRejectionReason:
              rejectionReason ||
              'Identity verification could not be approved. Please resubmit a clear selfie and valid 11-digit NIN.',
          }

    await user.update(nextValues)

    const audit = getAuditService()
    if (audit && typeof audit.recordAction === 'function') {
      try {
        await audit.recordAction({
          adminId,
          action: status === 'verified' ? 'identity.verify' : 'identity.reject',
          targetType: 'user',
          targetId: user.id,
          reason: nextValues.identityRejectionReason,
          metadata: {
            previousStatus,
            nextStatus: status,
          },
        })
      } catch {
        // Audit log failure must not block admin approval.
      }
    }

    return toAdminIdentityVerification(user)
  }

  return {
    getMyIdentityVerification,
    submitIdentityVerification,
    listAdminIdentityVerifications,
    verifyAdminIdentity,
  }
}

module.exports = {
  createIdentityVerificationService,
  toOwnerIdentityVerification,
  toAdminIdentityVerification,
  parseSubmitIdentityVerification: (body) => parseOrThrow(submitIdentitySchema, body || {}),
  parseAdminIdentityVerificationsQuery: (query) =>
    parseOrThrow(adminIdentityListQuerySchema, query || {}),
  parseAdminVerifyIdentity: (body) => {
    const parsed = parseOrThrow(adminVerifyIdentitySchema, body || {})
    return {
      status: parsed.status,
      rejectionReason: parsed.rejectionReason ?? parsed.reason ?? null,
    }
  },
  parseIdentityUserIdParam: (params) => parseOrThrow(userIdParamSchema, params || {}),
}
