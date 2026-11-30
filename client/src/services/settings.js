import { request } from './api'
import { fetchCsrfToken } from './auth'

const csrfJsonRequest = async (path, method, body) => {
  const csrfToken = await fetchCsrfToken()
  return request(path, {
    method,
    headers: { 'X-CSRF-Token': csrfToken },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
}

export async function fetchSettings() {
  const { data } = await request('/api/settings')
  return data.settings
}

export async function updateSettings(payload) {
  const { data } = await csrfJsonRequest('/api/settings', 'PATCH', payload)
  return data.settings
}

export async function changePassword({ currentPassword, newPassword }) {
  const { data } = await csrfJsonRequest('/api/settings/change-password', 'POST', {
    currentPassword,
    newPassword,
  })
  return data
}

export async function exportUserData() {
  const { data } = await request('/api/settings/export')
  return data
}

export async function deleteAccount({ currentPassword, confirmation = 'DELETE' }) {
  const { data } = await csrfJsonRequest('/api/settings/account', 'DELETE', {
    currentPassword,
    confirmation,
  })
  return data
}
