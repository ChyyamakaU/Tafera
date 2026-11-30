import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import { Button } from '../components/common/Button'
import { NIGERIAN_STATES } from '../constants/nigeriaStates'
import { useAuth } from '../contexts/AuthContext'
import { fetchDestinations } from '../services/destinations'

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
    <section className="bg-tafera-bg py-10 sm:py-14">
      <div className="app-container">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
              Community discovery
            </p>
            <h1 className="mt-1 text-2xl font-heading font-bold text-tafera-text sm:text-4xl">
              Explore Destinations
            </h1>
            <p className="mt-2.5 text-sm text-tafera-text-muted sm:mt-3 sm:text-base">
              Discover real places shared by Tafera travellers — from Obudu Mountain Resort
              and Lekki Conservation Centre to Yankari Game Reserve and Idanre Hills.
            </p>
          </div>
          <div>
            {isAuthenticated ? (
              <Link to="/my-destinations">
                <Button>Contribute a destination</Button>
              </Link>
            ) : (
              <Link to="/login">
                <Button variant="outline">Sign in to contribute</Button>
              </Link>
            )}
          </div>
        </div>

        <form
          onSubmit={submitSearch}
          className="mb-9 grid gap-3 rounded-2xl border border-tafera-border bg-tafera-surface p-4 sm:grid-cols-[1.4fr_0.9fr_1fr_0.9fr_auto] sm:items-end sm:p-5"
          aria-label="Search destinations"
        >
          <label className="block text-sm font-semibold text-tafera-text">
            Destination or location
            <input
              type="search"
              value={form.q}
              onChange={(event) => setForm((current) => ({ ...current, q: event.target.value }))}
              placeholder="Obudu Mountain Resort, waterfalls, Yankari…"
              className="mt-1.5 h-11 w-full rounded-lg border border-tafera-border bg-tafera-card px-3 text-sm font-normal text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary"
            />
          </label>
          <label className="block text-sm font-semibold text-tafera-text">
            Country
            <input
              type="text"
              value={form.country}
              onChange={(event) => setForm((current) => ({ ...current, country: event.target.value }))}
              placeholder="Nigeria"
              className="mt-1.5 h-11 w-full rounded-lg border border-tafera-border bg-tafera-card px-3 text-sm font-normal text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary"
            />
          </label>
          <label className="block text-sm font-semibold text-tafera-text">
            State or region
            <input
              type="text"
              list="explore-nigerian-states"
              value={form.state}
              onChange={(event) => setForm((current) => ({ ...current, state: event.target.value }))}
              placeholder="Cross River, Lagos, Bauchi…"
              className="mt-1.5 h-11 w-full rounded-lg border border-tafera-border bg-tafera-card px-3 text-sm font-normal text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary"
            />
            <datalist id="explore-nigerian-states">
              {NIGERIAN_STATES.map((stateName) => (
                <option key={stateName} value={stateName} />
              ))}
            </datalist>
          </label>
          <label className="block text-sm font-semibold text-tafera-text">
            Sort by
            <select
              value={form.sort}
              onChange={(event) => setForm((current) => ({ ...current, sort: event.target.value }))}
              className="mt-1.5 h-11 w-full rounded-lg border border-tafera-border bg-tafera-card px-3 text-sm font-normal text-tafera-text focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary"
            >
              <option value="featured">Featured &amp; newest</option>
              <option value="createdAt">Newest first</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </label>
          <div className="flex gap-2">
            <button
              type="submit"
              className="min-h-11 flex-1 rounded-lg bg-tafera-primary px-4 py-2 text-sm font-semibold text-tafera-on-primary transition-colors hover:bg-tafera-primary/90"
            >
              Search
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-11 rounded-lg border border-tafera-border bg-tafera-card px-3 py-2 text-sm font-semibold text-tafera-text hover:bg-tafera-surface"
              >
                Clear
              </button>
            )}
          </div>
        </form>

        {error ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <p className="mb-5 text-tafera-text-muted">{error}</p>
            <button
              type="button"
              onClick={retry}
              className="rounded-lg border border-tafera-border bg-tafera-card px-5 py-2.5 text-sm font-semibold text-tafera-text hover:bg-tafera-surface"
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading destinations">
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div key={item} className="overflow-hidden rounded-xl border border-tafera-border bg-tafera-surface">
                <div className="aspect-[4/3] animate-pulse bg-tafera-border/50" />
                <div className="space-y-2 p-4">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-tafera-border/50" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-tafera-border/50" />
                </div>
              </div>
            ))}
          </div>
        ) : destinations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-16 text-center">
            <h2 className="text-xl font-heading font-bold text-tafera-text">
              {hasActiveFilters ? 'No destinations match your search' : 'No destinations shared yet'}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-tafera-text-muted">
              {hasActiveFilters
                ? 'Try another place like Erin Ijesha Waterfalls, Zuma Rock, or Bauchi State, or clear your filters.'
                : 'Be the first traveller to share a Nigerian destination — like Obudu Mountain Resort, Lekki Conservation Centre, or Idanre Hills.'}
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-lg border border-tafera-border bg-tafera-card px-5 py-2.5 text-sm font-semibold text-tafera-text hover:bg-tafera-surface"
                >
                  Clear filters
                </button>
              ) : isAuthenticated ? (
                <Link
                  to="/my-destinations"
                  className="rounded-lg bg-tafera-primary px-5 py-2.5 text-sm font-semibold text-tafera-on-primary hover:bg-tafera-primary/90"
                >
                  Contribute a destination
                </Link>
              ) : (
                <Link
                  to="/login"
                  className="rounded-lg bg-tafera-primary px-5 py-2.5 text-sm font-semibold text-tafera-on-primary hover:bg-tafera-primary/90"
                >
                  Sign in to contribute
                </Link>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-tafera-text-muted">
                {pagination?.total ?? destinations.length}{' '}
                {(pagination?.total ?? destinations.length) === 1 ? 'destination' : 'destinations'}
              </p>
              {pagination?.totalPages > 1 && (
                <p className="text-sm text-tafera-text-muted">
                  Page {pagination.page} of {pagination.totalPages}
                </p>
              )}
            </div>

            <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {destinations.map((destination) => {
                const creator = destination.creator
                const sharedDate = formatDate(destination.createdAt)
                return (
                  <li key={destination.id}>
                    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-tafera-border bg-tafera-card shadow-soft transition-colors hover:border-tafera-primary/40">
                      <Link
                        to={`/destinations/${destination.slug}`}
                        className="relative block aspect-[4/3] overflow-hidden bg-tafera-surface"
                        aria-label={`Explore ${destination.name}`}
                      >
                        {destination.coverImage?.imageUrl ? (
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
                        ) : (
                          <div className="flex h-full items-center justify-center text-sm text-tafera-text-muted">
                            No cover photo yet
                          </div>
                        )}
                        {destination.featured && (
                          <span className="absolute left-3 top-3 rounded-full bg-tafera-accent px-2.5 py-0.5 text-[11px] font-semibold text-tafera-on-accent shadow-sm">
                            Featured
                          </span>
                        )}
                      </Link>
                      <div className="flex flex-1 flex-col p-4 sm:p-5">
                        <h2 className="font-heading text-lg font-bold text-tafera-text">
                          <Link
                            to={`/destinations/${destination.slug}`}
                            className="transition-colors hover:text-tafera-primary"
                          >
                            {destination.name}
                          </Link>
                        </h2>
                        <p className="mt-0.5 text-sm text-tafera-text-muted">
                          {destinationLocation(destination)}
                        </p>
                        {destination.description && (
                          <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-tafera-text">
                            {destination.description}
                          </p>
                        )}
                        <div className="mt-auto flex items-center gap-2.5 border-t border-tafera-border/60 pt-4">
                          {creator?.profileImage ? (
                            <img
                              src={creator.profileImage}
                              alt={creator.fullName || 'Contributor'}
                              className="h-8 w-8 rounded-full border border-tafera-border object-cover"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="flex h-8 w-8 items-center justify-center rounded-full bg-tafera-primary/10 text-xs font-bold text-tafera-primary"
                            >
                              {creatorInitial(creator)}
                            </span>
                          )}
                          <div className="min-w-0 flex-1">
                            {creator?.id ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Link
                                  to={`/users/${creator.id}`}
                                  className="block truncate text-xs font-semibold text-tafera-text hover:text-tafera-primary"
                                >
                                  {creator.fullName || 'Tafera traveller'}
                                </Link>
                                <VerifiedBadges user={creator} compact />
                              </div>
                            ) : (
                              <p className="truncate text-xs font-semibold text-tafera-text">
                                Tafera Community
                              </p>
                            )}
                            {sharedDate && (
                              <p className="text-xs text-tafera-text-muted">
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
              <div className="mt-10 flex items-center justify-between gap-4" aria-label="Pagination">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(current - 1, 1))}
                  disabled={!pagination.hasPreviousPage}
                  className="rounded-md border border-tafera-border bg-tafera-card px-4 py-2 text-sm font-medium text-tafera-text transition-colors hover:bg-tafera-surface disabled:pointer-events-none disabled:opacity-50"
                >
                  Previous
                </button>
                <span className="text-sm text-tafera-text-muted">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.min(current + 1, pagination.totalPages))}
                  disabled={!pagination.hasNextPage}
                  className="rounded-md border border-tafera-border bg-tafera-card px-4 py-2 text-sm font-medium text-tafera-text transition-colors hover:bg-tafera-surface disabled:pointer-events-none disabled:opacity-50"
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
