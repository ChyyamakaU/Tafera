import { request } from './api'
import { fetchCsrfToken } from './auth'

export async function fetchGuideReviews(guideUserId, { page = 1, limit = 20 } = {}) {
  const qs = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  const { data } = await request(
    `/api/guides/${encodeURIComponent(guideUserId)}/reviews?${qs.toString()}`,
  )
  return {
    reviews: data?.reviews || [],
    pagination: data?.pagination || { page, limit, total: 0, pages: 0 },
    averageRating: data?.averageRating ?? null,
    reviewCount: Number(data?.reviewCount) || 0,
    myReview: data?.myReview || null,
  }
}

export async function saveGuideReview(
  guideUserId,
  { rating, tripLocation = null, comment = null },
) {
  const csrfToken = await fetchCsrfToken()
  const payload = {
    rating: Number(rating),
    tripLocation:
      typeof tripLocation === 'string' && tripLocation.trim()
        ? tripLocation.trim()
        : null,
    comment:
      typeof comment === 'string' && comment.trim() ? comment.trim() : null,
  }
  const { data } = await request(
    `/api/guides/${encodeURIComponent(guideUserId)}/reviews`,
    {
      method: 'POST',
      headers: { 'X-CSRF-Token': csrfToken },
      body: JSON.stringify(payload),
    },
  )
  return {
    review: data?.review || null,
    averageRating: data?.averageRating ?? null,
    reviewCount: Number(data?.reviewCount) || 0,
  }
}

export async function deleteMyGuideReview(guideUserId) {
  const csrfToken = await fetchCsrfToken()
  const { data } = await request(
    `/api/guides/${encodeURIComponent(guideUserId)}/reviews/me`,
    {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': csrfToken },
    },
  )
  return {
    deleted: Boolean(data?.deleted),
    averageRating: data?.averageRating ?? null,
    reviewCount: Number(data?.reviewCount) || 0,
  }
}
