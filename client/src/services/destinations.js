import { request } from './api'
import { fetchCsrfToken } from './auth'

export async function fetchFeaturedDestinations(limit = 6) {
  const { data } = await request(
    `/api/destinations?featured=true&limit=${limit}`
  )
  return data.destinations || []
}

export async function fetchDestination(slug) {
  const { data } = await request(`/api/destinations/${encodeURIComponent(slug)}`)
  return data.destination
}

export async function fetchDestinationGuides(idOrSlug) {
  const { data } = await request(
    `/api/destinations/${encodeURIComponent(idOrSlug)}/guides`,
  )
  return data?.guides || []
}

export async function fetchDestinations(params = {}) {
  const qs = new URLSearchParams()
  if (params.q) qs.set('q', params.q)
  if (params.country) qs.set('country', params.country)
  if (params.state) qs.set('state', params.state)
  if (params.featured !== undefined) qs.set('featured', params.featured)
  if (params.sort) qs.set('sort', params.sort)
  if (params.order) qs.set('order', params.order)
  if (params.page) qs.set('page', params.page)
  if (params.limit) qs.set('limit', params.limit)

  const { data } = await request(`/api/destinations?${qs}`)
  return data
}

export async function fetchCommunityDestinationPhotos(params = {}) {
  const qs = new URLSearchParams()
  if (params.q) qs.set('q', params.q)
  if (params.country) qs.set('country', params.country)
  if (params.state) qs.set('state', params.state)
  if (params.page) qs.set('page', params.page)
  if (params.limit) qs.set('limit', params.limit)

  const { data } = await request(`/api/destinations/community?${qs}`)
  return data
}

export async function fetchMyDestinations() {
  const { data } = await request('/api/destinations/mine')
  return data.destinations || []
}

export async function fetchMyDestination(slug) {
  const { data } = await request(
    `/api/destinations/mine/${encodeURIComponent(slug)}`
  )
  return data.destination
}

export async function createDestination(input = {}) {
  const csrfToken = await fetchCsrfToken()

  if (input.file) {
    const body = new FormData()
    body.append('name', input.name)
    if (input.country) body.append('country', input.country)
    if (input.state) body.append('state', input.state)
    if (input.location) body.append('location', input.location)
    body.append('description', input.description)
    if (input.budgetTier) body.append('budgetTier', input.budgetTier)
    if (input.bestSeason?.trim()) body.append('bestSeason', input.bestSeason.trim())
    if (input.roadAccess) body.append('roadAccess', input.roadAccess)
    if (input.localGuideRecommended !== undefined) {
      body.append('localGuideRecommended', String(Boolean(input.localGuideRecommended)))
    }
    if (input.caption?.trim()) body.append('caption', input.caption.trim())
    if (input.altText?.trim()) body.append('altText', input.altText.trim())
    body.append('image', input.file)

    const { data } = await request('/api/destinations', {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
      body,
    })
    return data.destination
  }

  const payload = {
    name: input.name,
    country: input.country || 'Nigeria',
    ...(input.state ? { state: input.state } : {}),
    ...(input.location ? { location: input.location } : {}),
    description: input.description,
    ...(input.budgetTier ? { budgetTier: input.budgetTier } : {}),
    ...(input.bestSeason?.trim() ? { bestSeason: input.bestSeason.trim() } : {}),
    ...(input.roadAccess ? { roadAccess: input.roadAccess } : {}),
    ...(input.localGuideRecommended !== undefined
      ? { localGuideRecommended: Boolean(input.localGuideRecommended) }
      : {}),
  }
  const { data } = await request('/api/destinations', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify(payload),
  })
  return data.destination
}

export async function updateDestination(destinationId, input) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(`/api/destinations/${destinationId}`, {
    method: 'PATCH',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify(input),
  })
  return data.destination
}

export async function deleteDestination(destinationId) {
  const csrfToken = await fetchCsrfToken()
  await request(`/api/destinations/${destinationId}`, {
    method: 'DELETE',
    headers: { 'X-CSRF-Token': csrfToken },
  })
}

export async function uploadDestinationImage(destinationId, { file, caption }) {
  const body = new FormData()
  body.append('image', file)
  if (caption?.trim()) body.append('caption', caption.trim())
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(`/api/destinations/${destinationId}/images`, {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body,
  })
  return data.image
}

export async function deleteDestinationImage(destinationId, imageId) {
  const csrfToken = await fetchCsrfToken()
  await request(`/api/destinations/${destinationId}/images/${imageId}`, {
    method: 'DELETE',
    headers: { 'X-CSRF-Token': csrfToken },
  })
}
