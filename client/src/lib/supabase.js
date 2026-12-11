import { createClient } from '@supabase/supabase-js'

let cachedClient = null
let cachedKey = ''

const SUPABASE_UNAVAILABLE_MESSAGE =
  'Google sign-in is temporarily unavailable. Please try again in a moment or sign in with email and password.'

const UPSTREAM_HTML_OR_OUTAGE_PATTERN =
  /<!doctype\s+html|<html[\s>]|<head[\s>]|<body[\s>]|unexpected token\s*['"]?<|invalid ssl certificate|error code 5\d\d/i

export function formatSupabaseClientError(error, fallbackMessage) {
  const status = Number(error?.status)
  if (Number.isFinite(status) && status >= 500) {
    return SUPABASE_UNAVAILABLE_MESSAGE
  }

  const message = typeof error?.message === 'string' ? error.message.trim() : ''
  if (!message) {
    return fallbackMessage
  }

  if (UPSTREAM_HTML_OR_OUTAGE_PATTERN.test(message)) {
    return SUPABASE_UNAVAILABLE_MESSAGE
  }

  return message
}

export function normalizeSupabaseUrl(rawUrl) {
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

const getSupabaseConfig = () => {
  const url = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL || '')
  const anonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
  return { url, anonKey }
}

export function isSupabaseConfigured() {
  const { url, anonKey } = getSupabaseConfig()
  return Boolean(url && anonKey)
}

export function getSupabaseClient() {
  const { url, anonKey } = getSupabaseConfig()
  if (!url || !anonKey) {
    return null
  }

  const key = `${url}::${anonKey}`
  if (!cachedClient || cachedKey !== key) {
    cachedClient = createClient(url, anonKey, {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: false,
      },
    })
    cachedKey = key
  }

  return cachedClient
}

export const supabase = getSupabaseClient()

export async function signInWithGoogle() {
  const client = getSupabaseClient()
  if (!client) {
    throw new Error(
      'Google sign-in is not configured in this environment. Please use email and password instead.',
    )
  }

  const redirectTo = `${window.location.origin}/auth/callback`
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo,
    },
  })

  if (error) {
    throw new Error(
      formatSupabaseClientError(
        error,
        'Unable to start Google sign-in. Please try again.',
      ),
    )
  }

  return data
}

export async function getOAuthAccessToken(search = '') {
  const client = getSupabaseClient()
  if (!client) {
    throw new Error(
      'Google sign-in is not configured in this environment. Please return to login.',
    )
  }

  const { data, error } = await client.auth.getSession()
  if (error) {
    throw new Error(
      formatSupabaseClientError(error, 'Could not verify your Google session.'),
    )
  }
  if (data?.session?.access_token) {
    return data.session.access_token
  }

  const params = new URLSearchParams(search || window.location.search)
  const code = params.get('code')
  if (code && typeof client.auth.exchangeCodeForSession === 'function') {
    const exchanged = await client.auth.exchangeCodeForSession(code)
    if (exchanged.error) {
      throw new Error(
        formatSupabaseClientError(
          exchanged.error,
          'Could not complete your Google sign-in.',
        ),
      )
    }
    if (exchanged.data?.session?.access_token) {
      return exchanged.data.session.access_token
    }
  }

  return null
}

export async function clearSupabaseSession() {
  const client = getSupabaseClient()
  if (!client) return
  try {
    await client.auth.signOut()
  } catch {
    // Best-effort cleanup; Tafera's Express session cookie is authoritative.
  }
}

export function setOAuthRedirect(path) {
  try {
    if (path) {
      sessionStorage.setItem('tafera:oauth-redirect', path)
    } else {
      sessionStorage.removeItem('tafera:oauth-redirect')
    }
  } catch {}
}

export function consumeOAuthRedirect() {
  try {
    const stored = sessionStorage.getItem('tafera:oauth-redirect')
    sessionStorage.removeItem('tafera:oauth-redirect')
    return stored || null
  } catch {
    return null
  }
}
