import { request } from './api'
import { fetchCsrfToken } from './auth'

export async function fetchMyIdentityVerification() {
  const { data } = await request('/api/profile/identity-verification')
  return data.verification
}

export async function submitIdentityVerification({ nin, selfie }) {
  const csrfToken = await fetchCsrfToken()
  const formData = new FormData()
  formData.append('nin', nin)
  if (selfie) {
    formData.append('selfie', selfie)
  }

  const { data } = await request('/api/profile/identity-verification', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: formData,
  })
  return data.verification
}
