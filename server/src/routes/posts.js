'use strict'

const express = require('express')
const env = require('../config/env')
const sessionService = require('../services/sessionService')
const { createPostService } = require('../services/postService')
const {
  createCommentService,
} = require('../services/commentService')
const { createPostController } = require('../controllers/postController')
const {
  createCommentController,
} = require('../controllers/commentController')
const {
  createAuthenticate,
} = require('../middlewares/authenticate')
const {
  createOptionalAuthenticate,
} = require('../middlewares/optionalAuthenticate')
const {
  createCsrfProtection,
} = require('../middlewares/csrfProtection')
const {
  createRequireVerifiedEmail,
} = require('../middlewares/requireVerifiedEmail')
const { destinationImageUpload } = require('../middlewares/destinationImageUpload')

const createPostsRouter = ({
  postService,
  commentService,
  sessions = sessionService,
  nodeEnv = env.NODE_ENV,
  User,
} = {}) => {
  const service = postService || createPostService()
  const controller = createPostController({ postService: service })
  const comments = commentService || createCommentService()
  const commentController = createCommentController({
    commentService: comments,
  })
  const authenticate = createAuthenticate({ User, sessions, nodeEnv })
  const optionalAuthenticate = createOptionalAuthenticate({
    User,
    sessions,
    nodeEnv,
  })
  const csrfProtection = createCsrfProtection()
  const requireVerifiedEmail = createRequireVerifiedEmail({ User })

  const protectWrite = [
    authenticate,
    csrfProtection,
    requireVerifiedEmail,
  ]

  const router = express.Router()

  router.post('/', ...protectWrite, controller.create)
  router.post('/:postId/images', ...protectWrite, destinationImageUpload, controller.uploadImage)
  router.patch('/:postId/images/:imageId', ...protectWrite, controller.updateImage)
  router.delete('/:postId/images/:imageId', ...protectWrite, controller.removeImage)
  // Public post discovery remains public; optionalAuthenticate resolves
  // viewer-specific like/save state when a managed session is present.
  router.get('/', optionalAuthenticate, controller.list)
  // Static collection routes (/feed, /following, /saved) are registered before
  // /:postId so they are never treated as a post ID.
  // Bookmarks (/saved, /:postId/save) are private to the viewer and intentionally
  // never gated behind identity verification (NIN/Selfie).
  router.get('/feed', authenticate, requireVerifiedEmail, controller.feed)
  router.get('/following', authenticate, requireVerifiedEmail, controller.following)
  router.get('/saved', authenticate, requireVerifiedEmail, controller.saved)
  router.post('/:postId/like', ...protectWrite, controller.like)
  router.delete('/:postId/like', ...protectWrite, controller.unlike)
  router.post('/:postId/save', ...protectWrite, controller.save)
  router.delete('/:postId/save', ...protectWrite, controller.unsave)
  // Comment routes are nested under their post. They are registered before
  // the parameterized post routes so the intent of the path hierarchy is
  // explicit.
  router.get('/:postId/comments', optionalAuthenticate, commentController.list)
  router.post(
    '/:postId/comments',
    ...protectWrite,
    commentController.create,
  )
  router.patch(
    '/:postId/comments/:commentId',
    ...protectWrite,
    commentController.update,
  )
  router.delete(
    '/:postId/comments/:commentId',
    ...protectWrite,
    commentController.remove,
  )
  router.get('/:postId', optionalAuthenticate, controller.detail)
  router.patch('/:postId', ...protectWrite, controller.update)
  router.delete('/:postId', ...protectWrite, controller.remove)

  return router
}

const postsRouter = createPostsRouter()

module.exports = postsRouter
module.exports.createPostsRouter = createPostsRouter
