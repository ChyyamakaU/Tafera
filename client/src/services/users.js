import { request } from './api'
import { fetchCsrfToken } from './auth'

export async function getPublicProfile(userId) {
  const { data } = await request(`/api/users/${userId}`, {
    method: 'GET',
  })
  return data.user
}

export async function fetchDiscoverTravellers(limit = 20) {
  const qs = new URLSearchParams({ limit: String(limit) })
  const { data } = await request(`/api/users/discover?${qs}`, {
    method: 'GET',
  })
  return data.users || []
}

export async function pingPresence() {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request('/api/users/me/presence', {
    method: 'POST',
    headers: {
      'X-CSRF-Token': csrfToken,
    },
  })
  return data
}

export async function fetchUserComments(userId, { page = 1, limit = 20 } = {}) {
  const { data } = await request(`/api/users/${userId}/comments?page=${page}&limit=${limit}`)
  return data
}

export async function fetchUserMedia(userId, { page = 1, limit = 20 } = {}) {
  const { data } = await request(`/api/users/${userId}/media?page=${page}&limit=${limit}`)
  return data
}

export async function followUser(userId) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(`/api/users/${userId}/follow`, {
    method: 'POST',
    headers: {
      'X-CSRF-Token': csrfToken,
    },
  })
  return data.follow
}

export async function unfollowUser(userId) {
  const csrfToken = await fetchCsrfToken()
  await request(`/api/users/${userId}/follow`, {
    method: 'DELETE',
    headers: {
      'X-CSRF-Token': csrfToken,
    },
  })
}

export async function getFollowers(userId, { page = 1, limit = 20 } = {}) {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) })
  const { data } = await request(
    `/api/users/${userId}/followers?${qs}`,
    {
      method: 'GET',
    },
  )
  return data
}

export async function getFollowing(userId, { page = 1, limit = 20 } = {}) {
  const qs = new URLSearchParams({ page: String(page), limit: String(limit) })
  const { data } = await request(
    `/api/users/${userId}/following?${qs}`,
    {
      method: 'GET',
    },
  )
  return data
}
