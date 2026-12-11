import { request } from './api'
import { fetchCsrfToken } from './auth'

export async function fetchWishlists(type) {
  const qs = type ? `?type=${encodeURIComponent(type)}` : ''
  const { data } = await request(`/api/wishlists${qs}`)
  return {
    destinations: data?.destinations || [],
    trips: data?.trips || [],
    savedIds: {
      destination: data?.savedIds?.destination || [],
      trip: data?.savedIds?.trip || [],
    },
  }
}

export async function saveWishlistItem(itemType, itemId) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request('/api/wishlists', {
    method: 'POST',
    headers: { 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ itemType, itemId }),
  })
  return data
}

export async function removeWishlistItem(itemType, itemId) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(
    `/api/wishlists/${encodeURIComponent(itemType)}/${encodeURIComponent(itemId)}`,
    {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': csrfToken },
    },
  )
  return data
}
