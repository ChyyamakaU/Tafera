import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchPublicTrips } from '../../services/trips'
import { formatTripBudget } from '../../utils/tripFormatting'

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

function parseDateOnly(value) {
  if (typeof value !== 'string') return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { year, month, day }
}

function formatTripDateRange(startDate, endDate) {
  const start = parseDateOnly(startDate)
  const end = parseDateOnly(endDate)

  if (start && end) {
    const startMonth = SHORT_MONTHS[start.month - 1]
    const endMonth = SHORT_MONTHS[end.month - 1]
    if (
      start.year === end.year &&
      start.month === end.month &&
      start.day === end.day
    ) {
      return `${start.day} ${startMonth} ${start.year}`
    }
    if (start.year === end.year && start.month === end.month) {
      return `${start.day}–${end.day} ${startMonth} ${start.year}`
    }
    if (start.year === end.year) {
      return `${start.day} ${startMonth} – ${end.day} ${endMonth} ${start.year}`
    }
    return `${start.day} ${startMonth} ${start.year} – ${end.day} ${endMonth} ${end.year}`
  }

  if (start) {
    return `${start.day} ${SHORT_MONTHS[start.month - 1]} ${start.year}`
  }
  if (startDate && endDate) {
    return `${startDate} to ${endDate}`
  }
  return startDate || endDate || 'Dates TBA'
}

function getInitial(name) {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  return trimmed ? trimmed.charAt(0).toUpperCase() : 'T'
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

export default function UpcomingTrips() {
  const [trips, setTrips] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadTrips = useCallback(async (isCancelled = () => false) => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchPublicTrips({ limit: 6 })
      if (isCancelled()) return
      setTrips(Array.isArray(data?.trips) ? data.trips : [])
    } catch (err) {
      if (isCancelled()) return
      setError(err?.message || 'Unable to load upcoming trips right now.')
    } finally {
      if (!isCancelled()) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    loadTrips(() => cancelled)
    return () => {
      cancelled = true
    }
  }, [loadTrips])

  return (
    <section
      className="border-t border-[#E8E4DA] bg-[#FAF8F3] py-20 sm:py-24 transition-colors"
      aria-labelledby="trips-you-can-join-heading"
    >
      <div className="app-container">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4 sm:mb-12">
          <div>
            <p className="mb-3 inline-block rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Open itineraries
            </p>
            <h2
              id="trips-you-can-join-heading"
              className="font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl"
            >
              Trips You Can Join
            </h2>
          </div>
          <Link
            to="/group-travel"
            className="inline-flex items-center gap-2 rounded-full border border-[#E8E4DA] bg-white px-5 py-2.5 text-sm font-medium text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
          >
            View all →
          </Link>
        </div>

        {loading ? (
          <div
            className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3"
            aria-label="Loading upcoming trips"
            aria-busy="true"
          >
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm"
              >
                <div className="h-52 animate-pulse bg-[#ECE7DC]" />
                <div className="space-y-3 p-6">
                  <div className="h-4 w-1/3 animate-pulse rounded-full bg-[#ECE7DC]" />
                  <div className="h-6 w-4/5 animate-pulse rounded bg-[#E5DFD2]" />
                  <div className="flex items-center gap-2.5 pt-1">
                    <div className="h-7 w-7 animate-pulse rounded-full bg-[#E1EFE6]" />
                    <div className="h-4 w-2/5 animate-pulse rounded bg-[#ECE7DC]" />
                  </div>
                  <div className="pt-4">
                    <div className="h-10 w-full animate-pulse rounded-full bg-[#F4F0E8]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : error || trips.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-12 text-center shadow-sm">
            <span
              aria-hidden="true"
              className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] text-[#F5C761] shadow-sm"
            >
              <CompassIcon className="h-6 w-6" />
            </span>
            <p
              role={error ? 'alert' : undefined}
              className="mx-auto max-w-md text-sm leading-relaxed text-[#4A5550] sm:text-base"
            >
              {error || 'No upcoming trips available right now.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {error && (
                <button
                  type="button"
                  onClick={() => loadTrips()}
                  className="inline-flex items-center justify-center rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-5 py-2.5 text-sm font-medium text-[#14362B] transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Try again
                </button>
              )}
              <Link
                to="/group-travel"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#F26744] px-6 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-[#DF5633]"
              >
                Browse all trips →
              </Link>
            </div>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
            {trips.map((trip, index) => {
              const coverImage =
                trip.stops?.[0]?.destination?.coverImage ||
                trip.coverImage ||
                null
              const creatorName = trip.creator?.fullName || 'Tafera organiser'
              const isVerifiedOrganiser = Boolean(
                trip.creator?.isIdentityVerified || trip.creator?.emailVerified,
              )
              const hasLimitedSpaces =
                trip.spotsRemaining !== null &&
                trip.spotsRemaining !== undefined
              const spacesLabel = !hasLimitedSpaces
                ? 'Unlimited spaces'
                : trip.spotsRemaining === 1
                  ? '1 space remaining'
                  : `${trip.spotsRemaining} spaces remaining`
              const compactBudget = formatTripBudget(
                trip.estimatedBudget,
                trip.budgetCurrency,
                { compact: true },
              )

              return (
                <li
                  key={trip.id}
                  className="group flex flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#14362B]/20 hover:shadow-md"
                >
                  <Link
                    to={`/trips/${trip.id}`}
                    className="flex h-full flex-col"
                  >
                    <div className="relative h-52 overflow-hidden bg-[#14362B]">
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
                          aria-hidden="true"
                          className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${
                            index % 2 === 0
                              ? 'from-[#14362B] via-[#215241] to-[#6E9883]'
                              : 'from-[#14362B] via-[#7A4435] to-[#DF6B4B]'
                          }`}
                        >
                          <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-white/12 text-[#FAF8F3]/90 ring-1 ring-white/25 transition-transform duration-500 group-hover:scale-105">
                            <CompassIcon className="h-7 w-7" />
                          </span>
                        </div>
                      )}

                      <span className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-[#FAF8F3]/95 px-3 py-1 text-xs font-semibold text-[#14362B] shadow-sm backdrop-blur-sm">
                        {hasLimitedSpaces && (
                          <span
                            aria-hidden="true"
                            className="h-1.5 w-1.5 rounded-full bg-[#F26744]"
                          />
                        )}
                        <span className={hasLimitedSpaces ? 'text-[#C84A2A]' : 'text-[#14362B]'}>
                          {spacesLabel}
                        </span>
                      </span>
                    </div>

                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#4A5550]">
                        <span className="inline-flex items-center gap-2">
                          <CalendarIcon className="h-4 w-4 shrink-0 text-[#F26744]" />
                          <span>{formatTripDateRange(trip.startDate, trip.endDate)}</span>
                        </span>
                        {compactBudget && (
                          <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-xs font-semibold text-[#14362B]">
                            {compactBudget}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-2 line-clamp-2 font-heading text-xl font-semibold text-[#14362B] transition-colors group-hover:text-[#F26744]">
                        {trip.title}
                      </h3>

                      <div className="mt-4 flex flex-wrap items-center gap-2.5 text-sm text-[#4A5550]">
                        {trip.creator?.profileImage ? (
                          <img
                            src={trip.creator.profileImage}
                            alt=""
                            className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                            loading="lazy"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
                          >
                            {getInitial(creatorName)}
                          </span>
                        )}
                        <span>by {creatorName}</span>
                        {isVerifiedOrganiser && (
                          <span className="rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#14362B]">
                            Verified Organiser
                          </span>
                        )}
                      </div>

                      <div className="mt-auto pt-5">
                        <div className="border-t border-[#F0ECE3] pt-4">
                          <span className="flex w-full items-center justify-center gap-2 rounded-full bg-[#FAF8F3] px-4 py-2.5 text-sm font-semibold text-[#14362B] transition-colors group-hover:bg-[#F26744] group-hover:text-white">
                            View trip →
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
