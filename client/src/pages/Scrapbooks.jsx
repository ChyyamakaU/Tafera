import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import { useAuth } from '../contexts/AuthContext'
import { getErrorMessage } from '../services/errors'
import { fetchPublicScrapbooks } from '../services/scrapbooks'

const PAGE_SIZE = 12

const formatDate = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const getTripTag = (journal) => {
  if (!journal?.trip) return null
  const destinationNames = (journal.trip.destinations || [])
    .map((dest) => dest?.name)
    .filter(Boolean)
  if (destinationNames.length > 0) {
    return destinationNames.slice(0, 2).join(' · ')
  }
  return journal.trip.title || null
}

const authorInitial = (author) =>
  (author?.fullName || author?.username || 'T').slice(0, 1).toUpperCase()

export default function Scrapbooks() {
  const { isAuthenticated } = useAuth()
  const [journals, setJournals] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadPublicScrapbooks = useCallback(async (pageNumber) => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchPublicScrapbooks({
        page: pageNumber,
        limit: PAGE_SIZE,
      })
      setJournals(result.journals || [])
      setPagination(result.pagination || null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPublicScrapbooks(page)
  }, [loadPublicScrapbooks, page])

  return (
    <main className="bg-tafera-bg py-8 sm:py-12">
      <div className="app-container">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
              Community scrapbooks
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-tafera-text sm:text-4xl">
              Scrapbook
            </h1>
            <p className="mt-2.5 text-sm text-tafera-text-muted sm:text-base">
              Browse public travel albums and photo memories shared by travellers across Tafera.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isAuthenticated ? (
              <Link to="/my-scrapbooks">
                <Button>Create / Manage My Scrapbook</Button>
              </Link>
            ) : (
              <Link to="/login">
                <Button variant="outline">Sign in to create yours</Button>
              </Link>
            )}
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-tafera-text"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => loadPublicScrapbooks(page)}
              className="font-semibold text-tafera-primary underline"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div
            className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
            aria-label="Loading public scrapbooks"
          >
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div
                key={item}
                className="overflow-hidden rounded-xl border border-tafera-border bg-tafera-surface"
              >
                <div className="aspect-[4/3] animate-pulse bg-tafera-border/50" />
                <div className="space-y-3 p-4">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-tafera-border/50" />
                  <div className="h-3 w-full animate-pulse rounded bg-tafera-border/50" />
                  <div className="flex items-center gap-2 pt-2">
                    <div className="h-7 w-7 animate-pulse rounded-full bg-tafera-border/50" />
                    <div className="h-3 w-1/3 animate-pulse rounded bg-tafera-border/50" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : journals.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-16 text-center">
            <h2 className="font-heading text-xl font-bold text-tafera-text">
              No public scrapbooks yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-tafera-text-muted">
              Be the first traveller to publish a photo album from your journey to the Tafera Scrapbook.
            </p>
            {isAuthenticated ? (
              <Link to="/my-scrapbooks" className="mt-6 inline-block">
                <Button>Create / Manage My Scrapbook</Button>
              </Link>
            ) : (
              <Link to="/register" className="mt-6 inline-block">
                <Button>Join Tafera to share yours</Button>
              </Link>
            )}
          </section>
        ) : (
          <>
            <ul
              aria-label="Public scrapbooks"
              className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
            >
              {journals.map((journal) => {
                const tripTag = getTripTag(journal)
                const photoCount = journal.imageCount || 0
                const authorName = journal.author?.fullName || 'Tafera traveller'
                const createdDate = formatDate(journal.createdAt)

                return (
                  <li key={journal.id} className="min-w-0">
                    <Link
                      to={`/scrapbooks/${journal.id}`}
                      className="group flex h-full flex-col overflow-hidden rounded-xl border border-tafera-border bg-tafera-card shadow-soft transition-colors hover:border-tafera-primary/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-tafera-primary"
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-tafera-surface">
                        {journal.coverImage?.imageUrl ? (
                          <img
                            src={journal.coverImage.imageUrl}
                            alt={journal.coverImage.altText || journal.title}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            loading="lazy"
                            onError={(event) => {
                              event.currentTarget.src = '/Tafera logo.svg'
                              event.currentTarget.alt = 'Cover image unavailable'
                            }}
                          />
                        ) : (
                          <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-sm text-tafera-text-muted">
                            <svg
                              className="h-9 w-9 text-tafera-text-muted/60"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              aria-hidden="true"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 19.5h16.5A1.5 1.5 0 0021.75 18V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5z"
                              />
                            </svg>
                            <span>No cover photo yet</span>
                          </div>
                        )}
                        <span className="absolute right-3 top-3 rounded-full bg-tafera-bg/85 px-2.5 py-1 text-xs font-medium text-tafera-text backdrop-blur-sm">
                          {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col p-4 sm:p-5">
                        {tripTag && (
                          <div className="mb-2 flex flex-wrap gap-1.5">
                            <span className="inline-flex items-center rounded-full bg-tafera-primary/10 px-2.5 py-0.5 text-xs font-medium text-tafera-primary">
                              {tripTag}
                            </span>
                          </div>
                        )}

                        <h2 className="line-clamp-2 font-heading text-lg font-bold text-tafera-text transition-colors group-hover:text-tafera-primary">
                          {journal.title}
                        </h2>

                        {journal.description && (
                          <p className="mt-1.5 line-clamp-2 text-sm text-tafera-text-muted">
                            {journal.description}
                          </p>
                        )}

                        <div className="mt-auto flex items-center justify-between gap-3 border-t border-tafera-border/70 pt-4 text-xs text-tafera-text-muted">
                          <div className="flex min-w-0 items-center gap-2.5">
                            {journal.author?.profileImage ? (
                              <img
                                src={journal.author.profileImage}
                                alt={authorName}
                                className="h-7 w-7 shrink-0 rounded-full border border-tafera-border object-cover"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-tafera-border bg-tafera-surface text-xs font-semibold text-tafera-primary"
                              >
                                {authorInitial(journal.author)}
                              </span>
                            )}
                            <span className="truncate font-medium text-tafera-text">
                              {authorName}
                            </span>
                            <VerifiedBadges user={journal.author} compact />
                          </div>
                          {createdDate && (
                            <span className="shrink-0">{createdDate}</span>
                          )}
                        </div>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>

            {pagination && pagination.totalPages > 1 && (
              <nav
                aria-label="Scrapbook pagination"
                className="mt-8 flex items-center justify-center gap-3"
              >
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!pagination.hasPreviousPage}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </Button>
                <span className="text-sm text-tafera-text-muted">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!pagination.hasNextPage}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </nav>
            )}
          </>
        )}
      </div>
    </main>
  )
}
