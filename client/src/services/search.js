import { request } from './api'

export async function searchCommunity({ q = '', type = 'all', limit } = {}) {
  const qs = new URLSearchParams()
  if (typeof q === 'string' && q.trim()) {
    qs.set('q', q.trim())
  }
  if (type && type !== 'all') {
    qs.set('type', type)
  } else {
    qs.set('type', 'all')
  }
  if (limit !== undefined && limit !== null) {
    qs.set('limit', String(limit))
  }
  const { data } = await request(`/api/search?${qs}`, { method: 'GET' })
  return {
    query: data?.query || '',
    type: data?.type || type || 'all',
    travellers: data?.travellers || [],
    posts: data?.posts || [],
    guides: data?.guides || [],
    popularDestinations: data?.popularDestinations || [],
  }
}

export async function fetchPopularDestinations(limit = 10) {
  const qs = new URLSearchParams({ limit: String(limit) })
  const { data } = await request(`/api/search/destinations?${qs}`, {
    method: 'GET',
  })
  return data?.destinations || []
}
