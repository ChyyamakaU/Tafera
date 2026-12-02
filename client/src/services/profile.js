import { request } from './api'
import { fetchCsrfToken, updateProfile, uploadProfileImage } from './auth'

export { updateProfile, uploadProfileImage }

export async function completeOnboarding() {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request('/api/users/me/onboarding/complete', {
    method: 'POST',
    headers: {
      'X-CSRF-Token': csrfToken,
    },
  })
  return data.user
}

export async function fetchOnboardingSuggestions(limit = 10) {
  const qs = new URLSearchParams({ limit: String(limit) })
  const { data } = await request(`/api/users/onboarding-suggestions?${qs}`, {
    method: 'GET',
  })
  return data?.users || []
}
