/* eslint-disable no-undef */
'use strict'

const env = require('../config/env')
const { CURRENT_LEGAL_VERSION } = require('../constants/legal')
const passwordService = require('./passwordService')
const sessionService = require('./sessionService')
const {
  emailVerificationService,
} = require('./emailVerificationService')
const { welcomeMessageService } = require('./welcomeMessageService')
const { supabaseAuthService } = require('./supabaseAuthService')
const { toPublicUser } = require('../utils/safeUser')
const { getCsrfToken } = require('../utils/csrf')
const { logSecurityEvent } = require('../utils/securityLog')
const { SessionStoreUnavailableError } = require('../utils/sessionErrors')
const {
  AuthError,
  EmailInUseError,
  InvalidCredentialsError,
  AccountInactiveError,
} = require('../utils/authErrors')

const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$sFnQNpdPu9GxoLznhPvjCA$AQOaU8UHZB3fbeYdsTe2XfVX3W5RabpuHbfPvryAH7A'

const normalizeEmail = (email) => email.trim().toLowerCase()

const createAuthService = ({
  User,
  TourGuideProfile,
  passwords = passwordService,
  sessions = sessionService,
  verifications = emailVerificationService,
  supabaseAuth = supabaseAuthService,
  welcomeMessages,
  nodeEnv = env.NODE_ENV,
  now = () => Date.now(),
} = {}) => {
  // Load the model registry lazily when no model is supplied so unit tests can
  // inject an isolated model without opening the default database connection.
  const userModel = User || require('../models').User
  const activeWelcomeMessages =
    welcomeMessages !== undefined
      ? welcomeMessages
      : User
        ? null
        : welcomeMessageService

  const resolveVerifiedTourGuide = async (user) => {
    if (!user || !user.id) return false
    if (typeof user.isVerifiedTourGuide === 'boolean') {
      return user.isVerifiedTourGuide
    }
    if (user.tourGuideProfile !== undefined) {
      return user.tourGuideProfile?.verificationStatus === 'verified'
    }
    if (TourGuideProfile === null) return false

    try {
      const model = TourGuideProfile || require('../models').TourGuideProfile
      if (!model || typeof model.findOne !== 'function') return false
      const profile = await model.findOne({
        where: { userId: user.id, verificationStatus: 'verified' },
        attributes: ['id'],
      })
      return Boolean(profile)
    } catch {
      return false
    }
  }

  const register = async ({ fullName, email, password }, { req, res }) => {
    const normalizedEmail = normalizeEmail(email)

    const existing = await userModel.findOne({
      where: { email: normalizedEmail },
      attributes: ['id'],
    })

    if (existing) {
      throw new EmailInUseError()
    }

    const passwordHash = await passwords.hashPassword(password)

    let user
    let emailVerificationSent = false

    try {
      user = await userModel.create({
        fullName,
        email: normalizedEmail,
        passwordHash,
        // Public registration never reads role/status/authVersion/terms fields from input.
        role: 'user',
        status: 'active',
        authVersion: 1,
        termsAcceptedAt: new Date(now()),
        termsVersion: CURRENT_LEGAL_VERSION,
      })
    } catch (err) {
      if (err.name === 'SequelizeUniqueConstraintError') {
        throw new EmailInUseError()
      }

      throw err
    }

    try {
      await sessions.createAuthenticatedSession(req, user, {
        res,
        nodeEnv,
        now: now(),
      })
    } catch (err) {
      // Do not leave an account that the client was told was not created. If
      // cleanup itself fails, the unique email still prevents duplicates.
      try {
        await user.destroy()
      } catch {
        logSecurityEvent(
          'auth_registration_cleanup_failed',
          { operation: 'destroy_user', outcome: 'failure' },
          'error',
        )
      }

      throw err
    }

    try {
      const sendResult = await verifications.sendInitialVerification(user)
      emailVerificationSent = sendResult.sent === true
    } catch (err) {
      logSecurityEvent(
        'email_verification_delivery_failed',
        {
          operation: 'registration',
          outcome: 'failure',
          errorCode: err.code || err.name || 'EMAIL_VERIFICATION_ERROR',
        },
        'warn',
      )
    }

    if (
      activeWelcomeMessages &&
      typeof activeWelcomeMessages.sendWelcomeMessageIfNeeded === 'function'
    ) {
      try {
        await activeWelcomeMessages.sendWelcomeMessageIfNeeded(user)
      } catch (err) {
        logSecurityEvent(
          'welcome_message_delivery_failed',
          {
            operation: 'registration',
            outcome: 'failure',
            errorCode: err.code || err.name || 'WELCOME_MESSAGE_ERROR',
          },
          'warn',
        )
      }
    }

    logSecurityEvent('auth_register', {
      role: user.role,
      outcome: 'success',
    })

    return {
      user: toPublicUser(user),
      csrfToken: getCsrfToken(req.session),
      emailVerificationSent,
    }
  }

  const login = async ({ email, password }, { req, res }) => {
    const normalizedEmail = normalizeEmail(email)

    const user = await userModel
      .scope('withPassword')
      .findOne({ where: { email: normalizedEmail } })

    let passwordMatches = false

    if (user && typeof user.passwordHash === 'string') {
      passwordMatches = await passwords.verifyPassword(
        password,
        user.passwordHash,
      )
    } else {
      // Perform the same Argon2 work for unknown accounts so response timing
      // does not reveal whether an email exists.
      await passwords.verifyPassword(password, DUMMY_PASSWORD_HASH)
    }

    if (!user || !passwordMatches) {
      logSecurityEvent('auth_login_failed', {
        reason: 'invalid_credentials',
        outcome: 'failure',
      })
      throw new InvalidCredentialsError()
    }

    if (user.status !== 'active') {
      logSecurityEvent('auth_login_failed', {
        reason: 'inactive_account',
        outcome: 'failure',
      })
      throw new AccountInactiveError()
    }

    await sessions.createAuthenticatedSession(req, user, {
      res,
      nodeEnv,
      now: now(),
    })

    logSecurityEvent('auth_login', {
      role: user.role,
      outcome: 'success',
    })

    const isVerifiedTourGuide = await resolveVerifiedTourGuide(user)

    return {
      user: { ...toPublicUser(user), isVerifiedTourGuide },
      csrfToken: getCsrfToken(req.session),
    }
  }

  const logout = async ({ req, res }) => {
    const hadAuthenticatedSession = Boolean(
      req.session && req.session.userId,
    )

    const result = await sessions.destroySession(req, { res, nodeEnv })

    if (hadAuthenticatedSession && !result.destroyed) {
      logSecurityEvent('auth_logout_failed', {
        operation: 'destroy',
        outcome: 'failure',
      })
      throw new SessionStoreUnavailableError()
    }

    logSecurityEvent('auth_logout', {
      outcome: result.destroyed ? 'success' : 'no_session',
    })

    return result
  }

  const authenticateWithSupabaseGoogle = async (
    { accessToken, acceptedTerms, acceptedPrivacy },
    { req, res },
  ) => {
    const googleProfile = await supabaseAuth.verifyAccessToken(accessToken)
    const { supabaseUserId, email, name, avatarUrl } = googleProfile

    let user = await userModel.findOne({
      where: { supabaseUserId },
    })

    if (!user) {
      user = await userModel.findOne({
        where: { email },
      })
    }

    if (user) {
      if (user.status !== 'active') {
        logSecurityEvent('auth_google_login_failed', {
          reason: 'inactive_account',
          outcome: 'failure',
        })
        throw new AccountInactiveError()
      }

      if (user.supabaseUserId && user.supabaseUserId !== supabaseUserId) {
        logSecurityEvent('auth_google_login_failed', {
          reason: 'oauth_account_mismatch',
          outcome: 'failure',
        })
        throw new AuthError({
          message:
            'This email address is already linked to a different Google account.',
          code: 'OAUTH_ACCOUNT_CONFLICT',
          status: 409,
        })
      }

      const updates = {}
      if (!user.supabaseUserId) {
        updates.supabaseUserId = supabaseUserId
      }
      if (!user.emailVerifiedAt) {
        updates.emailVerifiedAt = new Date(now())
      }
      if (!user.profileImage && avatarUrl) {
        updates.profileImage = avatarUrl
      }

      if (Object.keys(updates).length > 0 && typeof user.update === 'function') {
        await user.update(updates)
      }

      await sessions.createAuthenticatedSession(req, user, {
        res,
        nodeEnv,
        now: now(),
      })

      logSecurityEvent('auth_google_login', {
        role: user.role,
        outcome: 'success',
      })

      const isVerifiedTourGuide = await resolveVerifiedTourGuide(user)

      return {
        user: { ...toPublicUser(user), isVerifiedTourGuide },
        csrfToken: getCsrfToken(req.session),
        isNewUser: false,
      }
    }

    const hasConfirmedConsent =
      acceptedTerms === true && acceptedPrivacy !== false

    if (!hasConfirmedConsent) {
      return {
        needsConsent: true,
        profile: {
          email,
          name,
          avatarUrl,
        },
      }
    }

    const acceptedAt = new Date(now())
    let newUser

    try {
      newUser = await userModel.create({
        fullName: name,
        email,
        passwordHash: null,
        supabaseUserId,
        profileImage: avatarUrl || null,
        role: 'user',
        status: 'active',
        authVersion: 1,
        emailVerifiedAt: acceptedAt,
        onboardingCompleted: false,
        termsAcceptedAt: acceptedAt,
        termsVersion: CURRENT_LEGAL_VERSION,
      })
    } catch (err) {
      if (err.name === 'SequelizeUniqueConstraintError') {
        throw new EmailInUseError()
      }

      throw err
    }

    try {
      await sessions.createAuthenticatedSession(req, newUser, {
        res,
        nodeEnv,
        now: now(),
      })
    } catch (err) {
      try {
        await newUser.destroy()
      } catch {
        logSecurityEvent(
          'auth_google_registration_cleanup_failed',
          { operation: 'destroy_user', outcome: 'failure' },
          'error',
        )
      }

      throw err
    }

    if (
      activeWelcomeMessages &&
      typeof activeWelcomeMessages.sendWelcomeMessageIfNeeded === 'function'
    ) {
      try {
        await activeWelcomeMessages.sendWelcomeMessageIfNeeded(newUser)
      } catch (err) {
        logSecurityEvent(
          'welcome_message_delivery_failed',
          {
            operation: 'google_registration',
            outcome: 'failure',
            errorCode: err.code || err.name || 'WELCOME_MESSAGE_ERROR',
          },
          'warn',
        )
      }
    }

    logSecurityEvent('auth_google_register', {
      role: newUser.role,
      outcome: 'success',
    })

    return {
      user: { ...toPublicUser(newUser), isVerifiedTourGuide: false },
      csrfToken: getCsrfToken(req.session),
      isNewUser: true,
    }
  }

  return {
    register,
    login,
    logout,
    authenticateWithSupabaseGoogle,
  }
}

module.exports = {
  DUMMY_PASSWORD_HASH,
  createAuthService,
}
