import { request } from './api'
import { fetchCsrfToken } from './auth'

export async function fetchConversations() {
  const { data } = await request('/api/messages/conversations')
  return data
}

export async function fetchUnreadMessageCount() {
  const { data } = await request('/api/messages/unread-count')
  return data?.unreadCount || 0
}

export async function fetchConversationMessages(conversationId, params = {}) {
  const query = new URLSearchParams()
  if (params.page) query.set('page', params.page)
  if (params.limit) query.set('limit', params.limit)
  const qs = query.toString()
  const path = `/api/messages/conversations/${encodeURIComponent(conversationId)}${qs ? `?${qs}` : ''}`
  const { data } = await request(path)
  return data
}

export async function startConversation({ recipientId, body } = {}) {
  const csrfToken = await fetchCsrfToken()
  const payload = { recipientId }
  if (typeof body === 'string' && body.trim()) {
    payload.body = body.trim()
  }
  const { data } = await request('/api/messages/conversations', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify(payload),
  })
  return data
}

export async function sendDirectMessage(conversationId, { body }) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(
    `/api/messages/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
      body: JSON.stringify({ body }),
    },
  )
  return data
}

export async function acceptChatRequest(conversationId) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(
    `/api/messages/conversations/${encodeURIComponent(conversationId)}/accept`,
    {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
    },
  )
  return data
}

export async function declineChatRequest(conversationId) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(
    `/api/messages/conversations/${encodeURIComponent(conversationId)}/decline`,
    {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
    },
  )
  return data
}

export async function markConversationRead(conversationId) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(
    `/api/messages/conversations/${encodeURIComponent(conversationId)}/read`,
    {
      method: 'PATCH',
      headers: { 'X-CSRF-Token': csrfToken },
    },
  )
  return data
}

export async function searchMessageRecipients(search = '', limit = 15) {
  const query = new URLSearchParams()
  if (search.trim()) query.set('search', search.trim())
  if (limit) query.set('limit', String(limit))
  const { data } = await request(`/api/messages/recipients?${query.toString()}`)
  return data?.recipients || []
}

export function notifyMessagesUpdated(detail = {}) {
  window.dispatchEvent(new CustomEvent('tafera:messages-updated', { detail }))
}
