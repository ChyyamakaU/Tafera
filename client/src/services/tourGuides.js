import { request } from './api'
import { fetchCsrfToken } from './auth'

const buildQuery = (params = {}) => {
  const qs = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value))
    }
  }
  const str = qs.toString()
  return str ? `?${str}` : ''
}

const csrfJsonRequest = async (path, method, body) => {
  const csrfToken = await fetchCsrfToken()
  return request(path, {
    method,
    headers: { 'X-CSRF-Token': csrfToken },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
}

export async function fetchTourGuides(params = {}) {
  const { data } = await request(`/api/tour-guides${buildQuery(params)}`)
  return data
}

export async function fetchTourGuideDetail(guideId) {
  const { data } = await request(`/api/tour-guides/${encodeURIComponent(guideId)}`)
  return data.guide
}

export async function fetchMyTourGuide() {
  const { data } = await request('/api/tour-guides/me')
  return data
}

export async function applyAsTourGuide(payload) {
  const csrfToken = await fetchCsrfToken()
  const formData = new FormData()
  formData.append('city', payload.city)
  formData.append('state', payload.state)
  formData.append('bio', payload.bio)
  formData.append('specialties', JSON.stringify(payload.specialties || []))
  formData.append('languages', JSON.stringify(payload.languages || []))
  if (payload.dailyRate !== '' && payload.dailyRate !== null && payload.dailyRate !== undefined) {
    formData.append('dailyRate', String(payload.dailyRate))
  }
  if (
    payload.yearsExperience !== '' &&
    payload.yearsExperience !== null &&
    payload.yearsExperience !== undefined
  ) {
    formData.append('yearsExperience', String(payload.yearsExperience))
  }
  formData.append('nin', payload.nin)
  if (payload.selfie) {
    formData.append('selfie', payload.selfie)
  }

  const { data } = await request('/api/tour-guides/apply', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: formData,
  })
  return data.profile
}

export async function requestTourGuide(guideId, payload) {
  const { data } = await csrfJsonRequest(
    `/api/tour-guides/${encodeURIComponent(guideId)}/requests`,
    'POST',
    payload,
  )
  return data.request
}

export async function updateTourGuideRequest(requestId, status) {
  const { data } = await csrfJsonRequest(
    `/api/tour-guides/requests/${encodeURIComponent(requestId)}`,
    'PATCH',
    { status },
  )
  return data.request
}
