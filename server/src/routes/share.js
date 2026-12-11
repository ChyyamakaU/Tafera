'use strict'

const express = require('express')
const env = require('../config/env')
const { createShareController } = require('../controllers/shareController')
const {
  DEFAULT_OG_DESCRIPTION,
  DEFAULT_OG_TITLE,
} = require('../utils/ogHtml')

const createShareRouter = ({
  postService,
  profileService,
  tripService,
  destinationService,
  clientUrl = env.CLIENT_URL,
} = {}) => {
  const controller = createShareController({
    postService,
    profileService,
    tripService,
    destinationService,
    clientUrl,
  })

  const router = express.Router()

  router.get('/posts/:postId', controller.postPreview)
  router.get('/users/:userId', controller.userPreview)
  router.get('/trips/:tripId', controller.tripPreview)
  router.get('/destinations/:idOrSlug', controller.destinationPreview)

  return router
}

const shareRouter = createShareRouter()

module.exports = shareRouter
module.exports.createShareRouter = createShareRouter
module.exports.DEFAULT_OG_TITLE = DEFAULT_OG_TITLE
module.exports.DEFAULT_OG_DESCRIPTION = DEFAULT_OG_DESCRIPTION
