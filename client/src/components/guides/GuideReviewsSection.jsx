import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { Button } from '../common/Button'
import { VerifiedBadges } from '../common/VerifiedBadge'
import {
  deleteMyGuideReview,
  fetchGuideReviews,
  saveGuideReview,
} from '../../services/guides'
import { getErrorMessage } from '../../services/errors'
import { buildAuthLinkWithRedirect } from '../../utils/safeRedirect'

const inputClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

function StarIcon({ filled, className = 'h-4 w-4' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.386a.562.562 0 00-.182-.557l-4.204-3.602a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345L11.48 3.5z"
      />
    </svg>
  )
}

function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function GuideReviewsSection({
  guideUserId,
  guideName = 'this tour guide',
  onSummaryChange,
}) {
  const { user, isAuthenticated } = useAuth()
  const isOwner = Boolean(isAuthenticated && user?.id && user.id === guideUserId)
  const canReview = Boolean(isAuthenticated && !isOwner)

  const [reviews, setReviews] = useState([])
  const [averageRating, setAverageRating] = useState(null)
  const [reviewCount, setReviewCount] = useState(0)
  const [myReview, setMyReview] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)

  // Review form state
  const [rating, setRating] = useState(0)
  const [tripLocation, setTripLocation] = useState('')
  const [comment, setComment] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState(null)
  const [formNotice, setFormNotice] = useState(null)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const hydrateMyReview = useCallback((existing) => {
    setMyReview(existing || null)
    setRating(existing ? Number(existing.rating) || 0 : 0)
    setTripLocation(existing?.tripLocation || '')
    setComment(existing?.comment || '')
    setConfirmDeleteOpen(false)
  }, [])

  const loadReviews = useCallback(async () => {
    if (!guideUserId) return
    setLoading(true)
    setLoadError(null)
    try {
      const data = await fetchGuideReviews(guideUserId, { page: 1, limit: 20 })
      setReviews(data.reviews)
      setAverageRating(data.averageRating)
      setReviewCount(data.reviewCount)
      hydrateMyReview(data.myReview)
      onSummaryChange?.({
        averageRating: data.averageRating,
        reviewCount: data.reviewCount,
      })
    } catch (err) {
      setLoadError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [guideUserId, hydrateMyReview, onSummaryChange])

  useEffect(() => {
    loadReviews()
  }, [loadReviews])

  const handleSave = async (event) => {
    event.preventDefault()
    if (!canReview || saving) return
    if (!rating || rating < 1 || rating > 5) {
      setFormError('Please select a rating between 1 and 5 stars.')
      return
    }

    setSaving(true)
    setFormError(null)
    setFormNotice(null)
    try {
      const isEditing = Boolean(myReview)
      const result = await saveGuideReview(guideUserId, {
        rating,
        tripLocation,
        comment,
      })
      const saved = result.review
      setAverageRating(result.averageRating)
      setReviewCount(result.reviewCount)
      hydrateMyReview(saved)
      if (saved) {
        setReviews((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)])
      }
      onSummaryChange?.({
        averageRating: result.averageRating,
        reviewCount: result.reviewCount,
      })
      setFormNotice(isEditing ? 'Your review has been updated.' : 'Thanks for reviewing this guide!')
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!canReview || !myReview || deleting) return
    setDeleting(true)
    setFormError(null)
    setFormNotice(null)
    try {
      const deletedId = myReview.id
      const result = await deleteMyGuideReview(guideUserId)
      setAverageRating(result.averageRating)
      setReviewCount(result.reviewCount)
      setReviews((prev) => prev.filter((item) => item.id !== deletedId))
      hydrateMyReview(null)
      onSummaryChange?.({
        averageRating: result.averageRating,
        reviewCount: result.reviewCount,
      })
      setFormNotice('Your review has been deleted.')
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section
      data-testid="guide-reviews-section"
      aria-label="Tour guide reviews"
      className="mt-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-7"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E4DA] pb-5">
        <div>
          <h2 className="font-heading text-xl font-semibold tracking-tight text-[#14362B]">
            Traveller Reviews
          </h2>
          <p className="mt-1 text-xs text-[#4A5550]">
            Feedback from travellers who explored with {guideName}.
          </p>
        </div>

        <div
          data-testid="guide-rating-summary"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-4 py-1.5 text-sm font-semibold text-[#14362B]"
        >
          <span className="text-[#D99B16]" aria-hidden="true">★</span>
          {reviewCount > 0 && averageRating !== null ? (
            <span>
              {Number(averageRating).toFixed(1)}{' '}
              <span className="font-normal text-[#4A5550]">
                ({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})
              </span>
            </span>
          ) : (
            <span className="font-normal text-[#4A5550]">No reviews yet</span>
          )}
        </div>
      </div>

      {!isAuthenticated && (
        <div
          data-testid="guide-reviews-guest-cta"
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4 text-sm"
        >
          <p className="text-[#4A5550]">
            Sign in to inquire about a trip or share a review for {guideName}.
          </p>
          <Link
            to={buildAuthLinkWithRedirect('/login', `/users/${guideUserId}`)}
            className="font-semibold text-[#14362B] underline hover:text-[#F26744]"
          >
            Sign in
          </Link>
        </div>
      )}

      {canReview && (
        <form
          onSubmit={handleSave}
          className="mt-5 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-heading text-base font-semibold text-[#14362B]">
              {myReview ? 'Your review' : `Review ${guideName}`}
            </h3>
            {myReview && !confirmDeleteOpen && (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="text-xs font-semibold text-[#B83B1D] hover:underline"
              >
                Delete review
              </button>
            )}
          </div>

          {confirmDeleteOpen && (
            <div
              role="alertdialog"
              aria-label="Confirm delete review"
              className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-xs text-[#B83B1D]"
            >
              <span className="font-medium">Remove your review for {guideName}?</span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={deleting}
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="text-[#4A5550] hover:bg-white/70 hover:text-[#14362B]"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="bg-[#B83B1D] text-white shadow-sm hover:bg-[#9A2F16]"
                >
                  {deleting ? 'Deleting...' : 'Confirm delete'}
                </Button>
              </div>
            </div>
          )}

          <div className="mt-3.5">
            <span className="mb-1.5 block text-xs font-semibold text-[#14362B]">
              Rating
            </span>
            <div
              role="group"
              aria-label="Select star rating"
              className="flex items-center gap-1"
            >
              {[1, 2, 3, 4, 5].map((star) => {
                const active = star <= rating
                return (
                  <button
                    key={star}
                    type="button"
                    aria-label={`Rate ${star} ${star === 1 ? 'star' : 'stars'}`}
                    aria-pressed={rating === star}
                    onClick={() => setRating(star)}
                    className={`rounded-full p-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B] ${
                      active
                        ? 'text-[#D99B16]'
                        : 'text-[#D8D2C5] hover:text-[#F5C761]'
                    }`}
                  >
                    <StarIcon filled={active} className="h-6 w-6" />
                  </button>
                )
              })}
              {rating > 0 && (
                <span className="ml-2 text-xs font-semibold text-[#4A5550]">
                  {rating} / 5
                </span>
              )}
            </div>
          </div>

          <div className="mt-3.5 grid grid-cols-1 gap-3.5">
            <div>
              <label
                htmlFor="guide-review-location"
                className="mb-1.5 block text-xs font-semibold text-[#14362B]"
              >
                Destination <span className="font-normal text-[#4A5550]">(optional)</span>
              </label>
              <input
                id="guide-review-location"
                type="text"
                maxLength={100}
                value={tripLocation}
                onChange={(e) => setTripLocation(e.target.value)}
                placeholder="e.g., Obudu, Cross River"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="guide-review-comment"
                className="mb-1.5 block text-xs font-semibold text-[#14362B]"
              >
                Review <span className="font-normal text-[#4A5550]">(optional)</span>
              </label>
              <textarea
                id="guide-review-comment"
                rows={3}
                maxLength={600}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share what made your trip memorable, safety tips, or guide strengths..."
                className={inputClass}
              />
            </div>
          </div>

          {formError && (
            <p
              role="alert"
              className="mt-3 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-2.5 text-xs font-medium text-[#B83B1D]"
            >
              {formError}
            </p>
          )}
          {formNotice && (
            <p
              role="status"
              className="mt-3 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-2.5 text-xs font-medium text-[#14362B]"
            >
              {formNotice}
            </p>
          )}

          <div className="mt-4 flex justify-end">
            <Button
              type="submit"
              variant="accent"
              disabled={saving || rating < 1}
              className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
            >
              {saving
                ? 'Saving...'
                : myReview
                  ? 'Update review'
                  : 'Submit review'}
            </Button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="mt-5 space-y-3" aria-label="Loading guide reviews">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-[#E8E4DA] bg-[#ECE7DC]"
            />
          ))}
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
        >
          {loadError}
        </div>
      ) : reviews.length === 0 ? (
        <p className="mt-5 text-sm text-[#4A5550]">
          No traveller reviews yet.
        </p>
      ) : (
        <ul className="mt-5 space-y-3.5">
          {reviews.map((review) => {
            const reviewerName = review.reviewer?.fullName || 'Traveller'
            return (
              <li
                key={review.id}
                className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {review.reviewer?.profileImage ? (
                      <img
                        src={review.reviewer.profileImage}
                        alt=""
                        className="h-9 w-9 rounded-full border border-[#E8E4DA] object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E8E4DA] bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
                      >
                        {reviewerName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {review.reviewer?.id ? (
                          <Link
                            to={`/users/${review.reviewer.id}`}
                            className="text-sm font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                          >
                            {reviewerName}
                          </Link>
                        ) : (
                          <span className="text-sm font-semibold text-[#14362B]">
                            {reviewerName}
                          </span>
                        )}
                        <VerifiedBadges user={review.reviewer} compact />
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5550]">
                        <span
                          aria-label={`${review.rating} out of 5 stars`}
                          className="inline-flex items-center text-[#D99B16]"
                        >
                          {'★'.repeat(Math.max(1, Math.min(5, Number(review.rating) || 0)))}
                          <span className="text-[#D8D2C5]">
                            {'★'.repeat(Math.max(0, 5 - (Number(review.rating) || 0)))}
                          </span>
                        </span>
                        {review.createdAt && <span>{formatDate(review.createdAt)}</span>}
                      </div>
                    </div>
                  </div>

                  {review.tripLocation && (
                    <span className="rounded-full bg-[#E1EFE6] px-3 py-1 text-xs font-semibold text-[#14362B]">
                      {review.tripLocation}
                    </span>
                  )}
                </div>

                {review.comment && (
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#14362B]">
                    {review.comment}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
