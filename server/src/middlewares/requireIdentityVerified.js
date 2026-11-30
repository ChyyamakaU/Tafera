'use strict'

const { logSecurityEvent } = require('../utils/securityLog')
const { resolveIsIdentityVerified } = require('../utils/safeUser')

class IdentityVerificationRequiredError extends Error {
  constructor(
    message = 'Complete NIN and selfie verification to organize group trips.',
  ) {
    super(message)
    this.name = 'IdentityVerificationRequiredError'
    this.status = 403
    this.code = 'IDENTITY_VERIFICATION_REQUIRED'
    this.expose = true
  }
}

const createRequireIdentityVerified = ({ User } = {}) => {
  const getUserModel = () => User || require('../models').User

  return async (req, _res, next) => {
    try {
      let user = req.user
      if (!user && req.auth?.userId) {
        const userModel = getUserModel()
        user = await userModel.findByPk(req.auth.userId)
      }

      if (!resolveIsIdentityVerified(user)) {
        logSecurityEvent('identity_verified_action_rejected', {
          reason: 'identity_unverified',
          outcome: 'failure',
        })
        next(new IdentityVerificationRequiredError())
        return
      }

      next()
    } catch (err) {
      next(err)
    }
  }
}

// Guards POST /api/trips and PATCH /api/trips/:tripId only when attempting to
// create or convert to a joinable group trip; personal trips stay open to all
// email-verified users.
const createRequireIdentityVerifiedForGroupTrips = ({ User } = {}) => {
  const requireIdentityVerified = createRequireIdentityVerified({ User })

  return (req, res, next) => {
    const requestedType = req.body?.tripType
    if (requestedType === 'group') {
      return requireIdentityVerified(req, res, next)
    }
    return next()
  }
}

module.exports = {
  IdentityVerificationRequiredError,
  createRequireIdentityVerified,
  createRequireIdentityVerifiedForGroupTrips,
}
