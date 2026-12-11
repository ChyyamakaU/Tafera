import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedGuideBadge } from '../components/common/VerifiedBadge'
import { useAuth } from '../contexts/AuthContext'
import { getErrorMessage } from '../services/errors'
import {
  fetchMyTourGuide,
  fetchTourGuides,
  requestTourGuide,
} from '../services/tourGuides'
import {
  NIGERIAN_STATES,
  getCapitalForState,
  getStateCapitalMismatch,
  normalizeStateName,
  resolveCityOnStateChange,
} from '../constants/nigeriaStates'

const inputClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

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
    const canonicalState = normalizeStateName(guide.state) || guide.state || ''
    setRequestForm({
      city: guide.city || getCapitalForState(canonicalState) || '',
      state: canonicalState,
      startDate: '',
      endDate: '',
      groupSize: '2',
      notes: '',
    })
  }

  const handleSubmitRequest = async (event) => {
    event.preventDefault()
    if (!selectedGuide) return
    setRequestError(null)

    const canonicalState = normalizeStateName(requestForm.state)
    if (!canonicalState) {
      setRequestError('Select a valid Nigerian state or Federal Capital Territory.')
      return
    }
    const mismatch = getStateCapitalMismatch(canonicalState, requestForm.city)
    if (mismatch) {
      setRequestError(mismatch.message)
      return
    }

    setSubmittingRequest(true)
    try {
      await requestTourGuide(selectedGuide.id, {
        city: requestForm.city.trim(),
        state: canonicalState,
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
    <main className="min-h-screen bg-[#FAF8F3] py-12 sm:py-16">
      <div className="app-container">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Verified local experts
            </p>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl lg:text-5xl">
              Tour Guides
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Connect with NIN- and selfie-verified local guides across Nigeria — from Lagos
              and Abuja to Calabar (Cross River), Bauchi, and Osun State.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {!authLoading &&
              (canInteract ? (
                <Link to="/my-tour-guide">
                  <Button
                    variant="accent"
                    className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                  >
                    {ctaLabel}
                  </Button>
                </Link>
              ) : !isAuthenticated ? (
                <Link to="/login">
                  <Button
                    variant="outline"
                    className="border-[#E8E4DA] bg-white px-6 py-2.5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  >
                    Sign in to become a guide
                  </Button>
                </Link>
              ) : null)}
          </div>
        </header>

        {!authLoading && isAuthenticated && !isEmailVerified && (
          <div className="mb-6 rounded-2xl border border-[#D99B16]/30 bg-[#FDF3DC] px-4 py-3.5 text-sm text-[#8A5A00]">
            Verify your email to request a tour guide or apply to become one.{' '}
            <Link to="/verify-email" className="font-semibold text-[#14362B] underline hover:text-[#F26744]">
              Verify email
            </Link>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm text-[#14362B]"
          >
            <span>{notice}</span>
            <Link to="/my-tour-guide" className="font-semibold text-[#14362B] underline hover:text-[#F26744]">
              Track your requests →
            </Link>
          </div>
        )}

        <form
          onSubmit={handleFilterSubmit}
          aria-label="Filter tour guides"
          className="mb-10 grid grid-cols-1 gap-3.5 rounded-2xl border border-[#E8E4DA] bg-white p-5 shadow-sm sm:grid-cols-2 sm:p-6 lg:grid-cols-4"
        >
          <div>
            <label htmlFor="guide-search" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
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
            <label htmlFor="guide-state" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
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
                <option key={st} value={st} className="bg-white text-[#14362B]">
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="guide-city" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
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
            <Button
              type="submit"
              variant="accent"
              className="flex-1 bg-[#F26744] py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
            >
              Filter guides
            </Button>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                onClick={handleClearFilters}
                className="border-[#E8E4DA] bg-white py-2.5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                Reset
              </Button>
            )}
          </div>
        </form>

        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={loadGuides}
              className="font-semibold text-[#14362B] underline hover:text-[#F26744]"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div
            className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3"
            aria-label="Loading verified tour guides"
            aria-busy="true"
          >
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-64 animate-pulse rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-full bg-[#E1EFE6]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-2/3 rounded bg-[#E5DFD2]" />
                    <div className="h-3 w-1/2 rounded bg-[#ECE7DC]" />
                  </div>
                </div>
                <div className="mt-5 space-y-2.5">
                  <div className="h-3 w-full rounded bg-[#ECE7DC]" />
                  <div className="h-3 w-5/6 rounded bg-[#ECE7DC]" />
                </div>
              </div>
            ))}
          </div>
        ) : guides.length === 0 ? (
          <section className="mx-auto max-w-2xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-16 text-center shadow-sm">
            <span
              aria-hidden="true"
              className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] text-[#F5C761] shadow-sm"
            >
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="9" />
                <polygon
                  points="15.5,8.5 13.5,13.5 8.5,15.5 10.5,10.5"
                  fill="currentColor"
                  stroke="none"
                />
              </svg>
            </span>
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              No verified tour guides match your search yet
            </h2>
            <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#4A5550]">
              {hasActiveFilters
                ? 'Try clearing your state or city filter to see verified local guides across Nigeria.'
                : 'Know your city inside out? Apply to become a verified Tafera tour guide in Lagos, Abuja, Cross River, Bauchi, or Osun.'}
            </p>
            {canInteract && (
              <Link to="/my-tour-guide" className="mt-6 inline-block">
                <Button
                  variant="accent"
                  className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  {ctaLabel}
                </Button>
              </Link>
            )}
          </section>
        ) : (
          <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {guides.map((guide) => {
              const name = guide.user?.fullName || 'Tafera Guide'
              const isOwnProfile = Boolean(user?.id && guide.userId === user.id)

              return (
                <li
                  key={guide.id}
                  className="flex flex-col rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#14362B]/30 hover:shadow-md"
                >
                  <div className="flex items-start gap-3.5">
                    {guide.user?.profileImage ? (
                      <img
                        src={guide.user.profileImage}
                        alt={name}
                        className="h-12 w-12 shrink-0 rounded-full border border-[#E8E4DA] object-cover"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#E8E4DA] bg-[#E1EFE6] font-heading text-base font-semibold text-[#14362B]"
                      >
                        {guideInitial(guide.user)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate font-heading text-xl font-semibold tracking-tight text-[#14362B]">
                          {name}
                        </h2>
                        <VerifiedGuideBadge compact />
                      </div>
                      <p className="mt-0.5 text-sm text-[#4A5550]">
                        {guide.city}, {guide.state}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[#14362B]">
                        {formatNaira(guide.dailyRate)}
                        {guide.yearsExperience > 0
                          ? ` · ${guide.yearsExperience} ${guide.yearsExperience === 1 ? 'yr' : 'yrs'} experience`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 line-clamp-3 text-sm leading-relaxed text-[#4A5550]">
                    {guide.bio}
                  </p>

                  {guide.specialties?.length > 0 && (
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {guide.specialties.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold text-[#14362B]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {guide.languages?.length > 0 && (
                    <p className="mt-3.5 text-xs text-[#4A5550]">
                      <span className="font-semibold text-[#14362B]">Languages:</span>{' '}
                      {guide.languages.join(', ')}
                    </p>
                  )}

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#E8E4DA] pt-4">
                    {guide.user?.id ? (
                      <Link
                        to={`/users/${guide.user.id}`}
                        className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                      >
                        View profile
                      </Link>
                    ) : (
                      <span />
                    )}

                    {isOwnProfile ? (
                      <Link to="/my-tour-guide">
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                        >
                          Manage Guide Profile
                        </Button>
                      </Link>
                    ) : canInteract ? (
                      <Button
                        size="sm"
                        variant="accent"
                        onClick={() => openRequestModal(guide)}
                        className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                      >
                        Request Guide
                      </Button>
                    ) : !isAuthenticated ? (
                      <Link
                        to="/login"
                        className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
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
            className="mt-10 flex items-center justify-between border-t border-[#E8E4DA] pt-6"
          >
            <Button
              size="sm"
              variant="outline"
              disabled={!pagination.hasPreviousPage || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              Previous
            </Button>
            <span className="text-sm font-medium text-[#4A5550]">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={!pagination.hasNextPage || loading}
              onClick={() => setPage((p) => p + 1)}
              className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/55 p-4 backdrop-blur-sm"
          >
            <div className="w-full max-w-lg rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-xl sm:p-7">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="request-guide-title"
                    className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]"
                  >
                    Request {selectedGuide.user?.fullName || 'Tour Guide'}
                  </h2>
                  <p className="mt-1 text-sm text-[#4A5550]">
                    {selectedGuide.city}, {selectedGuide.state} · {formatNaira(selectedGuide.dailyRate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedGuide(null)}
                  aria-label="Close request modal"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#4A5550] transition-colors hover:bg-[#FAF8F3] hover:text-[#14362B]"
                >
                  ✕
                </button>
              </div>

              {requestError && (
                <div
                  role="alert"
                  className="mt-4 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
                >
                  {requestError}
                </div>
              )}

              <form onSubmit={handleSubmitRequest} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="req-state" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
                      State
                    </label>
                    <select
                      id="req-state"
                      required
                      value={requestForm.state}
                      onChange={(e) => {
                        const nextState = e.target.value
                        setRequestError(null)
                        setRequestForm((f) => ({
                          ...f,
                          state: nextState,
                          city: resolveCityOnStateChange(f.state, nextState, f.city),
                        }))
                      }}
                      className={inputClass}
                    >
                      <option value="" className="bg-white text-[#14362B]">
                        Select a Nigerian state
                      </option>
                      {requestForm.state && !normalizeStateName(requestForm.state) && (
                        <option value={requestForm.state} className="bg-white text-[#B83B1D]">
                          {requestForm.state} (legacy — select a valid Nigerian state)
                        </option>
                      )}
                      {NIGERIAN_STATES.map((st) => (
                        <option key={st} value={st} className="bg-white text-[#14362B]">
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="req-capital" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
                      State capital
                    </label>
                    <input
                      id="req-capital"
                      type="text"
                      readOnly
                      value={getCapitalForState(requestForm.state) || ''}
                      placeholder="Select a state first"
                      className="w-full rounded-xl border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#4A5550] cursor-not-allowed focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-[#4A5550]">
                      Automatically matched to the selected state
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="req-city" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
                      City
                    </label>
                    <input
                      id="req-city"
                      type="text"
                      required
                      value={requestForm.city}
                      onChange={(e) => {
                        setRequestError(null)
                        setRequestForm((f) => ({ ...f, city: e.target.value }))
                      }}
                      placeholder="e.g., Calabar"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div>
                    <label htmlFor="req-start" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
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
                    <label htmlFor="req-end" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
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
                  <label htmlFor="req-group-size" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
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
                  <label htmlFor="req-notes" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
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

                <div className="flex flex-wrap justify-end gap-2.5 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSelectedGuide(null)}
                    className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="accent"
                    disabled={submittingRequest}
                    className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                  >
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
