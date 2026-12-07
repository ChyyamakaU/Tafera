import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSupabaseClient, normalizeSupabaseUrl } from './supabase'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('Supabase URL normalization hardening', () => {
  it('normalizes Supabase URLs with and without /rest/v1/ and trailing slashes to origin', () => {
    const cases = [
      'https://example.supabase.co',
      'https://example.supabase.co/',
      'https://example.supabase.co/rest/v1',
      'https://example.supabase.co/rest/v1/',
      '  https://example.supabase.co/rest/v1/  ',
    ]

    for (const input of cases) {
      expect(normalizeSupabaseUrl(input)).toBe('https://example.supabase.co')
    }

    expect(normalizeSupabaseUrl('')).toBe('')
    expect(normalizeSupabaseUrl('not-a-valid-url')).toBe('')
    expect(normalizeSupabaseUrl('javascript:alert(1)')).toBe('')
  })

  it('constructs /auth/v1 and /auth/v1/authorize even when VITE_SUPABASE_URL includes /rest/v1/ or trailing slashes', async () => {
    const urlVariants = [
      'https://example.supabase.co',
      'https://example.supabase.co/',
      'https://example.supabase.co/rest/v1',
      'https://example.supabase.co/rest/v1/',
    ]

    for (const urlVariant of urlVariants) {
      vi.stubEnv('VITE_SUPABASE_URL', urlVariant)
      vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_test_key_0123456789abcdef')

      const client = getSupabaseClient()
      expect(client).not.toBeNull()
      expect(client.authUrl.href).toBe('https://example.supabase.co/auth/v1')
      expect(client.auth.headers.apikey).toBe('sb_publishable_test_key_0123456789abcdef')

      const { data, error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: 'https://tafera.example/auth/callback',
          skipBrowserRedirect: true,
        },
      })

      expect(error).toBeNull()
      const redirectUrl = new URL(data.url)
      expect(redirectUrl.origin).toBe('https://example.supabase.co')
      expect(redirectUrl.pathname).toBe('/auth/v1/authorize')
      expect(redirectUrl.searchParams.get('code_challenge_method')).toBe('s256')
    }
  })

  it('returns null from getSupabaseClient when URL is invalid or missing', () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'not-a-url')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_test_key_0123456789abcdef')

    expect(getSupabaseClient()).toBeNull()
  })
})
