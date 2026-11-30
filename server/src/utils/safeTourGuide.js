'use strict'

const {
  resolveIsIdentityVerified,
  resolveIsVerifiedTourGuide,
} = require('./safeUser')

const toPlain = (value) => {
  if (!value || typeof value !== 'object') return null
  return typeof value.get === 'function' ? value.get({ plain: true }) : value
}

const normalizeStringArray = (value) => {
  if (!Array.isArray(value)) return []
  return value.filter((item) => typeof item === 'string' && item.trim().length > 0)
}

const toSafeGuideUser = (user, overrides = {}) => {
  const source = toPlain(user)
  if (!source) return null
  return {
    id: source.id,
    fullName: source.fullName,
    username: source.username ?? null,
    profileImage: source.profileImage ?? null,
    bio: source.bio ?? null,
    isIdentityVerified:
      overrides.isIdentityVerified ?? resolveIsIdentityVerified(source),
    isVerifiedTourGuide:
      overrides.isVerifiedTourGuide ?? resolveIsVerifiedTourGuide(source),
  }
}

const maskNin = (ninLast4) => {
  if (typeof ninLast4 !== 'string' || ninLast4.length !== 4) return null
  return `*******${ninLast4}`
}

// Strict public serializer:
// - ONLY returns verified tour guides (returns null otherwise).
// - NEVER exposes ninLast4, ninHash, selfieImageUrl, selfiePublicId, rejectionReason, or verifiedBy.
const toPublicTourGuide = (profile) => {
  const source = toPlain(profile)
  if (!source || source.verificationStatus !== 'verified') return null

  return {
    id: source.id,
    userId: source.userId,
    city: source.city,
    state: source.state,
    bio: source.bio,
    specialties: normalizeStringArray(source.specialties),
    languages: normalizeStringArray(source.languages),
    dailyRate:
      source.dailyRate !== null && source.dailyRate !== undefined
        ? Number(source.dailyRate)
        : null,
    yearsExperience: Number(source.yearsExperience || 0),
    verificationStatus: 'verified',
    isVerified: true,
    verifiedAt: source.verifiedAt ?? null,
    user: toSafeGuideUser(source.user, {
      isIdentityVerified: true,
      isVerifiedTourGuide: true,
    }),
    createdAt: source.createdAt ?? null,
    updatedAt: source.updatedAt ?? null,
  }
}

// Owner-facing serializer for GET /api/tour-guides/me and POST /api/tour-guides/apply.
// Exposes masked NIN and verification status/feedback, but NEVER exposes ninHash.
const toOwnerTourGuide = (profile) => {
  const source = toPlain(profile)
  if (!source) return null

  return {
    id: source.id,
    userId: source.userId,
    city: source.city,
    state: source.state,
    bio: source.bio,
    specialties: normalizeStringArray(source.specialties),
    languages: normalizeStringArray(source.languages),
    dailyRate:
      source.dailyRate !== null && source.dailyRate !== undefined
        ? Number(source.dailyRate)
        : null,
    yearsExperience: Number(source.yearsExperience || 0),
    verificationStatus: source.verificationStatus,
    isVerified: source.verificationStatus === 'verified',
    rejectionReason: source.rejectionReason ?? null,
    ninLast4: source.ninLast4 ?? null,
    maskedNin: maskNin(source.ninLast4),
    selfieImageUrl: source.selfieImageUrl ?? null,
    verifiedAt: source.verifiedAt ?? null,
    user: toSafeGuideUser(source.user, {
      isVerifiedTourGuide: source.verificationStatus === 'verified',
    }),
    createdAt: source.createdAt ?? null,
    updatedAt: source.updatedAt ?? null,
  }
}

// Admin-facing serializer for GET /api/admin/tour-guides and PATCH /api/admin/tour-guides/:id/verify.
// Exposes masked NIN and selfie photo for verification review, NEVER ninHash.
const toAdminTourGuide = (profile) => {
  const source = toPlain(profile)
  if (!source) return null

  const applicant = toPlain(source.user)

  return {
    id: source.id,
    userId: source.userId,
    city: source.city,
    state: source.state,
    bio: source.bio,
    specialties: normalizeStringArray(source.specialties),
    languages: normalizeStringArray(source.languages),
    dailyRate:
      source.dailyRate !== null && source.dailyRate !== undefined
        ? Number(source.dailyRate)
        : null,
    yearsExperience: Number(source.yearsExperience || 0),
    verificationStatus: source.verificationStatus,
    isVerified: source.verificationStatus === 'verified',
    rejectionReason: source.rejectionReason ?? null,
    ninLast4: source.ninLast4 ?? null,
    maskedNin: maskNin(source.ninLast4),
    selfieImageUrl: source.selfieImageUrl ?? null,
    verifiedAt: source.verifiedAt ?? null,
    verifiedBy: source.verifiedBy ?? null,
    user: applicant
      ? {
          id: applicant.id,
          fullName: applicant.fullName,
          email: applicant.email ?? null,
          username: applicant.username ?? null,
          profileImage: applicant.profileImage ?? null,
          status: applicant.status ?? 'active',
        }
      : null,
    createdAt: source.createdAt ?? null,
    updatedAt: source.updatedAt ?? null,
  }
}

const toTourGuideRequest = (request) => {
  const source = toPlain(request)
  if (!source) return null

  const guideProfile = toPlain(source.guideProfile)

  return {
    id: source.id,
    guideProfileId: source.guideProfileId,
    requesterId: source.requesterId,
    city: source.city,
    state: source.state,
    startDate: source.startDate,
    endDate: source.endDate,
    groupSize: Number(source.groupSize || 1),
    notes: source.notes ?? null,
    status: source.status,
    requester: toSafeGuideUser(source.requester),
    guide: guideProfile
      ? {
          id: guideProfile.id,
          userId: guideProfile.userId,
          city: guideProfile.city,
          state: guideProfile.state,
          dailyRate:
            guideProfile.dailyRate !== null && guideProfile.dailyRate !== undefined
              ? Number(guideProfile.dailyRate)
              : null,
          user: toSafeGuideUser(guideProfile.user),
        }
      : null,
    createdAt: source.createdAt ?? null,
    updatedAt: source.updatedAt ?? null,
  }
}

module.exports = {
  maskNin,
  toPublicTourGuide,
  toOwnerTourGuide,
  toAdminTourGuide,
  toTourGuideRequest,
}
