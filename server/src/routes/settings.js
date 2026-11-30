'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createSettingsService } = require('../services/settingsService')
const { createSettingsController } = require('../controllers/settingsController')
const { createAuthenticate } = require('../middlewares/authenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')

const createSettingsRouter = ({
  settingsService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
  TourGuideProfile,
  Trip,
  TripParticipant,
  ScrapbookJournal,
  Destination,
  SafetyAlert,
  passwords,
} = {}) => {
  const service =
    settingsService ||
    createSettingsService({
      User,
      TourGuideProfile,
      Trip,
      TripParticipant,
      ScrapbookJournal,
      Destination,
      SafetyAlert,
      passwords,
      sessions,
      nodeEnv,
    })
  const controller = createSettingsController({ settingsService: service })

  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const csrfProtection = createCsrfProtection()

  const router = express.Router()

  router.get('/', authenticate, controller.get)
  router.patch('/', authenticate, csrfProtection, controller.update)
  router.post(
    '/change-password',
    authenticate,
    csrfProtection,
    controller.changePassword,
  )
  router.get('/export', authenticate, controller.exportData)
  router.delete('/account', authenticate, csrfProtection, controller.deleteAccount)
  router.post(
    '/delete-account',
    authenticate,
    csrfProtection,
    controller.deleteAccount,
  )

  return router
}

const settingsRouter = createSettingsRouter()

module.exports = settingsRouter
module.exports.createSettingsRouter = createSettingsRouter
