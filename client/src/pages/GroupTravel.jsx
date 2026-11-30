import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import CitySafetyBanner from '../components/safety/CitySafetyBanner'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchPublicGroupTrips,
  leaveTrip,
  requestToJoinTrip,
} from '../services/trips'
import { getErrorMessage } from '../services/errors'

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

function TripCardSkeleton({ count = 4, label = 'Loading group trips' }) {
  return (
    <div
      className="grid grid-cols-1 gap-4 md:grid-cols-2"
      aria-label={label}
      aria-busy="true"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="rounded-xl border border-tafera-border bg-tafera-surface p-5 shadow-soft"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="h-5 w-2/3 animate-pulse rounded bg-tafera-border/70" />
            <div className="h-6 w-20 animate-pulse rounded-full bg-tafera-border/70" />
          </div>
          <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-tafera-border/60" />
          <div className="mt-4 space-y-2">
            <div className="h-3.5 w-full animate-pulse rounded bg-tafera-border/50" />
            <div className="h-3.5 w-4/5 animate-pulse rounded bg-tafera-border/50" />
          </div>
          <div className="mt-5 flex items-center gap-3">
            <div className="h-8 w-8 animate-pulse rounded-full bg-tafera-border/60" />
            <div className="h-8 w-28 animate-pulse rounded-md bg-tafera-border/70" />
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
      <main className="app-container py-12">
        <TripCardSkeleton count={4} label="Loading group trips" />
      </main>
    )
  }

  return (
    <main className="bg-tafera-bg py-8 sm:py-12">
      <div className="app-container">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
              Community group travel
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-tafera-text sm:text-4xl">
              Group Trips
            </h1>
            <p className="mt-2.5 text-sm text-tafera-text-muted sm:text-base">
              Discover open group trips organized by Tafera travellers — from Obudu Mountain
              Resort and Yankari Game Reserve to Erin Ijesha Waterfalls.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canJoinTrips ? (
              <Link to="/my-group-trips">
                <Button>Organise a group trip</Button>
              </Link>
            ) : !isAuthenticated ? (
              <Link to="/login">
                <Button variant="outline">Sign in to join or organise</Button>
              </Link>
            ) : null}
          </div>
        </header>

        {!isAuthenticated && (
          <div className="mb-6 rounded-xl border border-tafera-border bg-tafera-surface p-4 text-sm text-tafera-text-muted">
            Sign in to request a place on a community group trip or organise your own.{' '}
            <Link to="/login" className="font-semibold text-tafera-primary hover:underline">
              Sign in
            </Link>
          </div>
        )}
        {isAuthenticated && !isEmailVerified && (
          <div className="mb-6 rounded-xl border border-tafera-border bg-tafera-surface p-4 text-sm text-tafera-text-muted">
            Verify your email to request a spot or organise group trips.{' '}
            <Link to="/verify-email" className="font-semibold text-tafera-primary hover:underline">
              Verify email
            </Link>
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-tafera-text"
          >
            <span>{error}</span>
            <button
              type="button"
              className="font-semibold text-tafera-primary underline"
              onClick={() => loadDiscoverTrips(discoverPage)}
            >
              Retry
            </button>
          </div>
        )}

        <section ref={discoverSectionRef} className="scroll-mt-24">
          <CitySafetyBanner className="mb-6" />
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-heading text-xl font-bold text-tafera-text">
              Open community trips
            </h2>
            {showPagination && (
              <p className="text-sm text-tafera-text-muted">
                {totalPages ? `Page ${currentPage} of ${totalPages}` : `Page ${currentPage}`}
              </p>
            )}
          </div>

          {discoverError && (
            <div
              role="alert"
              className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-tafera-text"
            >
              <span>{discoverError}</span>
              <button
                type="button"
                className="font-semibold text-tafera-primary underline"
                onClick={() => loadDiscoverTrips(discoverPage)}
              >
                Retry
              </button>
            </div>
          )}

          {discoverLoading ? (
            <TripCardSkeleton count={4} label="Loading group trips" />
          ) : discoverTrips.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-14 text-center">
              <p className="text-base font-heading font-bold text-tafera-text">
                {showPagination
                  ? 'No published group trips appear on this page.'
                  : 'No open group trips are available right now.'}
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm text-tafera-text-muted">
                {showPagination
                  ? 'Use the pagination controls below to browse other pages.'
                  : 'Start a community trip to Obudu Mountain Resort, Yankari Game Reserve, or Erin Ijesha Waterfalls.'}
              </p>
              {canJoinTrips && !showPagination && (
                <Link to="/my-group-trips" className="mt-5 inline-block">
                  <Button>Go to My Group Trips</Button>
                </Link>
              )}
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {discoverTrips.map((trip) => {
                const ownTrip = Boolean(trip.isOrganizer || (user?.id && trip.creator?.id === user.id))
                const participation = participations[trip.id] ?? trip.myParticipation ?? null
                const activeParticipation =
                  participation && ['pending', 'approved'].includes(participation.status)
                const creatorName = trip.creator?.fullName || 'Tafera traveller'
                const destinations = trip.destinations || []

                return (
                  <li
                    key={trip.id}
                    className="flex flex-col rounded-xl border border-tafera-border bg-tafera-card p-5 shadow-soft transition-colors hover:border-tafera-primary/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-heading text-lg font-bold text-tafera-text">
                        <Link
                          to={`/trips/${trip.id}`}
                          className="transition-colors hover:text-tafera-primary hover:underline"
                        >
                          {trip.title}
                        </Link>
                      </h3>
                      <span className="shrink-0 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold capitalize text-emerald-700 dark:text-emerald-300">
                        {trip.status}
                      </span>
                    </div>

                    {destinations.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {destinations.map((dest) => (
                          <span
                            key={dest.id || dest.name}
                            className="inline-flex items-center rounded-full bg-tafera-primary/10 px-2.5 py-0.5 text-xs font-medium text-tafera-primary"
                          >
                            {dest.name}
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="mt-2 text-sm text-tafera-text-muted">
                      {trip.startDate} – {trip.endDate}
                    </p>

                    {trip.description && (
                      <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-tafera-text-muted">
                        {trip.description}
                      </p>
                    )}

                    <div className="mt-4 flex items-center gap-2.5">
                      {trip.creator?.profileImage ? (
                        <img
                          src={trip.creator.profileImage}
                          alt={creatorName}
                          className="h-8 w-8 rounded-full border border-tafera-border object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-tafera-primary/10 text-xs font-bold text-tafera-primary"
                        >
                          {organizerInitial(trip.creator)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-tafera-text-muted">
                          <span className="truncate">
                            Organised by{' '}
                            {trip.creator?.id ? (
                              <Link
                                to={`/users/${trip.creator.id}`}
                                className="font-semibold text-tafera-text hover:text-tafera-primary"
                              >
                                {creatorName}
                              </Link>
                            ) : (
                              <span className="font-semibold text-tafera-text">{creatorName}</span>
                            )}
                          </span>
                          <VerifiedBadges user={trip.creator} compact />
                        </div>
                        <p className="text-xs font-medium text-tafera-text">
                          {trip.maxParticipants === null
                            ? 'Unlimited places'
                            : `${trip.spotsRemaining} ${trip.spotsRemaining === 1 ? 'place' : 'places'} remaining`}
                          {typeof trip.approvedCount === 'number' && trip.approvedCount > 0
                            ? ` · ${trip.approvedCount} going`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-3 border-t border-tafera-border/60 pt-4">
                      <Link
                        to={`/trips/${trip.id}`}
                        className="text-sm font-semibold text-tafera-primary hover:underline"
                      >
                        Trip details
                      </Link>
                      <div className="flex flex-wrap items-center gap-2">
                        {ownTrip ? (
                          <>
                            <span className="text-xs font-medium text-tafera-text-muted">Your trip</span>
                            <Link to="/my-group-trips">
                              <Button size="sm" variant="outline">Manage in My Group Trips</Button>
                            </Link>
                          </>
                        ) : canJoinTrips ? (
                          activeParticipation ? (
                            <>
                              <span className="text-xs font-medium text-tafera-text-muted">
                                {statusLabel(participation.status)}
                              </span>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={actionLoading === trip.id}
                                onClick={() => handleJoinOrLeave(trip)}
                              >
                                {actionLoading === trip.id ? 'Updating...' : 'Leave trip'}
                              </Button>
                            </>
                          ) : (
                            <>
                              {participation && (
                                <span className="text-xs text-tafera-text-muted">
                                  {statusLabel(participation.status)}
                                </span>
                              )}
                              <Button
                                size="sm"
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
                            className="text-xs font-semibold text-tafera-primary hover:underline"
                          >
                            Sign in to join
                          </Link>
                        ) : null}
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
              className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-tafera-border pt-6"
            >
              <Button
                variant="outline"
                size="sm"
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
                        className="px-2 text-sm text-tafera-text-muted"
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
                        className={`min-h-8 min-w-8 rounded-md border px-2.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-tafera-primary disabled:pointer-events-none disabled:opacity-50 ${
                          item === currentPage
                            ? 'border-tafera-primary bg-tafera-surface text-tafera-primary'
                            : 'border-tafera-border bg-tafera-bg text-tafera-text hover:bg-tafera-surface hover:text-tafera-primary'
                        }`}
                      >
                        {item}
                      </button>
                    ),
                  )}
                </div>
              ) : (
                <span className="text-sm text-tafera-text-muted">Page {currentPage}</span>
              )}

              <Button
                variant="outline"
                size="sm"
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
