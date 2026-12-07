import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import TripForm from '../components/trips/TripForm'
import { useAuth } from '../contexts/AuthContext'
import { createTrip, fetchMyTrips } from '../services/trips'
import { getErrorMessage } from '../services/errors'

const dateRange = (trip) => `${trip.startDate} – ${trip.endDate}`

const tripStatusPillClass = (status) => {
  if (status === 'published' || status === 'completed') {
    return 'bg-[#E1EFE6] text-[#14362B]'
  }
  if (status === 'cancelled') {
    return 'bg-[#FDECE8] text-[#B83B1D]'
  }
  return 'bg-[#FDF3DC] text-[#8A5A00]'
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

export default function Trips() {
  const { isAuthenticated, isEmailVerified, isLoading: authLoading } = useAuth()
  const [trips, setTrips] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [error, setError] = useState(null)

  const loadTrips = useCallback(async (requestedPage = 1, append = false) => {
    if (!isAuthenticated) {
      setTrips([])
      setLoading(false)
      return
    }
    if (append) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      const result = await fetchMyTrips({ page: requestedPage, limit: 20 })
      const personalTrips = (result.trips || []).filter((trip) => trip.tripType === 'personal')
      setTrips((current) => append ? [...current, ...personalTrips] : personalTrips)
      setPagination(result.pagination)
      setPage(requestedPage)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
      setLoadingMore(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    if (!authLoading) loadTrips()
  }, [authLoading, loadTrips])

  const submitTrip = async (input) => {
    setSaving(true)
    setError(null)
    try {
      const trip = await createTrip({ ...input, tripType: 'personal' })
      setTrips((current) => [trip, ...current])
      setShowCreate(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (authLoading || loading) {
    return (
      <main className="min-h-svh bg-[#FAF8F3] py-12 sm:py-16">
        <div className="app-container" aria-label="Loading trips" aria-busy="true">
          <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm"
              >
                <div className="h-44 animate-pulse bg-[#ECE7DC]" />
                <div className="space-y-3 p-6">
                  <div className="h-4 w-1/3 animate-pulse rounded-full bg-[#E1EFE6]" />
                  <div className="h-6 w-3/4 animate-pulse rounded bg-[#E5DFD2]" />
                  <div className="h-3.5 w-1/2 animate-pulse rounded bg-[#ECE7DC]" />
                </div>
              </div>
            ))}
          </div>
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
              Personal itineraries
            </p>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl lg:text-5xl">
              My trips
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Plan personal journeys and manage their itineraries.
            </p>
          </div>
          {isAuthenticated && isEmailVerified && (
            <Button
              variant={showCreate ? 'outline' : 'accent'}
              className={
                showCreate
                  ? 'border-[#E8E4DA] bg-white px-6 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                  : 'bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]'
              }
              onClick={() => setShowCreate((value) => !value)}
            >
              {showCreate ? 'Close form' : 'Create personal trip'}
            </Button>
          )}
        </header>

        {!isAuthenticated && (
          <div className="mx-auto max-w-xl rounded-3xl border border-[#E8E4DA] bg-white p-8 text-center shadow-sm">
            <p className="text-base text-[#14362B]">Sign in to view and manage your trips.</p>
            <Link to="/login" className="mt-5 inline-block">
              <Button variant="accent" className="bg-[#F26744] px-7 text-white shadow-sm hover:bg-[#DF5633]">
                Sign in
              </Button>
            </Link>
          </div>
        )}
        {isAuthenticated && !isEmailVerified && (
          <p className="mb-6 rounded-2xl border border-[#E8E4DA] bg-white px-5 py-4 text-sm text-[#4A5550] shadow-sm">
            Verify your email to create or change trips.{' '}
            <Link className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline" to="/verify-email">
              Verify email
            </Link>
          </p>
        )}
        {error && (
          <div role="alert" className="mb-6 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-5 py-3.5 text-sm text-[#B83B1D]">
            {error}
          </div>
        )}
        {showCreate && isAuthenticated && (
          <section className="mx-auto mb-10 max-w-2xl rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6 border-b border-[#E8E4DA] pb-4">
              <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 font-nav text-[11px] font-semibold uppercase tracking-widest text-[#14362B]">
                New itinerary
              </span>
              <h2 className="mt-3 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
                Create personal trip
              </h2>
            </div>
            <TripForm tripType="personal" busy={saving} onSubmit={submitTrip} onCancel={() => setShowCreate(false)} />
          </section>
        )}

        {isAuthenticated && !error && trips.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-16 text-center shadow-sm">
            <span
              aria-hidden="true"
              className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] text-[#F5C761] shadow-sm"
            >
              <CompassIcon className="h-6 w-6" />
            </span>
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              No personal trips yet
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Create a trip to start planning your next journey.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip, index) => {
              const coverImage =
                trip.stops?.[0]?.destination?.coverImage ||
                trip.coverImage ||
                null

              return (
                <article
                  key={trip.id}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#14362B]/20 hover:shadow-md"
                >
                  <Link to={`/trips/${trip.id}`} className="relative block h-44 overflow-hidden bg-[#14362B]">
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
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#14362B]/40 to-transparent"
                        />
                      </>
                    ) : (
                      <div
                        aria-hidden="true"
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
                    <span
                      className={`absolute right-4 top-4 rounded-full px-3 py-1 text-xs font-semibold capitalize shadow-sm ${tripStatusPillClass(trip.status)}`}
                    >
                      {trip.status}
                    </span>
                  </Link>

                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-center gap-2 text-xs font-medium text-[#4A5550]">
                      <CalendarIcon className="h-4 w-4 shrink-0 text-[#F26744]" />
                      <span>{dateRange(trip)}</span>
                    </div>
                    <h2 className="mt-2.5 font-heading text-xl font-semibold tracking-tight text-[#14362B]">
                      <Link
                        className="text-[#14362B] transition-colors group-hover:text-[#F26744]"
                        to={`/trips/${trip.id}`}
                      >
                        {trip.title}
                      </Link>
                    </h2>
                    {trip.description && (
                      <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-[#4A5550]">
                        {trip.description}
                      </p>
                    )}
                    <div className="mt-auto pt-5">
                      <div className="border-t border-[#F0ECE3] pt-4">
                        <Link
                          to={`/trips/${trip.id}`}
                          className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FAF8F3] px-4 py-2.5 text-sm font-semibold text-[#14362B] transition-colors group-hover:bg-[#F26744] group-hover:text-white"
                        >
                          View itinerary and manage trip →
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
        {isAuthenticated && pagination?.hasNextPage && (
          <div className="mt-10 flex justify-center">
            <Button
              variant="outline"
              className="border-[#E8E4DA] bg-white px-6 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              disabled={loadingMore}
              onClick={() => loadTrips(page + 1, true)}
            >
              {loadingMore ? 'Loading...' : 'Load more trips'}
            </Button>
          </div>
        )}
      </div>
    </main>
  )
}
