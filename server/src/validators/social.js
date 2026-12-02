'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')

const POST_CONTENT_MAX_LENGTH = 5000
const POST_LOCATION_MAX_LENGTH = 100
const COMMENT_CONTENT_MAX_LENGTH = 1000
const POST_IMAGE_ALT_MAX_LENGTH = 255
const MAX_POST_IMAGES = 10
const DEFAULT_PAGE = 1
const DEFAULT_LIMIT = 20
const MAX_LIMIT = 50
const MAX_PAGE = 1_000_000

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const emptyToNull = (value) =>
  typeof value === 'string' && value.trim() === '' ? null : value

const contentSchema = (label, maxLength) =>
  z
    .string({ message: `${label} must be a string.` })
    .trim()
    .min(1, `${label} is required.`)
    .max(
      maxLength,
      `${label} must be at most ${maxLength} characters long.`,
    )

const postContentSchema = contentSchema(
  'Post content',
  POST_CONTENT_MAX_LENGTH,
)
const commentContentSchema = contentSchema(
  'Comment content',
  COMMENT_CONTENT_MAX_LENGTH,
)

const uuidSchema = (label) =>
  z
    .string({ message: `${label} must be a string.` })
    .trim()
    .regex(UUID_PATTERN, `Enter a valid ${label.toLowerCase()}.`)
    .transform((value) => value.toLowerCase())

const optionalDestinationIdSchema = z
  .preprocess(
    emptyToNull,
    uuidSchema('Destination ID').nullable(),
  )
  .optional()

const optionalLocationSchema = z
  .preprocess(
    (value) => {
      if (value === undefined) return undefined
      if (value === null) return null
      if (typeof value === 'string') {
        const trimmed = value.trim()
        return trimmed === '' ? null : trimmed
      }
      return value
    },
    z
      .string({ message: 'Location must be a string.' })
      .max(
        POST_LOCATION_MAX_LENGTH,
        `Location must be at most ${POST_LOCATION_MAX_LENGTH} characters long.`,
      )
      .nullable(),
  )
  .optional()

// Zod objects strip unknown keys. Ownership IDs, timestamps and every other
// field outside these explicit shapes can never reach the service.
const createPostSchema = z.object({
  content: postContentSchema,
  destinationId: optionalDestinationIdSchema,
  location: optionalLocationSchema,
})

const updatePostSchema = z
  .object({
    content: postContentSchema.optional(),
    destinationId: optionalDestinationIdSchema,
    location: optionalLocationSchema,
  })
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Provide at least one post field to update.',
    path: ['request'],
  })

const createCommentSchema = z.object({
  content: commentContentSchema,
})

const updateCommentSchema = z.object({
  content: commentContentSchema,
})

const integerFromQuery = (value) => {
  if (value === undefined) return undefined
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    return Number(value.trim())
  }

  return value
}

const pageSchema = z.preprocess(
  integerFromQuery,
  z
    .number({ message: 'Page must be an integer.' })
    .int('Page must be an integer.')
    .min(1, 'Page must be at least 1.')
    .max(MAX_PAGE, `Page must be at most ${MAX_PAGE}.`)
    .default(DEFAULT_PAGE),
)

const limitSchema = z.preprocess(
  integerFromQuery,
  z
    .number({ message: 'Limit must be an integer.' })
    .int('Limit must be an integer.')
    .min(1, 'Limit must be at least 1.')
    .max(MAX_LIMIT, `Limit must be at most ${MAX_LIMIT}.`)
    .default(DEFAULT_LIMIT),
)

const paginationQuerySchema = z.object({
  page: pageSchema,
  limit: limitSchema,
})

const feedTabSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === null) return undefined
    if (typeof value === 'string') {
      const trimmed = value.trim().toLowerCase()
      return trimmed === '' ? undefined : trimmed
    }
    return value
  },
  z.enum(['following', 'discover']).default('following'),
)

const optionalLocationFilterSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === null) return undefined
    if (typeof value === 'string') {
      const trimmed = value.trim()
      return trimmed === '' ? undefined : trimmed
    }
    return value
  },
  z
    .string({ message: 'Location filter must be a string.' })
    .max(
      POST_LOCATION_MAX_LENGTH,
      `Location filter must be at most ${POST_LOCATION_MAX_LENGTH} characters long.`,
    )
    .optional(),
)

const feedQuerySchema = paginationQuerySchema.extend({
  tab: feedTabSchema,
  location: optionalLocationFilterSchema,
})

const userIdParamsSchema = z.object({
  userId: uuidSchema('User ID'),
})

const postIdParamsSchema = z.object({
  postId: uuidSchema('Post ID'),
})

const commentIdParamsSchema = z.object({
  commentId: uuidSchema('Comment ID'),
})

const postCommentParamsSchema = z.object({
  postId: uuidSchema('Post ID'),
  commentId: uuidSchema('Comment ID'),
})

const postImageParamsSchema = z.object({
  postId: uuidSchema('Post ID'),
  imageId: uuidSchema('Image ID'),
})

const updatePostImageSchema = z
  .object({
    altText: z
      .preprocess(
        emptyToNull,
        z
          .string({ message: 'Alt text must be a string.' })
          .trim()
          .max(
            POST_IMAGE_ALT_MAX_LENGTH,
            `Alt text must be at most ${POST_IMAGE_ALT_MAX_LENGTH} characters long.`,
          )
          .nullable(),
      )
      .optional(),
    displayOrder: z
      .number({ message: 'Display order must be an integer.' })
      .int('Display order must be an integer.')
      .min(0, 'Display order must be at least 0.')
      .max(MAX_POST_IMAGES - 1, `Display order must be at most ${MAX_POST_IMAGES - 1}.`)
      .optional(),
  })
  .refine((input) => Object.keys(input).length > 0, {
    message: 'Provide at least one image field to update.',
    path: ['request'],
  })

const parseCreatePost = (input) => parseWith(createPostSchema, input)
const parseUpdatePost = (input) => parseWith(updatePostSchema, input)
const parseCreateComment = (input) =>
  parseWith(createCommentSchema, input)
const parseUpdateComment = (input) =>
  parseWith(updateCommentSchema, input)
const parsePaginationQuery = (input) =>
  parseWith(paginationQuerySchema, input)
const parseFeedQuery = (input) => parseWith(feedQuerySchema, input)
const parseUserId = (input) => parseWith(userIdParamsSchema, input)
const parsePostId = (input) => parseWith(postIdParamsSchema, input)
const parseCommentId = (input) => parseWith(commentIdParamsSchema, input)
const parsePostCommentParams = (input) =>
  parseWith(postCommentParamsSchema, input)
const parsePostImageParams = (input) =>
  parseWith(postImageParamsSchema, input)
const parseUpdatePostImage = (input) =>
  parseWith(updatePostImageSchema, input)

module.exports = {
  COMMENT_CONTENT_MAX_LENGTH,
  DEFAULT_LIMIT,
  DEFAULT_PAGE,
  MAX_LIMIT,
  MAX_PAGE,
  MAX_POST_IMAGES,
  POST_CONTENT_MAX_LENGTH,
  POST_IMAGE_ALT_MAX_LENGTH,
  POST_LOCATION_MAX_LENGTH,
  UUID_PATTERN,
  commentContentSchema,
  commentIdParamsSchema,
  createCommentSchema,
  createPostSchema,
  feedQuerySchema,
  feedTabSchema,
  limitSchema,
  pageSchema,
  paginationQuerySchema,
  parseCommentId,
  parseCreateComment,
  parseCreatePost,
  parseFeedQuery,
  parsePaginationQuery,
  parsePostCommentParams,
  parsePostId,
  parsePostImageParams,
  parseUpdateComment,
  parseUpdatePost,
  parseUpdatePostImage,
  parseUserId,
  postCommentParamsSchema,
  postContentSchema,
  postIdParamsSchema,
  postImageParamsSchema,
  updateCommentSchema,
  updatePostImageSchema,
  updatePostSchema,
  userIdParamsSchema,
}
