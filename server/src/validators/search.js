'use strict'

const { z } = require('zod')
const { parseWith } = require('./auth')

const SEARCH_QUERY_MAX_LENGTH = 100
const SEARCH_TYPES = Object.freeze(['all', 'travellers', 'posts', 'guides'])
const DEFAULT_SEARCH_LIMIT = 10
const MAX_SEARCH_LIMIT = 25
const DEFAULT_POPULAR_DESTINATIONS_LIMIT = 10
const MAX_POPULAR_DESTINATIONS_LIMIT = 20

const integerFromQuery = (value) => {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    return Number(value.trim())
  }
  return value
}

const searchQuerySchema = z.object({
  q: z
    .preprocess(
      (value) => {
        if (value === undefined || value === null) return ''
        return typeof value === 'string' ? value.trim() : value
      },
      z
        .string({ message: 'Search query must be a string.' })
        .max(
          SEARCH_QUERY_MAX_LENGTH,
          `Search query must be at most ${SEARCH_QUERY_MAX_LENGTH} characters long.`,
        ),
    )
    .default(''),
  type: z
    .preprocess(
      (value) => {
        if (value === undefined || value === null) return undefined
        if (typeof value === 'string') {
          const trimmed = value.trim().toLowerCase()
          return trimmed === '' ? undefined : trimmed
        }
        return value
      },
      z.enum(SEARCH_TYPES).default('all'),
    ),
  limit: z.preprocess(
    integerFromQuery,
    z
      .number({ message: 'Limit must be an integer.' })
      .int('Limit must be an integer.')
      .min(1, 'Limit must be at least 1.')
      .max(MAX_SEARCH_LIMIT, `Limit must be at most ${MAX_SEARCH_LIMIT}.`)
      .default(DEFAULT_SEARCH_LIMIT),
  ),
})

const popularDestinationsQuerySchema = z.object({
  limit: z.preprocess(
    integerFromQuery,
    z
      .number({ message: 'Limit must be an integer.' })
      .int('Limit must be an integer.')
      .min(1, 'Limit must be at least 1.')
      .max(
        MAX_POPULAR_DESTINATIONS_LIMIT,
        `Limit must be at most ${MAX_POPULAR_DESTINATIONS_LIMIT}.`,
      )
      .default(DEFAULT_POPULAR_DESTINATIONS_LIMIT),
  ),
})

const parseSearchQuery = (input) => parseWith(searchQuerySchema, input || {})
const parsePopularDestinationsQuery = (input) =>
  parseWith(popularDestinationsQuerySchema, input || {})

module.exports = {
  DEFAULT_POPULAR_DESTINATIONS_LIMIT,
  DEFAULT_SEARCH_LIMIT,
  MAX_POPULAR_DESTINATIONS_LIMIT,
  MAX_SEARCH_LIMIT,
  SEARCH_QUERY_MAX_LENGTH,
  SEARCH_TYPES,
  parsePopularDestinationsQuery,
  parseSearchQuery,
  popularDestinationsQuerySchema,
  searchQuerySchema,
}
