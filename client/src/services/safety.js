import { request } from './api'
import { fetchCsrfToken } from './auth'
import { fetchAdminReports, moderateAdminReport } from './admin'

export async function blockUser(userId) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(`/api/blocks/${encodeURIComponent(userId)}`, {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
  })
  return data
}

export async function unblockUser(userId) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(`/api/blocks/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: { 'X-CSRF-Token': csrfToken },
  })
  return data
}

export async function fetchBlockedUsers() {
  const { data } = await request('/api/blocks', { method: 'GET' })
  return data?.blockedUsers || []
}

export async function submitReport({ targetType, targetId, reason, details = '' }) {
  const csrfToken = await fetchCsrfToken()
  const trimmedDetails = typeof details === 'string' ? details.trim() : ''
  const payload = {
    targetType,
    targetId,
    reason,
    ...(trimmedDetails ? { description: trimmedDetails } : {}),
  }
  const { data } = await request('/api/reports', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify(payload),
  })
  return data?.report
}

export { fetchAdminReports, moderateAdminReport as updateAdminReport }
