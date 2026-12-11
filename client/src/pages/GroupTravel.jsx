import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import WishlistButton from '../components/common/WishlistButton'
import CitySafetyBanner from '../components/safety/CitySafetyBanner'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchPublicGroupTrips,
  leaveTrip,
  requestToJoinTrip,
} from '../services/trips'
import { getErrorMessage } from '../services/errors'
import { formatTripBudget } from '../utils/tripFormatting'

const DISCOVER_PAGE_SIZE = 12

const statusLabel = (status) => ({
  pending: 'Request pending',
  approved: 'You’re going',
  rejected: 'Request was declined',
  cancelled: 'You left this trip',
}[status] || '')

const organizerInitial = (creator) =>
  (creator?.fullName || creator?.username || 'T').slice(0, 1).toUpperCase()

const buildPageItems = (currentPage, totalPages) => {
  if (!totalPages || totalPages <= 1) return []
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1)
  }

  const pages = [1]
  const start = Math.max(2, currentPage - 1)
  const end = Math.min(totalPages - 1, currentPage + 1)

  if (start > 2) pages.push('ellipsis-start')
  for (let page = start; page <= end; page += 1) pages.push(page)
  if (end < totalPages - 1) pages.push('ellipsis-end')
  pages.push(totalPages)

  return pages
}

const participationPillClass = (status) => {
  if (status === 'approved') return 'bg-[#E1EFE6] text-[#14362B]'
  if (status === 'pending') return 'bg-[#FDF3DC] text-[#8A5A00]'
  return 'bg-[#FDECE8] text-[#B83B1D]'
}

function CompassIcon({ className = 'h-6 w-6' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <polygon
        points="15.5,8.5 13.5,13.5 8.5,15.5 10.5,10.5"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  )
}

function CalendarIcon({ className = 'h-4 w-4' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="18" rx="2.5" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  )
}

function TripCardSkeleton({ count = 4, label = 'Loading group trips' }) {
  return (
    <div
      className="grid grid-cols-1 gap-7 md:grid-cols-2"
      aria-label={label}
      aria-busy="true"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm"
        >
          <div className="h-44 animate-pulse bg-[#ECE7DC]" />
          <div className="space-y-3 p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="h-5 w-2/3 animate-pulse rounded bg-[#E5DFD2]" />
              <div className="h-6 w-20 animate-pulse rounded-full bg-[#E1EFE6]" />
            </div>
            <div className="h-4 w-1/2 animate-pulse rounded bg-[#ECE7DC]" />
            <div className="space-y-2 pt-1">
              <div className="h-3.5 w-full animate-pulse rounded bg-[#F4F0E8]" />
              <div className="h-3.5 w-4/5 animate-pulse rounded bg-[#F4F0E8]" />
            </div>
            <div className="flex items-center gap-3 pt-3">
              <div className="h-8 w-8 animate-pulse rounded-full bg-[#E1EFE6]" />
              <div className="h-8 w-28 animate-pulse rounded-full bg-[#ECE7DC]" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

export default function GroupTravel() {
  const { user, isAuthenticated, isEmailVerified, isLoading: authLoading } = useAuth()
  const [discoverTrips, setDiscoverTrips] = useState([])
  const [discoverPagination, setDiscoverPagination] = useState(null)
  const [discoverPage, setDiscoverPage] = useState(1)
  const [discoverLoading, setDiscoverLoading] = useState(true)
  const [discoverError, setDiscoverError] = useState(null)
  const [participations, setParticipations] = useState({})
  const [error, setError] = useState(null)
  const [actionLoading, setActionLoading] = useState(null)

  const discoverSectionRef = useRef(null)
  const discoverRequestId = useRef(0)
  const canJoinTrips = isAuthenticated && isEmailVerified

  const loadDiscoverTrips = useCallback(async (requestedPage = 1) => {
    const requestId = ++discoverRequestId.current
    setDiscoverLoading(true)
    setDiscoverError(null)
    try {
      const result = await fetchPublicGroupTrips({
        page: requestedPage,
        limit: DISCOVER_PAGE_SIZE,
      })
      if (requestId !== discoverRequestId.current) return

      const trips = result.trips || []
      setDiscoverTrips(trips)
      setDiscoverPagination(result.pagination || null)

      const nextParticipations = {}
      for (const trip of trips) {
        if (trip.myParticipation !== undefined) {
          nextParticipations[trip.id] = trip.myParticipation
        }
      }
      setParticipations((existing) => ({ ...existing, ...nextParticipations }))
    } catch (err) {
      if (requestId !== discoverRequestId.current) return
      setDiscoverError(getErrorMessage(err))
    } finally {
      if (requestId === discoverRequestId.current) {
        setDiscoverLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    if (!authLoading) loadDiscoverTrips(discoverPage)
  }, [authLoading, discoverPage, loadDiscoverTrips])

  const handlePageChange = (nextPage) => {
    const maxPage = discoverPagination?.totalPages
    const clampedPage = maxPage
      ? Math.min(Math.max(nextPage, 1), maxPage)
      : Math.max(nextPage, 1)

    if (clampedPage === discoverPage) return
    setDiscoverPage(clampedPage)
    if (typeof discoverSectionRef.current?.scrollIntoView === 'function') {
      discoverSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  const handleJoinOrLeave = async (trip) => {
    const current = participations[trip.id] ?? trip.myParticipation
    setActionLoading(trip.id)
    setError(null)
    try {
      const next = current && ['pending', 'approved'].includes(current.status)
        ? await leaveTrip(trip.id)
        : await requestToJoinTrip(trip.id)
      setParticipations((existing) => ({ ...existing, [trip.id]: next }))
      await loadDiscoverTrips(discoverPage)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setActionLoading(null)
    }
  }

  const currentPage = discoverPagination?.page ?? discoverPage
  const totalPages = discoverPagination?.totalPages ?? null
  const hasPreviousPage = Boolean(discoverPagination?.hasPreviousPage ?? currentPage > 1)
  const hasNextPage = Boolean(discoverPagination?.hasNextPage)
  const showPagination = Boolean(
    discoverPagination && (totalPages > 1 || hasPreviousPage || hasNextPage),
  )
  const pageItems = buildPageItems(currentPage, totalPages)

  if (authLoading) {
    return (
      <main className="min-h-svh bg-[#FAF8F3] py-12">
        <div className="app-container">
          <TripCardSkeleton count={4} label="Loading group trips" />
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-svh bg-[#FAF8F3] py-12 sm:py-16">
      <div className="app-container">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Community group travel
            </p>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl lg:text-5xl">
              Group Trips
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Discover open group trips organized by Tafera travellers — from Obudu Mountain
              Resort and Yankari Game Reserve to Erin Ijesha Waterfalls.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {canJoinTrips ? (
              <Link to="/my-group-trips">
                <Button
                  variant="accent"
                  className="bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Organise a group trip
                </Button>
              </Link>
            ) : !isAuthenticated ? (
              <Link to="/login">
                <Button
                  variant="outline"
                  className="border-[#E8E4DA] bg-white px-6 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Sign in to join or organise
                </Button>
              </Link>
            ) : null}
          </div>
        </header>

        {!isAuthenticated && (
          <div className="mb-6 rounded-2xl border border-[#E8E4DA] bg-white px-5 py-4 text-sm text-[#4A5550] shadow-sm">
            Sign in to request a place on a community group trip or organise your own.{' '}
            <Link to="/login" className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline">
              Sign in
            </Link>
          </div>
        )}
        {isAuthenticated && !isEmailVerified && (
          <div className="mb-6 rounded-2xl border border-[#E8E4DA] bg-white px-5 py-4 text-sm text-[#4A5550] shadow-sm">
            Verify your email to request a spot or organise group trips.{' '}
            <Link to="/verify-email" className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline">
              Verify email
            </Link>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-5 py-3.5 text-sm text-[#B83B1D]"
          >
            <span>{error}</span>
            <button
              type="button"
              className="font-semibold text-[#14362B] underline hover:text-[#F26744]"
              onClick={() => loadDiscoverTrips(discoverPage)}
            >
              Retry
            </button>
          </div>
        )}

        <section ref={discoverSectionRef} className="scroll-mt-24">
          <CitySafetyBanner className="mb-6" />
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              Open community trips
            </h2>
            {showPagination && (
              <p className="text-sm font-medium text-[#4A5550]">
                {totalPages ? `Page ${currentPage} of ${totalPages}` : `Page ${currentPage}`}
              </p>
            )}
          </div>

          {discoverError && (
            <div
              role="alert"
              className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-5 py-3.5 text-sm text-[#B83B1D]"
            >
              <span>{discoverError}</span>
              <button
                type="button"
                className="font-semibold text-[#14362B] underline hover:text-[#F26744]"
                onClick={() => loadDiscoverTrips(discoverPage)}
              >
                Retry
              </button>
            </div>
          )}

          {discoverLoading ? (
            <TripCardSkeleton count={4} label="Loading group trips" />
          ) : discoverTrips.length === 0 ? (
            <div className="mx-auto max-w-2xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-16 text-center shadow-sm">
              <span
                aria-hidden="true"
                className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] text-[#F5C761] shadow-sm"
              >
                <CompassIcon className="h-6 w-6" />
              </span>
              <p className="font-heading text-xl font-semibold tracking-tight text-[#14362B]">
                {showPagination
                  ? 'No published group trips appear on this page.'
                  : 'No open group trips are available right now.'}
              </p>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#4A5550]">
                {showPagination
                  ? 'Use the pagination controls below to browse other pages.'
                  : 'Start a community trip to Obudu Mountain Resort, Yankari Game Reserve, or Erin Ijesha Waterfalls.'}
              </p>
              {canJoinTrips && !showPagination && (
                <Link to="/my-group-trips" className="mt-6 inline-block">
                  <Button
                    variant="accent"
                    className="bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
                  >
                    Go to My Group Trips
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-7 md:grid-cols-2">
              {discoverTrips.map((trip, index) => {
                const ownTrip = Boolean(trip.isOrganizer || (user?.id && trip.creator?.id === user.id))
                const participation = participations[trip.id] ?? trip.myParticipation ?? null
                const activeParticipation =
                  participation && ['pending', 'approved'].includes(participation.status)
                const creatorName = trip.creator?.fullName || 'Tafera traveller'
                const destinations = trip.destinations || []
                const coverImage =
                  trip.stops?.[0]?.destination?.coverImage ||
                  trip.coverImage ||
                  destinations.find((d) => d.coverImage?.imageUrl)?.coverImage ||
                  null
                const hasLimitedSpaces =
                  trip.maxParticipants !== null && trip.maxParticipants !== undefined
                const compactBudget = formatTripBudget(
                  trip.estimatedBudget,
                  trip.budgetCurrency,
                  { compact: true },
                )

                return (
                  <li
                    key={trip.id}
                    className="group relative flex flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#14362B]/20 hover:shadow-md"
                  >
                    <div className="relative">
                      <Link
                        to={`/trips/${trip.id}`}
                        className="relative block h-44 overflow-hidden bg-[#14362B]"
                        tabIndex={-1}
                        aria-hidden="true"
                      >
                      {coverImage?.imageUrl ? (
                        <>
                          <img
                            src={coverImage.imageUrl}
                            alt={coverImage.altText || trip.title}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#14362B]/45 via-[#14362B]/15 to-transparent"
                          />
                        </>
                      ) : (
                        <div
                          className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${
                            index % 2 === 0
                              ? 'from-[#14362B] via-[#215241] to-[#6E9883]'
                              : 'from-[#14362B] via-[#7A4435] to-[#DF6B4B]'
                          }`}
                        >
                          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/12 text-[#FAF8F3]/90 ring-1 ring-white/25 transition-transform duration-500 group-hover:scale-105">
                            <CompassIcon className="h-6 w-6" />
                          </span>
                        </div>
                      )}
                      <span className="absolute left-4 top-4 rounded-full bg-[#E1EFE6] px-3 py-1 text-xs font-semibold capitalize text-[#14362B] shadow-sm">
                        {trip.status}
                      </span>
                      <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-[#FAF8F3]/95 px-3 py-1 text-xs font-semibold shadow-sm backdrop-blur-sm">
                        {hasLimitedSpaces && (
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-[#F26744]"
                          />
                        )}
                        <span className={hasLimitedSpaces ? 'text-[#C84A2A]' : 'text-[#14362B]'}>
                          {trip.maxParticipants === null
                            ? 'Unlimited places'
                            : `${trip.spotsRemaining} ${trip.spotsRemaining === 1 ? 'place' : 'places'} remaining`}
                        </span>
                      </span>
                      </Link>
                      <WishlistButton
                        itemType="trip"
                        itemId={trip.id}
                        itemName={trip.title}
                        variant="icon"
                        className="absolute bottom-3.5 right-3.5 z-10"
                      />
                    </div>

                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#4A5550]">
                        <span className="inline-flex items-center gap-2">
                          <CalendarIcon className="h-4 w-4 shrink-0 text-[#F26744]" />
                          <span>{trip.startDate} – {trip.endDate}</span>
                        </span>
                        {compactBudget && (
                          <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-xs font-semibold text-[#14362B]">
                            {compactBudget}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2 font-heading text-xl font-semibold tracking-tight text-[#14362B]">
                        <Link
                          to={`/trips/${trip.id}`}
                          className="text-[#14362B] transition-colors group-hover:text-[#F26744]"
                        >
                          {trip.title}
                        </Link>
                      </h3>

                      {destinations.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {destinations.map((dest) => (
                            <span
                              key={dest.id || dest.name}
                              className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold text-[#14362B]"
                            >
                              {dest.name}
                            </span>
                          ))}
                        </div>
                      )}

                      {trip.description && (
                        <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#4A5550]">
                          {trip.description}
                        </p>
                      )}

                      <div className="mt-5 flex items-center gap-2.5">
                        {trip.creator?.profileImage ? (
                          <img
                            src={trip.creator.profileImage}
                            alt={creatorName}
                            className="h-8 w-8 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
                          >
                            {organizerInitial(trip.creator)}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#4A5550]">
                            <span className="truncate">
                              Organised by{' '}
                              {trip.creator?.id ? (
                                <Link
                                  to={`/users/${trip.creator.id}`}
                                  className="font-semibold text-[#14362B] hover:text-[#F26744]"
                                >
                                  {creatorName}
                                </Link>
                              ) : (
                                <span className="font-semibold text-[#14362B]">{creatorName}</span>
                              )}
                            </span>
                            <VerifiedBadges user={trip.creator} compact />
                          </div>
                          {typeof trip.approvedCount === 'number' && trip.approvedCount > 0 && (
                            <p className="text-xs font-medium text-[#4A5550]">
                              {trip.approvedCount} going
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-[#F0ECE3] pt-4 mt-5">
                        <Link
                          to={`/trips/${trip.id}`}
                          className="rounded-full bg-[#FAF8F3] px-4 py-2 text-sm font-semibold text-[#14362B] transition-colors hover:bg-[#14362B] hover:text-white"
                        >
                          Trip details
                        </Link>
                        <div className="flex flex-wrap items-center gap-2">
                          {ownTrip ? (
                            <>
                              <span className="rounded-full bg-[#E1EFE6] px-3 py-1 text-xs font-semibold text-[#14362B]">
                                Your trip
                              </span>
                              <Link to="/my-group-trips">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                                >
                                  Manage in My Group Trips
                                </Button>
                              </Link>
                            </>
                          ) : canJoinTrips ? (
                            activeParticipation ? (
                              <>
                                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${participationPillClass(participation.status)}`}>
                                  {statusLabel(participation.status)}
                                </span>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                                  disabled={actionLoading === trip.id}
                                  onClick={() => handleJoinOrLeave(trip)}
                                >
                                  {actionLoading === trip.id ? 'Updating...' : 'Leave trip'}
                                </Button>
                              </>
                            ) : (
                              <>
                                {participation && (
                                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${participationPillClass(participation.status)}`}>
                                    {statusLabel(participation.status)}
                                  </span>
                                )}
                                <Button
                                  size="sm"
                                  variant="accent"
                                  className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                                  disabled={actionLoading === trip.id || trip.spotsRemaining === 0}
                                  onClick={() => handleJoinOrLeave(trip)}
                                >
                                  {actionLoading === trip.id
                                    ? 'Requesting...'
                                    : participation
                                      ? 'Request again'
                                      : 'Request to join'}
                                </Button>
                              </>
                            )
                          ) : !isAuthenticated ? (
                            <Link
                              to="/login"
                              className="rounded-full bg-[#F26744] px-4 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
                            >
                              Sign in to join
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}

          {showPagination && (
            <nav
              aria-label="Discover group trips pagination"
              className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[#E8E4DA] pt-6"
            >
              <Button
                variant="outline"
                size="sm"
                className="border-[#E8E4DA] bg-white px-5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                disabled={discoverLoading || !hasPreviousPage}
                onClick={() => handlePageChange(currentPage - 1)}
              >
                Previous
              </Button>

              {pageItems.length > 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {pageItems.map((item) =>
                    typeof item === 'string' ? (
                      <span
                        key={item}
                        aria-hidden="true"
                        className="px-2 text-sm text-[#4A5550]"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        aria-label={`Page ${item}`}
                        aria-current={item === currentPage ? 'page' : undefined}
                        disabled={discoverLoading}
                        onClick={() => handlePageChange(item)}
                        className={`min-h-9 min-w-9 rounded-full border px-3 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 disabled:pointer-events-none disabled:opacity-50 ${
                          item === currentPage
                            ? 'border-[#14362B] bg-[#14362B] text-white'
                            : 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#FAF8F3]'
                        }`}
                      >
                        {item}
                      </button>
                    ),
                  )}
                </div>
              ) : (
                <span className="text-sm font-medium text-[#4A5550]">Page {currentPage}</span>
              )}

              <Button
                variant="outline"
                size="sm"
                className="border-[#E8E4DA] bg-white px-5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                disabled={discoverLoading || !hasNextPage}
                onClick={() => handlePageChange(currentPage + 1)}
              >
                Next
              </Button>
            </nav>
          )}
        </section>
      </div>
    </main>
  )
}
