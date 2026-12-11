'use strict'

const {
  InvalidOAuthTokenError,
  OAuthEmailUnverifiedError,
  SupabaseAuthUnavailableError,
} = require('../utils/authErrors')

const SUPABASE_UNAVAILABLE_MESSAGE =
  'Google sign-in is temporarily unavailable. Please try again in a moment or sign in with email and password.'

const getHeaderValue = (headers, name) => {
  if (!headers) return ''
  if (typeof headers.get === 'function') {
    const value = headers.get(name)
    return typeof value === 'string' ? value.trim().toLowerCase() : ''
  }
  if (typeof headers === 'object') {
    const target = name.toLowerCase()
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === target && typeof value === 'string') {
        return value.trim().toLowerCase()
      }
    }
  }
  return ''
}

const isNonJsonContentType = (contentType) =>
  Boolean(contentType) && !contentType.includes('json')

const sanitizeHttpUrl = (value) => {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 500) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed
    }
    return null
  } catch {
    return null
  }
}

const normalizeSupabaseUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string') return ''
  const trimmed = rawUrl.trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return ''
    }
    return parsed.origin
  } catch {
    return ''
  }
}

const resolveDisplayName = (supabaseUser, email) => {
  const meta =
    supabaseUser && typeof supabaseUser.user_metadata === 'object' && supabaseUser.user_metadata
      ? supabaseUser.user_metadata
      : {}
  const candidates = [
    meta.full_name,
    meta.name,
    typeof email === 'string' ? email.split('@')[0] : '',
  ]
  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const cleaned = candidate.trim().replace(/\s+/g, ' ').slice(0, 100)
      if (cleaned.length >= 2) {
        return cleaned
      }
    }
  }
  return 'Tafera Traveller'
}

const createSupabaseAuthService = ({
  supabaseUrl,
  supabaseAnonKey,
  fetchImpl,
} = {}) => {
  const verifyAccessToken = async (accessToken) => {
    const rawUrl =
      supabaseUrl !== undefined ? supabaseUrl : process.env.SUPABASE_URL
    const rawAnonKey =
      supabaseAnonKey !== undefined
        ? supabaseAnonKey
        : process.env.SUPABASE_ANON_KEY

    const url = normalizeSupabaseUrl(rawUrl)
    const anonKey = typeof rawAnonKey === 'string' ? rawAnonKey.trim() : ''

    if (!url || !anonKey) {
      throw new SupabaseAuthUnavailableError(
        'Google sign-in is not configured on the server. Missing SUPABASE_URL or SUPABASE_ANON_KEY.',
      )
    }

    const activeFetch = fetchImpl || globalThis.fetch
    if (typeof activeFetch !== 'function') {
      throw new SupabaseAuthUnavailableError(
        'Google sign-in verification is unavailable in this runtime.',
      )
    }

    let response
    try {
      response = await activeFetch(`${url}/auth/v1/user`, {
        method: 'GET',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${accessToken}`,
        },
      })
    } catch {
      throw new SupabaseAuthUnavailableError(SUPABASE_UNAVAILABLE_MESSAGE)
    }

    const contentType = getHeaderValue(response?.headers, 'content-type')
    const status = Number(response?.status)

    if (Number.isFinite(status) && status >= 500) {
      throw new SupabaseAuthUnavailableError(SUPABASE_UNAVAILABLE_MESSAGE)
    }

    if (isNonJsonContentType(contentType)) {
      throw new SupabaseAuthUnavailableError(SUPABASE_UNAVAILABLE_MESSAGE)
    }

    if (status === 401 || status === 403) {
      throw new InvalidOAuthTokenError()
    }

    if (!response?.ok) {
      throw new SupabaseAuthUnavailableError(SUPABASE_UNAVAILABLE_MESSAGE)
    }

    let supabaseUser
    try {
      if (typeof response.json === 'function') {
        supabaseUser = await response.json()
      } else if (typeof response.text === 'function') {
        supabaseUser = JSON.parse(await response.text())
      } else {
        throw new Error('Unsupported response body reader')
      }
    } catch {
      throw new SupabaseAuthUnavailableError(SUPABASE_UNAVAILABLE_MESSAGE)
    }

    if (
      !supabaseUser ||
      typeof supabaseUser !== 'object' ||
      Array.isArray(supabaseUser)
    ) {
      throw new SupabaseAuthUnavailableError(SUPABASE_UNAVAILABLE_MESSAGE)
    }

    const supabaseUserId =
      typeof supabaseUser?.id === 'string' ? supabaseUser.id.trim() : ''
    const email =
      typeof supabaseUser?.email === 'string'
        ? supabaseUser.email.trim().toLowerCase()
        : ''

    if (!supabaseUserId || !email) {
      throw new InvalidOAuthTokenError()
    }

    const emailConfirmed = Boolean(
      supabaseUser.email_confirmed_at || supabaseUser.confirmed_at,
    )
    const metadataExplicitlyUnverified =
      supabaseUser.user_metadata?.email_verified === false

    if (!emailConfirmed || metadataExplicitlyUnverified) {
      throw new OAuthEmailUnverifiedError()
    }

    const meta =
      supabaseUser.user_metadata && typeof supabaseUser.user_metadata === 'object'
        ? supabaseUser.user_metadata
        : {}

    const name = resolveDisplayName(supabaseUser, email)
    const avatarUrl = sanitizeHttpUrl(meta.avatar_url || meta.picture || null)

    return {
      supabaseUserId,
      email,
      name,
      avatarUrl,
    }
  }

  return {
    verifyAccessToken,
  }
}

const supabaseAuthService = createSupabaseAuthService()

module.exports = {
  normalizeSupabaseUrl,
  createSupabaseAuthService,
  supabaseAuthService,
}
