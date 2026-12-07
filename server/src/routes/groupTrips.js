'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createTripService } = require('../services/tripService')
const { createTripController } = require('../controllers/tripController')
const {
  createTripParticipationController,
} = require('../controllers/tripParticipationController')
const { createAuthenticate } = require('../middlewares/authenticate')
const {
  createOptionalAuthenticate,
} = require('../middlewares/optionalAuthenticate')
const { createCsrfProtection } = require('../middlewares/csrfProtection')
const {
  createRequireVerifiedEmail,
  createOptionalVerifiedSession,
} = require('../middlewares/requireVerifiedEmail')
const {
  createRequireIdentityVerified,
} = require('../middlewares/requireIdentityVerified')

const createGroupTripsRouter = ({
  tripService,
  tripParticipationService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
} = {}) => {
  const service = tripService || createTripService()
  const controller = createTripController({ tripService: service })
  const participationController = createTripParticipationController(
    tripParticipationService ? { tripParticipationService } : {},
  )
  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const optionalAuthenticate = createOptionalAuthenticate({
    User,
    sessions,
    nodeEnv,
  })
  const csrfProtection = createCsrfProtection()
  const requireVerifiedEmail = createRequireVerifiedEmail({ User })
  const optionalVerifiedSession = createOptionalVerifiedSession({ User })
  const requireIdentityVerified = createRequireIdentityVerified({ User })

  const protectWrite = [
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
  ]

  const router = express.Router()

  // Public community group trips discovery: anyone can browse open/published
  // group trips; authenticated verified members also receive their own
  // membership/request status.
  router.get(
    '/',
    optionalAuthenticate,
    optionalVerifiedSession,
    controller.listPublicGroupTrips,
  )

  // Organizer-scoped dashboard: returns all group trips organized by the
  // authenticated, email-verified user along with pending join requests and
  // participant lists. Registered before /:tripId so "mine" is never treated
  // as a trip ID.
  router.get(
    '/mine',
    authenticate,
    requireVerifiedEmail,
    controller.listMyGroupTrips,
  )

  // Only NIN + Selfie verified members can organize a new group trip.
  router.post(
    '/',
    ...protectWrite,
    requireIdentityVerified,
    controller.createGroupTrip,
  )

  // Group trip detail (published trips readable by anyone; drafts owner-only).
  router.get(
    '/:tripId',
    optionalAuthenticate,
    optionalVerifiedSession,
    controller.detail,
  )

  // Organizer-only edit / cancel / delete.
  router.patch('/:tripId', ...protectWrite, controller.update)
  router.delete('/:tripId', ...protectWrite, controller.remove)

  // Community member join / leave & own participation status.
  router.post('/:tripId/join', ...protectWrite, participationController.requestJoin)
  router.delete('/:tripId/join', ...protectWrite, participationController.leaveTrip)
  router.get(
    '/:tripId/participation',
    authenticate,
    requireVerifiedEmail,
    participationController.getOwnParticipation,
  )

  // Organizer-only participant list & join-request moderation (approve/decline).
  router.get(
    '/:tripId/participants',
    authenticate,
    requireVerifiedEmail,
    participationController.listParticipants,
  )
  router.patch(
    '/:tripId/participants/:participantId/confirm',
    ...protectWrite,
    participationController.confirmParticipant,
  )
  router.patch(
    '/:tripId/participants/:participantId',
    ...protectWrite,
    participationController.moderateParticipant,
  )

  return router
}

const groupTripsRouter = createGroupTripsRouter()

module.exports = groupTripsRouter
module.exports.createGroupTripsRouter = createGroupTripsRouter
