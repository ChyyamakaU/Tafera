import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { useAuth } from '../contexts/AuthContext'
import { getErrorMessage } from '../services/errors'
import {
  fetchMyTourGuide,
  fetchTourGuides,
  requestTourGuide,
} from '../services/tourGuides'

const NIGERIAN_STATES = [
  'Abia',
  'Adamawa',
  'Akwa Ibom',
  'Anambra',
  'Bauchi',
  'Bayelsa',
  'Benue',
  'Borno',
  'Cross River',
  'Delta',
  'Ebonyi',
  'Edo',
  'Ekiti',
  'Enugu',
  'FCT Abuja',
  'Gombe',
  'Imo',
  'Jigawa',
  'Kaduna',
  'Kano',
  'Katsina',
  'Kebbi',
  'Kogi',
  'Kwara',
  'Lagos',
  'Nasarawa',
  'Niger',
  'Ogun',
  'Ondo',
  'Osun',
  'Oyo',
  'Plateau',
  'Rivers',
  'Sokoto',
  'Taraba',
  'Yobe',
  'Zamfara',
]

const inputClass =
  'w-full rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-2 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary'

const formatNaira = (amount) => {
  if (amount === null || amount === undefined) return 'Rate on request'
  return `₦${Number(amount).toLocaleString('en-NG')} / day`
}

const guideInitial = (user) =>
  (user?.fullName || user?.username || 'G').slice(0, 1).toUpperCase()

export default function TourGuides() {
  const { user, isAuthenticated, isEmailVerified, isLoading: authLoading } = useAuth()
  const [guides, setGuides] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  const [searchInput, setSearchInput] = useState('')
  const [cityInput, setCityInput] = useState('')
  const [stateFilter, setStateFilter] = useState('')
  const [appliedFilters, setAppliedFilters] = useState({ search: '', city: '', state: '' })

  const [myApplicationStatus, setMyApplicationStatus] = useState(null)

  // Request Guide modal state
  const [selectedGuide, setSelectedGuide] = useState(null)
  const [requestForm, setRequestForm] = useState({
    city: '',
    state: '',
    startDate: '',
    endDate: '',
    groupSize: '2',
    notes: '',
  })
  const [submittingRequest, setSubmittingRequest] = useState(false)
  const [requestError, setRequestError] = useState(null)

  const canInteract = isAuthenticated && isEmailVerified

  const loadGuides = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchTourGuides({
        page,
        limit: 12,
        search: appliedFilters.search,
        city: appliedFilters.city,
        state: appliedFilters.state,
      })
      setGuides(result.guides || [])
      setPagination(result.pagination || null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [page, appliedFilters])

  useEffect(() => {
    loadGuides()
  }, [loadGuides])

  useEffect(() => {
    if (!canInteract || user?.isVerifiedTourGuide === true) {
      setMyApplicationStatus(user?.isVerifiedTourGuide ? 'verified' : null)
      return undefined
    }
    let active = true
    fetchMyTourGuide()
      .then((res) => {
        if (active) {
          setMyApplicationStatus(res?.profile?.verificationStatus || null)
        }
      })
      .catch(() => {
        // Non-blocking CTA helper check.
      })
    return () => {
      active = false
    }
  }, [canInteract, user?.isVerifiedTourGuide])

  const handleFilterSubmit = (event) => {
    event.preventDefault()
    setPage(1)
    setAppliedFilters({
      search: searchInput.trim(),
      city: cityInput.trim(),
      state: stateFilter,
    })
  }

  const handleClearFilters = () => {
    setSearchInput('')
    setCityInput('')
    setStateFilter('')
    setPage(1)
    setAppliedFilters({ search: '', city: '', state: '' })
  }

  const openRequestModal = (guide) => {
    setSelectedGuide(guide)
    setRequestError(null)
    setRequestForm({
      city: guide.city || '',
      state: guide.state || '',
      startDate: '',
      endDate: '',
      groupSize: '2',
      notes: '',
    })
  }

  const handleSubmitRequest = async (event) => {
    event.preventDefault()
    if (!selectedGuide) return
    setSubmittingRequest(true)
    setRequestError(null)
    try {
      await requestTourGuide(selectedGuide.id, {
        city: requestForm.city.trim(),
        state: requestForm.state.trim(),
        startDate: requestForm.startDate,
        endDate: requestForm.endDate,
        groupSize: Number(requestForm.groupSize) || 1,
        notes: requestForm.notes.trim() || null,
      })
      const guideName = selectedGuide.user?.fullName || 'the tour guide'
      setSelectedGuide(null)
      setNotice(`Your tour guide request has been sent to ${guideName}.`)
    } catch (err) {
      setRequestError(getErrorMessage(err))
    } finally {
      setSubmittingRequest(false)
    }
  }

  const ctaLabel =
    user?.isVerifiedTourGuide === true
      ? 'Open My Tour Guide'
      : myApplicationStatus
        ? 'View Guide Application'
        : 'Become a Tour Guide'

  const hasActiveFilters = Boolean(
    appliedFilters.search || appliedFilters.city || appliedFilters.state,
  )

  return (
    <main className="bg-tafera-bg py-8 sm:py-12">
      <div className="app-container">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
              Verified local experts
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-tafera-text sm:text-4xl">
              Tour Guides
            </h1>
            <p className="mt-2.5 text-sm text-tafera-text-muted sm:text-base">
              Connect with NIN- and selfie-verified local guides across Nigeria — from Lagos
              and Abuja to Calabar (Cross River), Bauchi, and Osun State.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!authLoading &&
              (canInteract ? (
                <Link to="/my-tour-guide">
                  <Button>{ctaLabel}</Button>
                </Link>
              ) : !isAuthenticated ? (
                <Link to="/login">
                  <Button variant="outline">Sign in to become a guide</Button>
                </Link>
              ) : null)}
          </div>
        </header>

        {!authLoading && isAuthenticated && !isEmailVerified && (
          <div className="mb-6 rounded-xl border border-tafera-border bg-tafera-surface p-4 text-sm text-tafera-text-muted">
            Verify your email to request a tour guide or apply to become one.{' '}
            <Link to="/verify-email" className="font-semibold text-tafera-primary hover:underline">
              Verify email
            </Link>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-tafera-text"
          >
            <span>{notice}</span>
            <Link to="/my-tour-guide" className="font-semibold text-tafera-primary hover:underline">
              Track your requests →
            </Link>
          </div>
        )}

        <form
          onSubmit={handleFilterSubmit}
          aria-label="Filter tour guides"
          className="mb-8 grid grid-cols-1 gap-3 rounded-2xl border border-tafera-border bg-tafera-surface p-4 shadow-soft sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label htmlFor="guide-search" className="mb-1 block text-xs font-semibold text-tafera-text">
              Search
            </label>
            <input
              id="guide-search"
              type="text"
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Name, bio, or landmark..."
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="guide-state" className="mb-1 block text-xs font-semibold text-tafera-text">
              State
            </label>
            <select
              id="guide-state"
              value={stateFilter}
              onChange={(event) => setStateFilter(event.target.value)}
              className={inputClass}
            >
              <option value="">All Nigerian states</option>
              {NIGERIAN_STATES.map((st) => (
                <option key={st} value={st} className="bg-tafera-card text-tafera-text">
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="guide-city" className="mb-1 block text-xs font-semibold text-tafera-text">
              City
            </label>
            <input
              id="guide-city"
              type="text"
              value={cityInput}
              onChange={(event) => setCityInput(event.target.value)}
              placeholder="e.g., Lagos, Calabar, Bauchi"
              className={inputClass}
            />
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" className="flex-1">
              Filter guides
            </Button>
            {hasActiveFilters && (
              <Button type="button" variant="outline" onClick={handleClearFilters}>
                Reset
              </Button>
            )}
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-tafera-text"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={loadGuides}
              className="font-semibold text-tafera-primary underline"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div
            className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
            aria-label="Loading verified tour guides"
            aria-busy="true"
          >
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-64 animate-pulse rounded-2xl border border-tafera-border bg-tafera-surface p-5"
              />
            ))}
          </div>
        ) : guides.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-16 text-center">
            <h2 className="font-heading text-xl font-bold text-tafera-text">
              No verified tour guides match your search yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-tafera-text-muted">
              {hasActiveFilters
                ? 'Try clearing your state or city filter to see verified local guides across Nigeria.'
                : 'Know your city inside out? Apply to become a verified Tafera tour guide in Lagos, Abuja, Cross River, Bauchi, or Osun.'}
            </p>
            {canInteract && (
              <Link to="/my-tour-guide" className="mt-6 inline-block">
                <Button>{ctaLabel}</Button>
              </Link>
            )}
          </section>
        ) : (
          <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {guides.map((guide) => {
              const name = guide.user?.fullName || 'Tafera Guide'
              const isOwnProfile = Boolean(user?.id && guide.userId === user.id)

              return (
                <li
                  key={guide.id}
                  className="flex flex-col rounded-2xl border border-tafera-border bg-tafera-card p-5 shadow-soft transition-colors hover:border-tafera-primary/40"
                >
                  <div className="flex items-start gap-3.5">
                    {guide.user?.profileImage ? (
                      <img
                        src={guide.user.profileImage}
                        alt={name}
                        className="h-12 w-12 shrink-0 rounded-full border border-tafera-border object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-tafera-primary/10 font-heading text-base font-bold text-tafera-primary"
                      >
                        {guideInitial(guide.user)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate font-heading text-lg font-bold text-tafera-text">
                          {name}
                        </h2>
                        <span className="inline-flex items-center rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          Verified Guide
                        </span>
                      </div>
                      <p className="mt-0.5 text-sm text-tafera-text-muted">
                        {guide.city}, {guide.state}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-tafera-text">
                        {formatNaira(guide.dailyRate)}
                        {guide.yearsExperience > 0
                          ? ` · ${guide.yearsExperience} ${guide.yearsExperience === 1 ? 'yr' : 'yrs'} experience`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <p className="mt-3.5 line-clamp-3 text-sm leading-relaxed text-tafera-text-muted">
                    {guide.bio}
                  </p>

                  {guide.specialties?.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {guide.specialties.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-tafera-primary/10 px-2.5 py-0.5 text-xs font-medium text-tafera-primary"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {guide.languages?.length > 0 && (
                    <p className="mt-3 text-xs text-tafera-text-muted">
                      <span className="font-semibold text-tafera-text">Languages:</span>{' '}
                      {guide.languages.join(', ')}
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-tafera-border/60 pt-4">
                    {guide.user?.id ? (
                      <Link
                        to={`/users/${guide.user.id}`}
                        className="text-xs font-semibold text-tafera-primary hover:underline"
                      >
                        View profile
                      </Link>
                    ) : (
                      <span />
                    )}

                    {isOwnProfile ? (
                      <Link to="/my-tour-guide">
                        <Button size="sm" variant="outline">
                          Manage Guide Profile
                        </Button>
                      </Link>
                    ) : canInteract ? (
                      <Button size="sm" onClick={() => openRequestModal(guide)}>
                        Request Guide
                      </Button>
                    ) : !isAuthenticated ? (
                      <Link
                        to="/login"
                        className="text-xs font-semibold text-tafera-primary hover:underline"
                      >
                        Sign in to request
                      </Link>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        {pagination && pagination.totalPages > 1 && (
          <nav
            aria-label="Tour guides pagination"
            className="mt-8 flex items-center justify-between border-t border-tafera-border pt-6"
          >
            <Button
              size="sm"
              variant="outline"
              disabled={!pagination.hasPreviousPage || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="text-sm text-tafera-text-muted">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={!pagination.hasNextPage || loading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </nav>
        )}

        {selectedGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="request-guide-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-lg rounded-2xl border border-tafera-border bg-tafera-surface p-6 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="request-guide-title"
                    className="font-heading text-xl font-bold text-tafera-text"
                  >
                    Request {selectedGuide.user?.fullName || 'Tour Guide'}
                  </h2>
                  <p className="mt-0.5 text-sm text-tafera-text-muted">
                    {selectedGuide.city}, {selectedGuide.state} · {formatNaira(selectedGuide.dailyRate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedGuide(null)}
                  aria-label="Close request modal"
                  className="rounded-md p-1 text-tafera-text-muted hover:bg-tafera-card hover:text-tafera-text"
                >
                  ✕
                </button>
              </div>

              {requestError && (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-tafera-text"
                >
                  {requestError}
                </div>
              )}

              <form onSubmit={handleSubmitRequest} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="req-city" className="mb-1 block text-xs font-semibold text-tafera-text">
                      City
                    </label>
                    <input
                      id="req-city"
                      type="text"
                      required
                      value={requestForm.city}
                      onChange={(e) => setRequestForm((f) => ({ ...f, city: e.target.value }))}
                      placeholder="e.g., Calabar"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="req-state" className="mb-1 block text-xs font-semibold text-tafera-text">
                      State
                    </label>
                    <input
                      id="req-state"
                      type="text"
                      required
                      value={requestForm.state}
                      onChange={(e) => setRequestForm((f) => ({ ...f, state: e.target.value }))}
                      placeholder="e.g., Cross River"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="req-start" className="mb-1 block text-xs font-semibold text-tafera-text">
                      Start date
                    </label>
                    <input
                      id="req-start"
                      type="date"
                      required
                      value={requestForm.startDate}
                      onChange={(e) => setRequestForm((f) => ({ ...f, startDate: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="req-end" className="mb-1 block text-xs font-semibold text-tafera-text">
                      End date
                    </label>
                    <input
                      id="req-end"
                      type="date"
                      required
                      min={requestForm.startDate || undefined}
                      value={requestForm.endDate}
                      onChange={(e) => setRequestForm((f) => ({ ...f, endDate: e.target.value }))}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="req-group-size" className="mb-1 block text-xs font-semibold text-tafera-text">
                    Group size
                  </label>
                  <input
                    id="req-group-size"
                    type="number"
                    min="1"
                    max="50"
                    required
                    value={requestForm.groupSize}
                    onChange={(e) => setRequestForm((f) => ({ ...f, groupSize: e.target.value }))}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="req-notes" className="mb-1 block text-xs font-semibold text-tafera-text">
                    Trip notes & interests
                  </label>
                  <textarea
                    id="req-notes"
                    rows="3"
                    maxLength="1500"
                    value={requestForm.notes}
                    onChange={(e) => setRequestForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder="Share places you'd like to explore, pickup preferences, or timing..."
                    className={inputClass}
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSelectedGuide(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={submittingRequest}>
                    {submittingRequest ? 'Sending request...' : 'Send request'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
