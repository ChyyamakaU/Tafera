'use strict'

const crypto = require('node:crypto')
const env = require('../config/env')
const { createPostService } = require('../services/postService')
const { createProfileService } = require('../services/profileService')
const { createTripService } = require('../services/tripService')
const { createDestinationService } = require('../services/destinationService')
const { parsePostId, parseUserId } = require('../validators/social')
const { parseTripId } = require('../validators/trip')
const { parseDestinationIdentifier } = require('../validators/destination')
const {
  DEFAULT_OG_DESCRIPTION,
  DEFAULT_OG_TITLE,
  buildOgPageHtml,
  formatDestinationOgCopy,
  formatTripOgCopy,
  isSafeHttpUrl,
  normalizeBaseUrl,
  sanitizeOgImageUrl,
  truncateOgText,
} = require('../utils/ogHtml')

const sendShareHtml = (
  res,
  statusCode,
  html,
  { nonce, cacheable = false } = {},
) => {
  res
    .status(statusCode)
    .set('Content-Type', 'text/html; charset=utf-8')
    .set('Cache-Control', cacheable ? 'public, max-age=300' : 'no-store')
    .set(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; img-src https: http:; base-uri 'none'; frame-ancestors 'none'`,
    )
    .send(html)
}

const isPublicShareableTrip = (trip) =>
  Boolean(
    trip &&
      trip.tripType === 'group' &&
      (trip.status === 'published' || trip.status === 'completed'),
  )

const createShareController = ({
  postService,
  profileService,
  tripService,
  destinationService,
  TripParticipant,
  clientUrl = env.CLIENT_URL,
} = {}) => {
  const getPosts = () => postService || createPostService()
  const getProfiles = () => profileService || createProfileService()
  const getTrips = () => tripService || createTripService()
  const getDestinations = () => destinationService || createDestinationService()
  const getParticipantModel = () => {
    if (TripParticipant !== undefined) return TripParticipant
    if (tripService) return null
    try {
      return require('../models').TripParticipant || null
    } catch {
      return null
    }
  }

  const baseUrl = normalizeBaseUrl(clientUrl)
  const defaultImage = `${baseUrl}/og-preview.jpg`

  const sendNotFoundFallback = (res, kind) => {
    const nonce = crypto.randomBytes(16).toString('base64')
    const html = buildOgPageHtml({
      title: 'Content unavailable — Tafera',
      description: DEFAULT_OG_DESCRIPTION,
      image: defaultImage,
      url: baseUrl,
      type: 'website',
      twitterCard: 'summary',
      redirectUrl: null,
      nonce,
      heading:
        kind === 'user' ? 'Traveller profile not found' : 'Travel story not found',
      bodyText:
        'This link may have been removed or is no longer available on Tafera.',
    })
    return sendShareHtml(res, 404, html, { nonce, cacheable: false })
  }

  const sendListingRedirectFallback = (res, kind) => {
    const nonce = crypto.randomBytes(16).toString('base64')
    const redirectUrl =
      kind === 'trip'
        ? `${baseUrl}/group-travel`
        : `${baseUrl}/destinations`
    const ctaLabel =
      kind === 'trip'
        ? 'Browse Group Trips on Tafera'
        : 'Explore Destinations on Tafera'

    const html = buildOgPageHtml({
      title: DEFAULT_OG_TITLE,
      description: DEFAULT_OG_DESCRIPTION,
      image: defaultImage,
      url: redirectUrl,
      type: 'website',
      twitterCard: 'summary_large_image',
      redirectUrl,
      nonce,
      heading: 'Explore Tafera',
      bodyText: DEFAULT_OG_DESCRIPTION,
      ctaLabel,
    })
    return sendShareHtml(res, 200, html, { nonce, cacheable: false })
  }

  const postPreview = async (req, res) => {
    let postId
    try {
      ;({ postId } = parsePostId(req.params))
    } catch {
      return sendNotFoundFallback(res, 'post')
    }

    try {
      const post = await getPosts().getPost(postId, null)
      const authorName = post.author?.fullName || 'A Tafera traveller'
      const locationLabel = post.location || post.destination?.name || ''
      const title = locationLabel
        ? `${authorName} in ${locationLabel} — Tafera`
        : `${authorName} on Tafera`
      const description =
        truncateOgText(post.content, 180) ||
        `Read ${authorName}'s travel story on Tafera.`
      const primaryPhoto =
        post.images?.[0]?.imageUrl ||
        post.destination?.images?.[0]?.imageUrl ||
        null
      const image = sanitizeOgImageUrl(
        primaryPhoto || post.author?.profileImage,
        defaultImage,
      )
      const targetUrl = `${baseUrl}/posts/${encodeURIComponent(post.id)}`
      const nonce = crypto.randomBytes(16).toString('base64')

      const html = buildOgPageHtml({
        title,
        description,
        image,
        url: targetUrl,
        type: 'article',
        twitterCard: isSafeHttpUrl(primaryPhoto, { requireHttps: true })
          ? 'summary_large_image'
          : 'summary',
        redirectUrl: targetUrl,
        nonce,
        heading: title,
        bodyText: description,
        ctaLabel: 'Open story on Tafera',
      })

      return sendShareHtml(res, 200, html, { nonce, cacheable: true })
    } catch {
      return sendNotFoundFallback(res, 'post')
    }
  }

  const userPreview = async (req, res) => {
    let userId
    try {
      ;({ userId } = parseUserId(req.params))
    } catch {
      return sendNotFoundFallback(res, 'user')
    }

    try {
      const profile = await getProfiles().getPublicProfile(userId, null)
      const fullName = profile.fullName || 'Tafera traveller'
      const handle = profile.username ? ` (@${profile.username})` : ''
      const title = `${fullName}${handle} on Tafera`
      const locationText = [profile.city, profile.state]
        .filter(Boolean)
        .join(', ')
      const description =
        truncateOgText(profile.bio, 180) ||
        (locationText
          ? `Explore travel stories from ${fullName} (${locationText}) on Tafera.`
          : `Explore travel stories and journeys from ${fullName} on Tafera.`)
      const image = sanitizeOgImageUrl(profile.profileImage, defaultImage)
      const targetUrl = `${baseUrl}/users/${encodeURIComponent(profile.id)}`
      const nonce = crypto.randomBytes(16).toString('base64')

      const html = buildOgPageHtml({
        title,
        description,
        image,
        url: targetUrl,
        type: 'profile',
        twitterCard: 'summary',
        redirectUrl: targetUrl,
        nonce,
        heading: title,
        bodyText: description,
        ctaLabel: 'View profile on Tafera',
      })

      return sendShareHtml(res, 200, html, { nonce, cacheable: true })
    } catch {
      return sendNotFoundFallback(res, 'user')
    }
  }

  const tripPreview = async (req, res) => {
    let tripId
    try {
      ;({ tripId } = parseTripId(req.params))
    } catch {
      return sendListingRedirectFallback(res, 'trip')
    }

    try {
      const trip = await getTrips().getTrip(tripId, null)
      if (!isPublicShareableTrip(trip)) {
        return sendListingRedirectFallback(res, 'trip')
      }

      let spotsRemaining = trip.spotsRemaining
      if (
        spotsRemaining === undefined &&
        trip.maxParticipants !== null &&
        trip.maxParticipants !== undefined
      ) {
        if (Number.isFinite(Number(trip.approvedCount))) {
          spotsRemaining = Math.max(
            0,
            Number(trip.maxParticipants) - Number(trip.approvedCount),
          )
        } else {
          const participantModel = getParticipantModel()
          if (participantModel && typeof participantModel.count === 'function') {
            try {
              const approvedCount =
                Number(
                  await participantModel.count({
                    where: { tripId: trip.id, status: 'approved' },
                  }),
                ) || 0
              spotsRemaining = Math.max(
                0,
                Number(trip.maxParticipants) - approvedCount,
              )
            } catch {
              spotsRemaining = undefined
            }
          }
        }
      }

      // Explicit public allowlist so private coordination fields (whatsappGroupLink,
      // meetingPoint) can never reach OG rendering even if a caller passes them.
      const safePublicTrip = {
        id: trip.id,
        title: trip.title,
        description: trip.description,
        tripType: trip.tripType,
        status: trip.status,
        startDate: trip.startDate,
        endDate: trip.endDate,
        maxParticipants: trip.maxParticipants,
        spotsRemaining,
        estimatedBudget: trip.estimatedBudget,
        budgetCurrency: trip.budgetCurrency,
        coverImage: trip.coverImage,
        stops: trip.stops,
        destinations: trip.destinations,
      }

      const { title, description, image } = formatTripOgCopy(
        safePublicTrip,
        defaultImage,
      )
      const targetUrl = `${baseUrl}/trips/${encodeURIComponent(safePublicTrip.id)}`
      const nonce = crypto.randomBytes(16).toString('base64')

      const html = buildOgPageHtml({
        title,
        description,
        image,
        url: targetUrl,
        type: 'website',
        twitterCard: 'summary_large_image',
        redirectUrl: targetUrl,
        nonce,
        heading: title,
        bodyText: description,
        ctaLabel: 'View group trip on Tafera',
      })

      return sendShareHtml(res, 200, html, { nonce, cacheable: true })
    } catch {
      return sendListingRedirectFallback(res, 'trip')
    }
  }

  const destinationPreview = async (req, res) => {
    let idOrSlug
    try {
      ;({ idOrSlug } = parseDestinationIdentifier(req.params))
    } catch {
      return sendListingRedirectFallback(res, 'destination')
    }

    try {
      const destination = await getDestinations().getDestination(idOrSlug, null)
      if (!destination || (destination.status && destination.status !== 'published')) {
        return sendListingRedirectFallback(res, 'destination')
      }

      const { title, description, image } = formatDestinationOgCopy(
        destination,
        defaultImage,
      )
      const slugOrId = destination.slug || destination.id || idOrSlug
      const targetUrl = `${baseUrl}/destinations/${encodeURIComponent(slugOrId)}`
      const nonce = crypto.randomBytes(16).toString('base64')

      const html = buildOgPageHtml({
        title,
        description,
        image,
        url: targetUrl,
        type: 'website',
        twitterCard: 'summary_large_image',
        redirectUrl: targetUrl,
        nonce,
        heading: title,
        bodyText: description,
        ctaLabel: 'Explore destination on Tafera',
      })

      return sendShareHtml(res, 200, html, { nonce, cacheable: true })
    } catch {
      return sendListingRedirectFallback(res, 'destination')
    }
  }

  return {
    postPreview,
    userPreview,
    tripPreview,
    destinationPreview,
  }
}

module.exports = {
  createShareController,
  isPublicShareableTrip,
}
