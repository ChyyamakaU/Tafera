import { request } from './api'
import { fetchCsrfToken } from './auth'

export async function submitFeedback({ category = 'bug', message, pageUrl = null }) {
  const csrfToken = await fetchCsrfToken()
  const payload = {
    category,
    message: typeof message === 'string' ? message.trim() : '',
    pageUrl:
      typeof pageUrl === 'string' && pageUrl.trim()
        ? pageUrl.trim().slice(0, 300)
        : null,
  }
  const { data } = await request('/api/feedback', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify(payload),
  })
  return data?.feedback || null
}

export async function fetchAdminFeedback({
  page = 1,
  limit = 20,
  status = '',
  category = '',
} = {}) {
  const qs = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  if (status) qs.set('status', status)
  if (category) qs.set('category', category)
  const { data } = await request(`/api/admin/feedback?${qs.toString()}`)
  return {
    feedback: data?.feedback || [],
    pagination: data?.pagination || { page, limit, total: 0, pages: 0 },
  }
}

export async function updateAdminFeedback(feedbackId, { status, adminNote }) {
  const csrfToken = await fetchCsrfToken()
  const payload = { status }
  if (adminNote !== undefined) {
    payload.adminNote =
      typeof adminNote === 'string' && adminNote.trim() ? adminNote.trim() : null
  }
  const { data } = await request(
    `/api/admin/feedback/${encodeURIComponent(feedbackId)}`,
    {
      method: 'PATCH',
      headers: { 'X-CSRF-Token': csrfToken },
      body: JSON.stringify(payload),
    },
  )
  return data?.feedback || null
}
