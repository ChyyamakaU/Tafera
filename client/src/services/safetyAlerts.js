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

export async function fetchSafetyAlerts(params = {}) {
  const { data } = await request(`/api/safety-alerts${buildQuery(params)}`)
  return data
}

export async function createSafetyAlert(payload) {
  const { data } = await csrfJsonRequest('/api/safety-alerts', 'POST', payload)
  return data.alert
}

export async function voteSafetyAlert(alertId, voteType) {
  const { data } = await csrfJsonRequest(
    `/api/safety-alerts/${encodeURIComponent(alertId)}/vote`,
    'POST',
    { voteType },
  )
  return data.alert
}

export async function resolveSafetyAlert(alertId) {
  const { data } = await csrfJsonRequest(
    `/api/safety-alerts/${encodeURIComponent(alertId)}/resolve`,
    'PATCH',
    {},
  )
  return data.alert
}
