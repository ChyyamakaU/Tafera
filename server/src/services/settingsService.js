'use strict'

const { Op } = require('sequelize')
const env = require('../config/env')
const defaultPasswordService = require('./passwordService')
const defaultSessionService = require('./sessionService')
const { toPublicUser } = require('../utils/safeUser')
const { maskNin, toOwnerTourGuide } = require('../utils/safeTourGuide')
const {
  mergeUserPreferences,
  normalizeUserPreferences,
} = require('../utils/userPreferences')
const { InvalidCredentialsError } = require('../utils/authErrors')
const { logSecurityEvent } = require('../utils/securityLog')
const {
  TourGuideError,
  TourGuideNotFoundError,
  TourGuideValidationError,
} = require('../utils/tourGuideErrors')
const {
  getCapitalForState,
  getStateCapitalMismatch,
  normalizeStateName,
} = require('../constants/nigeriaStates')

class ActiveGroupTripConflictError extends TourGuideError {
  constructor(
    message = 'You cannot delete your account while organizing an upcoming group trip with confirmed participants. Cancel or complete the trip first.',
  ) {
    super(message, {
      status: 409,
      code: 'ACTIVE_GROUP_TRIP_CONFLICT',
    })
  }
}

const toPlain = (value) => {
  if (!value || typeof value !== 'object') return null
  return typeof value.get === 'function' ? value.get({ plain: true }) : value
}

const createSettingsService = ({
  User,
  TourGuideProfile,
  Trip,
  TripParticipant,
  ScrapbookJournal,
  Destination,
  SafetyAlert,
  passwords = defaultPasswordService,
  sessions = defaultSessionService,
  nodeEnv = env.NODE_ENV,
} = {}) => {
  const getModels = () => {
    const needsRegistry = !User
    const registry = needsRegistry ? require('../models') : {}
    return {
      userModel: User || registry.User,
      guideModel: TourGuideProfile !== undefined ? TourGuideProfile : registry.TourGuideProfile,
      tripModel: Trip !== undefined ? Trip : registry.Trip,
      participantModel:
        TripParticipant !== undefined ? TripParticipant : registry.TripParticipant,
      scrapbookModel:
        ScrapbookJournal !== undefined ? ScrapbookJournal : registry.ScrapbookJournal,
      destinationModel:
        Destination !== undefined ? Destination : registry.Destination,
      safetyAlertModel:
        SafetyAlert !== undefined ? SafetyAlert : registry.SafetyAlert,
    }
  }

  const findUserWithPassword = async (userId) => {
    const { userModel } = getModels()
    if (typeof userModel.scope === 'function') {
      return userModel.scope('withPassword').findByPk(userId)
    }
    return userModel.findByPk(userId)
  }

  const buildSettingsPayload = (user, guideProfile) => {
    const plain = toPlain(user)
    const guide = toPlain(guideProfile)
    const identityStatus = plain.identityVerificationStatus || 'unverified'
    const guideStatus = guide?.verificationStatus || 'none'

    return {
      account: {
        id: plain.id,
        fullName: plain.fullName,
        username: plain.username ?? null,
        email: plain.email,
        emailVerified: plain.emailVerifiedAt !== null && plain.emailVerifiedAt !== undefined,
        role: plain.role || 'user',
        createdAt: plain.createdAt ?? null,
      },
      verification: {
        identityVerificationStatus: identityStatus,
        isIdentityVerified: identityStatus === 'verified',
        maskedNin: maskNin(plain.identityNinLast4),
        identityRejectionReason: plain.identityRejectionReason ?? null,
        tourGuideStatus: guideStatus,
        isVerifiedTourGuide: guideStatus === 'verified',
      },
      preferences: normalizeUserPreferences(plain.preferences),
    }
  }

  const getSettings = async (userId) => {
    const { userModel, guideModel } = getModels()
    const user = await userModel.findByPk(userId)
    if (!user) {
      throw new TourGuideNotFoundError('User account not found.')
    }

    let guideProfile = null
    if (guideModel && typeof guideModel.findOne === 'function') {
      try {
        guideProfile = await guideModel.findOne({
          where: { userId },
          attributes: ['id', 'verificationStatus'],
        })
      } catch {
        guideProfile = null
      }
    }

    return buildSettingsPayload(user, guideProfile)
  }

  const updateSettings = async (userId, input) => {
    const { userModel, guideModel } = getModels()
    const user = await userModel.findByPk(userId)
    if (!user) {
      throw new TourGuideNotFoundError('User account not found.')
    }

    const existingPrefs = normalizeUserPreferences(user.preferences)
    const updates = { ...input }
    const prevState = normalizeStateName(existingPrefs.homeState)

    if (updates.homeState !== undefined && updates.homeState !== null) {
      const canonical = normalizeStateName(updates.homeState)
      if (!canonical) {
        throw new TourGuideValidationError(
          'Select a valid Nigerian state or Federal Capital Territory.',
          [
            {
              field: 'homeState',
              message: 'Select a valid Nigerian state or Federal Capital Territory.',
            },
          ],
        )
      }
      updates.homeState = canonical
    }

    const nextState =
      updates.homeState !== undefined ? updates.homeState : prevState

    if (
      updates.homeCity !== undefined &&
      typeof updates.homeCity === 'string' &&
      nextState
    ) {
      const mismatch = getStateCapitalMismatch(nextState, updates.homeCity)
      if (mismatch) {
        throw new TourGuideValidationError(mismatch.message, [
          { field: 'homeCity', message: mismatch.message },
        ])
      }
    }

    if (
      updates.homeState !== undefined &&
      nextState &&
      nextState !== prevState &&
      updates.homeCity === undefined
    ) {
      updates.homeCity = getCapitalForState(nextState)
    }

    const nextPreferences = mergeUserPreferences(user.preferences, updates)
    await user.update({ preferences: nextPreferences })

    let guideProfile = null
    if (guideModel && typeof guideModel.findOne === 'function') {
      try {
        guideProfile = await guideModel.findOne({
          where: { userId },
          attributes: ['id', 'verificationStatus'],
        })
      } catch {
        guideProfile = null
      }
    }

    return buildSettingsPayload(user, guideProfile)
  }

  const changePassword = async (userId, { currentPassword, newPassword }, { req } = {}) => {
    const user = await findUserWithPassword(userId)
    if (!user) {
      throw new TourGuideNotFoundError('User account not found.')
    }

    const matches =
      typeof user.passwordHash === 'string' &&
      user.passwordHash.length > 0 &&
      (await passwords.verifyPassword(currentPassword, user.passwordHash))
    if (!matches) {
      logSecurityEvent('auth_password_change_failed', {
        reason: 'invalid_current_password',
        outcome: 'failure',
      })
      throw new InvalidCredentialsError('Current password is incorrect.')
    }

    const nextHash = await passwords.hashPassword(newPassword)
    const nextAuthVersion = Number(user.authVersion || 1) + 1

    await user.update({
      passwordHash: nextHash,
      authVersion: nextAuthVersion,
    })

    // Keep the caller's active session aligned with the rotated authVersion while
    // invalidating any older sessions on other devices.
    if (req?.session) {
      req.session.authVersion = nextAuthVersion
    }

    logSecurityEvent('auth_password_changed', {
      outcome: 'success',
    })

    return { updated: true }
  }

  const exportUserData = async (userId) => {
    const {
      userModel,
      guideModel,
      tripModel,
      scrapbookModel,
      destinationModel,
      safetyAlertModel,
    } = getModels()

    const user = await userModel.findByPk(userId)
    if (!user) {
      throw new TourGuideNotFoundError('User account not found.')
    }

    const safeReadAll = async (model, query) => {
      if (!model || typeof model.findAll !== 'function') return []
      try {
        const rows = await model.findAll(query)
        return rows.map(toPlain).filter(Boolean)
      } catch {
        return []
      }
    }

    const [guideRaw, tripsRaw, scrapbooksRaw, destinationsRaw, safetyAlertsRaw] =
      await Promise.all([
        guideModel && typeof guideModel.findOne === 'function'
          ? guideModel.findOne({ where: { userId } }).catch(() => null)
          : null,
        safeReadAll(tripModel, { where: { userId }, order: [['createdAt', 'DESC']] }),
        safeReadAll(scrapbookModel, { where: { userId }, order: [['createdAt', 'DESC']] }),
        safeReadAll(destinationModel, {
          where: { createdBy: userId },
          order: [['createdAt', 'DESC']],
        }),
        safeReadAll(safetyAlertModel, {
          where: { authorId: userId },
          order: [['createdAt', 'DESC']],
        }),
      ])

    const settings = buildSettingsPayload(user, guideRaw)

    return {
      exportedAt: new Date().toISOString(),
      standard: 'NDPA-user-data-export-v1',
      profile: {
        ...toPublicUser(user),
        isVerifiedTourGuide: settings.verification.isVerifiedTourGuide,
      },
      verification: settings.verification,
      preferences: settings.preferences,
      trips: tripsRaw.map((t) => ({
        id: t.id,
        title: t.title,
        description: t.description ?? null,
        tripType: t.tripType,
        status: t.status,
        startDate: t.startDate,
        endDate: t.endDate,
        maxParticipants: t.maxParticipants ?? null,
        createdAt: t.createdAt ?? null,
      })),
      scrapbooks: scrapbooksRaw.map((s) => ({
        id: s.id,
        title: s.title,
        description: s.description ?? null,
        isPublic: Boolean(s.isPublic),
        tripId: s.tripId ?? null,
        createdAt: s.createdAt ?? null,
      })),
      destinations: destinationsRaw.map((d) => ({
        id: d.id,
        name: d.name,
        slug: d.slug,
        country: d.country,
        state: d.state ?? null,
        location: d.location ?? null,
        description: d.description ?? null,
        status: d.status,
        createdAt: d.createdAt ?? null,
      })),
      tourGuideProfile: guideRaw ? toOwnerTourGuide(guideRaw) : null,
      safetyAlerts: safetyAlertsRaw.map((a) => ({
        id: a.id,
        city: a.city,
        state: a.state,
        corridorOrLandmark: a.corridorOrLandmark,
        category: a.category,
        severity: a.severity,
        title: a.title,
        summary: a.summary,
        status: a.status,
        hideReporterIdentity: Boolean(a.hideReporterIdentity),
        createdAt: a.createdAt ?? null,
      })),
    }
  }

  const deleteAccount = async (userId, { currentPassword }, { req, res } = {}) => {
    const { tripModel, participantModel } = getModels()
    const user = await findUserWithPassword(userId)
    if (!user) {
      throw new TourGuideNotFoundError('User account not found.')
    }

    const matches =
      typeof user.passwordHash === 'string' &&
      user.passwordHash.length > 0 &&
      (await passwords.verifyPassword(currentPassword, user.passwordHash))
    if (!matches) {
      logSecurityEvent('account_deletion_failed', {
        reason: 'invalid_current_password',
        outcome: 'failure',
      })
      throw new InvalidCredentialsError('Current password is incorrect.')
    }

    // Prevent deleting an account that is currently hosting an active upcoming
    // group trip with confirmed participants.
    if (
      tripModel &&
      typeof tripModel.findAll === 'function' &&
      participantModel &&
      typeof participantModel.count === 'function'
    ) {
      const today = new Date().toISOString().slice(0, 10)
      const upcomingGroupTrips = await tripModel.findAll({
        where: {
          userId,
          tripType: 'group',
          status: 'published',
          endDate: { [Op.gte]: today },
        },
        attributes: ['id'],
      })

      if (upcomingGroupTrips.length > 0) {
        const tripIds = upcomingGroupTrips.map((t) => t.id)
        const confirmedCount = await participantModel.count({
          where: {
            tripId: { [Op.in]: tripIds },
            status: 'approved',
          },
        })
        if (confirmedCount > 0) {
          throw new ActiveGroupTripConflictError()
        }
      }
    }

    await user.destroy()

    if (req && res && typeof sessions?.destroySession === 'function') {
      try {
        await sessions.destroySession(req, { res, nodeEnv })
      } catch {
        // Account record is already deleted; ignore cleanup errors.
      }
    }

    logSecurityEvent('account_deleted', {
      outcome: 'success',
    })

    return { deleted: true }
  }

  return {
    getSettings,
    updateSettings,
    changePassword,
    exportUserData,
    deleteAccount,
  }
}

module.exports = {
  ActiveGroupTripConflictError,
  createSettingsService,
}
