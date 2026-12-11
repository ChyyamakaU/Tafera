import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import { Button } from '../components/common/Button'
import WishlistButton from '../components/common/WishlistButton'
import { NIGERIAN_STATES } from '../constants/nigeriaStates'
import { useAuth } from '../contexts/AuthContext'
import { fetchDestinations } from '../services/destinations'
import { getBudgetTierMeta } from '../utils/destinationMetadata'

const PAGE_SIZE = 12

const formatDate = (value) => {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const destinationLocation = (destination) => {
  if (!destination) return ''
  if (destination.location) return destination.location
  if (destination.state) return `${destination.state}, ${destination.country}`
  return destination.country || ''
}

const creatorInitial = (creator) =>
  (creator?.fullName || creator?.username || 'T').slice(0, 1).toUpperCase()

export default function Destinations() {
  const { isAuthenticated } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const initialFilters = {
    q: searchParams.get('q') || '',
    country: searchParams.get('country') || '',
    state: searchParams.get('state') || '',
    sort: searchParams.get('sort') || 'featured',
  }

  const [destinations, setDestinations] = useState([])
  const [pagination, setPagination] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [page, setPage] = useState(1)
  const [form, setForm] = useState(initialFilters)
  const [filters, setFilters] = useState(initialFilters)
  const [refreshKey, setRefreshKey] = useState(0)

  const loadDestinations = useCallback(async (pageNumber, activeFilters) => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchDestinations({
        q: activeFilters.q,
        country: activeFilters.country,
        state: activeFilters.state,
        sort: activeFilters.sort || 'featured',
        page: pageNumber,
        limit: PAGE_SIZE,
      })
      setDestinations(data.destinations || [])
      setPagination(data.pagination || null)
    } catch (err) {
      setError(err.message || 'Failed to load destinations')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDestinations(page, filters)
  }, [loadDestinations, page, filters, refreshKey])

  const hasActiveFilters = Boolean(filters.q || filters.country || filters.state)

  const submitSearch = (event) => {
    event.preventDefault()
    const nextFilters = {
      q: form.q.trim(),
      country: form.country.trim(),
      state: form.state.trim(),
      sort: form.sort || 'featured',
    }
    const nextParams = new URLSearchParams()
    if (nextFilters.q) nextParams.set('q', nextFilters.q)
    if (nextFilters.country) nextParams.set('country', nextFilters.country)
    if (nextFilters.state) nextParams.set('state', nextFilters.state)
    if (nextFilters.sort && nextFilters.sort !== 'featured') {
      nextParams.set('sort', nextFilters.sort)
    }
    setSearchParams(nextParams, { replace: true })
    setPage(1)
    setFilters(nextFilters)
    setRefreshKey((key) => key + 1)
  }

  const clearFilters = () => {
    const reset = { q: '', country: '', state: '', sort: 'featured' }
    setForm(reset)
    setFilters(reset)
    setSearchParams({}, { replace: true })
    setPage(1)
    setRefreshKey((key) => key + 1)
  }

  const retry = () => {
    setRefreshKey((key) => key + 1)
  }

  return (
    <section className="bg-[#FAF8F3] py-12 sm:py-16">
      <div className="app-container">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-3xl">
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Community discovery
            </p>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl lg:text-5xl">
              Explore Destinations
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Discover real places shared by Tafera travellers — from Obudu Mountain Resort
              and Lekki Conservation Centre to Yankari Game Reserve and Idanre Hills.
            </p>
          </div>
          <div>
            {isAuthenticated ? (
              <Link to="/my-destinations">
                <Button
                  variant="accent"
                  className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Contribute a destination
                </Button>
              </Link>
            ) : (
              <Link to="/login">
                <Button
                  variant="outline"
                  className="border-[#E8E4DA] bg-white px-6 py-2.5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Sign in to contribute
                </Button>
              </Link>
            )}
          </div>
        </div>

        <form
          onSubmit={submitSearch}
          className="mb-10 grid gap-3.5 rounded-2xl border border-[#E8E4DA] bg-white p-5 shadow-sm sm:grid-cols-[1.4fr_0.9fr_1fr_0.9fr_auto] sm:items-end sm:p-6"
          aria-label="Search destinations"
        >
          <label className="block text-sm font-semibold text-[#14362B]">
            Destination or location
            <input
              type="search"
              value={form.q}
              onChange={(event) => setForm((current) => ({ ...current, q: event.target.value }))}
              placeholder="Obudu Mountain Resort, waterfalls, Yankari…"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 text-sm font-normal text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
            />
          </label>
          <label className="block text-sm font-semibold text-[#14362B]">
            Country
            <input
              type="text"
              value={form.country}
              onChange={(event) => setForm((current) => ({ ...current, country: event.target.value }))}
              placeholder="Nigeria"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 text-sm font-normal text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
            />
          </label>
          <label className="block text-sm font-semibold text-[#14362B]">
            State or region
            <input
              type="text"
              list="explore-nigerian-states"
              value={form.state}
              onChange={(event) => setForm((current) => ({ ...current, state: event.target.value }))}
              placeholder="Cross River, Lagos, Bauchi…"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 text-sm font-normal text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
            />
            <datalist id="explore-nigerian-states">
              {NIGERIAN_STATES.map((stateName) => (
                <option key={stateName} value={stateName} />
              ))}
            </datalist>
          </label>
          <label className="block text-sm font-semibold text-[#14362B]">
            Sort by
            <select
              value={form.sort}
              onChange={(event) => setForm((current) => ({ ...current, sort: event.target.value }))}
              className="mt-1.5 h-11 w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 text-sm font-normal text-[#14362B] transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
            >
              <option value="featured">Featured &amp; newest</option>
              <option value="createdAt">Newest first</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-11 flex-1 rounded-full bg-[#F26744] px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633]"
            >
              Search
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-11 rounded-full border border-[#E8E4DA] bg-white px-4 py-2 text-sm font-medium text-[#14362B] transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        {error ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-[#F26744]/30 bg-white px-8 py-14 text-center shadow-sm">
            <p className="mb-5 text-sm leading-relaxed text-[#9A2F16] sm:text-base">{error}</p>
            <button
              type="button"
              onClick={retry}
              className="rounded-full border border-[#E8E4DA] bg-white px-6 py-2.5 text-sm font-semibold text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading destinations">
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div key={item} className="overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm">
                <div className="aspect-[4/3] animate-pulse bg-[#ECE7DC]" />
                <div className="space-y-3 p-6">
                  <div className="h-4 w-1/3 animate-pulse rounded-full bg-[#E1EFE6]" />
                  <div className="h-5 w-3/4 animate-pulse rounded bg-[#E5DFD2]" />
                  <div className="h-3.5 w-1/2 animate-pulse rounded bg-[#ECE7DC]" />
                  <div className="flex items-center gap-2.5 pt-3">
                    <div className="h-8 w-8 animate-pulse rounded-full bg-[#E1EFE6]" />
                    <div className="h-3.5 w-2/5 animate-pulse rounded bg-[#ECE7DC]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : destinations.length === 0 ? (
          <div className="mx-auto max-w-2xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-16 text-center shadow-sm">
            <span
              aria-hidden="true"
              className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] text-[#F5C761] shadow-sm"
            >
              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <polygon points="15.5,8.5 13.5,13.5 8.5,15.5 10.5,10.5" fill="currentColor" stroke="none" />
              </svg>
            </span>
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              {hasActiveFilters ? 'No destinations match your search' : 'No destinations shared yet'}
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#4A5550] sm:text-base">
              {hasActiveFilters
                ? 'Try another place like Erin Ijesha Waterfalls, Zuma Rock, or Bauchi State, or clear your filters.'
                : 'Be the first traveller to share a Nigerian destination — like Obudu Mountain Resort, Lekki Conservation Centre, or Idanre Hills.'}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-full border border-[#E8E4DA] bg-white px-6 py-2.5 text-sm font-semibold text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Clear filters
                </button>
              ) : isAuthenticated ? (
                <Link
                  to="/my-destinations"
                  className="rounded-full bg-[#F26744] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
                >
                  Contribute a destination
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="rounded-full bg-[#F26744] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
                >
                  Sign in to contribute
                </Link>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium text-[#4A5550]">
                {pagination?.total ?? destinations.length}{' '}
                {(pagination?.total ?? destinations.length) === 1 ? 'destination' : 'destinations'}
              </p>
              {pagination?.totalPages > 1 && (
                <p className="text-sm text-[#4A5550]">
                  Page {pagination.page} of {pagination.totalPages}
                </p>
              )}
            </div>

            <ul className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {destinations.map((destination, index) => {
                const creator = destination.creator
                const sharedDate = formatDate(destination.createdAt)
                const regionBadge = destination.state || destination.country
                const budgetMeta = getBudgetTierMeta(destination.budgetTier)
                return (
                  <li key={destination.id}>
                    <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#14362B]/20 hover:shadow-md">
                      <div className="relative">
                        <Link
                          to={`/destinations/${destination.slug}`}
                          className="relative block aspect-[4/3] overflow-hidden bg-[#14362B]"
                          aria-label={`Explore ${destination.name}`}
                        >
                        {destination.coverImage?.imageUrl ? (
                          <>
                            <img
                              src={destination.coverImage.imageUrl}
                              alt={destination.coverImage.altText || destination.name}
                              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                              loading="lazy"
                              onError={(event) => {
                                event.currentTarget.src = '/Tafera logo.svg'
                                event.currentTarget.alt = 'Image unavailable'
                              }}
                            />
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#14362B]/40 via-[#14362B]/10 to-transparent"
                            />
                          </>
                        ) : (
                          <div
                            className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br ${
                              index % 2 === 0
                                ? 'from-[#14362B] via-[#215241] to-[#6E9883]'
                                : 'from-[#14362B] via-[#7A4435] to-[#DF6B4B]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white/12 text-[#FAF8F3]/90 ring-1 ring-white/25 transition-transform duration-500 group-hover:scale-105"
                            >
                              <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z" />
                                <circle cx="12" cy="11" r="2.25" />
                              </svg>
                            </span>
                            <span className="text-xs font-medium tracking-wide text-[#FAF8F3]/80">
                              No cover photo yet
                            </span>
                          </div>
                        )}
                        {destination.featured && (
                          <span className="absolute left-4 top-4 rounded-full bg-[#F26744] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white shadow-sm">
                            Featured
                          </span>
                        )}
                        </Link>
                        <WishlistButton
                          itemType="destination"
                          itemId={destination.id}
                          itemName={destination.name}
                          variant="icon"
                          className="absolute right-3.5 top-3.5 z-10"
                        />
                      </div>
                      <div className="flex flex-1 flex-col p-6">
                        <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                          {regionBadge && (
                            <span className="inline-flex w-fit items-center rounded-full bg-[#E1EFE6] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#14362B]">
                              {regionBadge}
                            </span>
                          )}
                          {budgetMeta && (
                            <span
                              title={budgetMeta.label}
                              className="inline-flex items-center rounded-full bg-[#FDF3DC] px-2.5 py-1 text-[11px] font-semibold text-[#8A5A00]"
                            >
                              {budgetMeta.shortLabel}
                            </span>
                          )}
                          {destination.localGuideRecommended && (
                            <span className="inline-flex items-center rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-2.5 py-1 text-[11px] font-semibold text-[#14362B]">
                              Guide recommended
                            </span>
                          )}
                        </div>
                        <h2 className="font-heading text-xl font-semibold tracking-tight text-[#14362B]">
                          <Link
                            to={`/destinations/${destination.slug}`}
                            className="text-[#14362B] transition-colors group-hover:text-[#F26744]"
                          >
                            {destination.name}
                          </Link>
                        </h2>
                        <p className="mt-1 text-sm text-[#4A5550]">
                          {destinationLocation(destination)}
                        </p>
                        {destination.description && (
                          <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-[#4A5550]">
                            {destination.description}
                          </p>
                        )}
                        <div className="mt-auto flex items-center gap-2.5 border-t border-[#F0ECE3] pt-4">
                          {creator?.profileImage ? (
                            <img
                              src={creator.profileImage}
                              alt={creator.fullName || 'Contributor'}
                              className="h-8 w-8 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
                            >
                              {creatorInitial(creator)}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            {creator?.id ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Link
                                  to={`/users/${creator.id}`}
                                  className="block truncate text-xs font-semibold text-[#14362B] hover:text-[#F26744]"
                                >
                                  {creator.fullName || 'Tafera traveller'}
                                </Link>
                                <VerifiedBadges user={creator} compact />
                              </div>
                            ) : (
                              <p className="truncate text-xs font-semibold text-[#14362B]">
                                Tafera Community
                              </p>
                            )}
                            {sharedDate && (
                              <p className="text-xs text-[#4A5550]">
                                {sharedDate}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </article>
                  </li>
                )
              })}
            </ul>

            {pagination && pagination.totalPages > 1 && (
              <div className="mt-12 flex items-center justify-between gap-4" aria-label="Pagination">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(current - 1, 1))}
                  disabled={!pagination.hasPreviousPage}
                  className="rounded-full border border-[#E8E4DA] bg-white px-5 py-2.5 text-sm font-medium text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white disabled:pointer-events-none disabled:opacity-50"
                >
                  Previous
                </button>
                <span className="text-sm font-medium text-[#4A5550]">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.min(current + 1, pagination.totalPages))}
                  disabled={!pagination.hasNextPage}
                  className="rounded-full border border-[#E8E4DA] bg-white px-5 py-2.5 text-sm font-medium text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white disabled:pointer-events-none disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
