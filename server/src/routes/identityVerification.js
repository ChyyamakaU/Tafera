'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const {
  createIdentityVerificationService,
  parseSubmitIdentityVerification,
} = require('../services/identityVerificationService')
const { createAuthenticate } = require('../middlewares/authenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')
const { createRequireVerifiedEmail } = require('../middlewares/requireVerifiedEmail')
const { tourGuideSelfieUpload } = require('../middlewares/tourGuideSelfieUpload')

const asyncHandler = (handler) => (req, res, next) => {
  Promise.resolve(handler(req, res, next)).catch(next)
}

const noStore = (res) => res.set('Cache-Control', 'no-store')

const createIdentityVerificationRouter = ({
  identityVerificationService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
  cloudinary,
  selfieUpload = tourGuideSelfieUpload,
} = {}) => {
  const service =
    identityVerificationService ||
    createIdentityVerificationService({ User, cloudinary })

  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const csrfProtection = createCsrfProtection()
  const requireVerifiedEmail = createRequireVerifiedEmail({ User })

  const router = express.Router()

  router.get(
    '/identity-verification',
    authenticate,
    requireVerifiedEmail,
    asyncHandler(async (req, res) => {
      const verification = await service.getMyIdentityVerification(req.auth.userId)
      noStore(res).status(200).json({ data: { verification } })
    }),
  )

  router.post(
    '/identity-verification',
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
    selfieUpload,
    asyncHandler(async (req, res) => {
      const input = parseSubmitIdentityVerification(req.body)
      const verification = await service.submitIdentityVerification(
        req.auth.userId,
        input,
        req.file,
      )
      noStore(res).status(201).json({ data: { verification } })
    }),
  )

  return router
}

const identityVerificationRouter = createIdentityVerificationRouter()

module.exports = identityVerificationRouter
module.exports.createIdentityVerificationRouter = createIdentityVerificationRouter
