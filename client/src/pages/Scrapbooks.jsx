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
    <main className="min-h-screen bg-[#FAF8F3] py-12 sm:py-16">
      <div className="app-container">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Community scrapbooks
            </p>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl lg:text-5xl">
              Scrapbook
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Browse public travel albums and photo memories shared by travellers across Tafera.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {isAuthenticated ? (
              <Link to="/my-scrapbooks">
                <Button
                  variant="accent"
                  className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Create / Manage My Scrapbook
                </Button>
              </Link>
            ) : (
              <Link to="/login">
                <Button
                  variant="outline"
                  className="border-[#E8E4DA] bg-white px-6 py-2.5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Sign in to create yours
                </Button>
              </Link>
            )}
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => loadPublicScrapbooks(page)}
              className="font-semibold text-[#14362B] underline hover:text-[#F26744]"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div
            className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3"
            aria-label="Loading public scrapbooks"
          >
            {[1, 2, 3, 4, 5, 6].map((item) => (
              <div
                key={item}
                className="overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm"
              >
                <div className="aspect-[4/3] animate-pulse bg-[#ECE7DC]" />
                <div className="space-y-3 p-6">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-[#E5DFD2]" />
                  <div className="h-3.5 w-full animate-pulse rounded bg-[#ECE7DC]" />
                  <div className="flex items-center gap-2.5 pt-2">
                    <div className="h-8 w-8 animate-pulse rounded-full bg-[#E1EFE6]" />
                    <div className="h-3.5 w-1/3 animate-pulse rounded bg-[#ECE7DC]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : journals.length === 0 ? (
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
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 19.5h16.5A1.5 1.5 0 0021.75 18V6a1.5 1.5 0 00-1.5-1.5H3.75A1.5 1.5 0 002.25 6v12a1.5 1.5 0 001.5 1.5z"
                />
              </svg>
            </span>
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              No public scrapbooks yet
            </h2>
            <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#4A5550]">
              Be the first traveller to publish a photo album from your journey to the Tafera Scrapbook.
            </p>
            {isAuthenticated ? (
              <Link to="/my-scrapbooks" className="mt-6 inline-block">
                <Button
                  variant="accent"
                  className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Create / Manage My Scrapbook
                </Button>
              </Link>
            ) : (
              <Link to="/register" className="mt-6 inline-block">
                <Button
                  variant="accent"
                  className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Join Tafera to share yours
                </Button>
              </Link>
            )}
          </section>
        ) : (
          <>
            <ul
              aria-label="Public scrapbooks"
              className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3"
            >
              {journals.map((journal, index) => {
                const tripTag = getTripTag(journal)
                const photoCount = journal.imageCount || 0
                const authorName = journal.author?.fullName || 'Tafera traveller'
                const createdDate = formatDate(journal.createdAt)
                const fallbackGradient =
                  index % 2 === 0
                    ? 'bg-gradient-to-br from-[#14362B] via-[#215241] to-[#6E9883]'
                    : 'bg-gradient-to-br from-[#14362B] via-[#7A4435] to-[#DF6B4B]'

                return (
                  <li key={journal.id} className="min-w-0">
                    <Link
                      to={`/scrapbooks/${journal.id}`}
                      className="group flex h-full flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-[#14362B]/30 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]"
                    >
                      <div className="relative aspect-[4/3] overflow-hidden bg-[#ECE7DC]">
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
                          <div
                            className={`flex h-full flex-col items-center justify-center gap-2 px-4 text-center text-sm text-[#FAF8F3] ${fallbackGradient}`}
                          >
                            <svg
                              className="h-9 w-9 text-[#F5C761]"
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
                            <span className="font-medium text-[#FAF8F3]/90">
                              No cover photo yet
                            </span>
                          </div>
                        )}
                        <span className="absolute right-3 top-3 rounded-full bg-[#14362B]/85 px-3 py-1 text-xs font-semibold text-[#FAF8F3] backdrop-blur-sm">
                          {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col p-5 sm:p-6">
                        {tripTag && (
                          <div className="mb-2.5 flex flex-wrap gap-1.5">
                            <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3 py-1 text-xs font-semibold text-[#14362B]">
                              {tripTag}
                            </span>
                          </div>
                        )}

                        <h2 className="line-clamp-2 font-heading text-xl font-semibold tracking-tight text-[#14362B] transition-colors group-hover:text-[#F26744]">
                          {journal.title}
                        </h2>

                        {journal.description && (
                          <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#4A5550]">
                            {journal.description}
                          </p>
                        )}

                        <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#E8E4DA] pt-4 text-xs text-[#4A5550]">
                          <div className="flex min-w-0 items-center gap-2.5">
                            {journal.author?.profileImage ? (
                              <img
                                src={journal.author.profileImage}
                                alt={authorName}
                                className="h-8 w-8 shrink-0 rounded-full border border-[#E8E4DA] object-cover"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E8E4DA] bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
                              >
                                {authorInitial(journal.author)}
                              </span>
                            )}
                            <span className="truncate font-semibold text-[#14362B]">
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
                className="mt-10 flex items-center justify-center gap-3"
              >
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!pagination.hasPreviousPage}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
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
                  disabled={!pagination.hasNextPage}
                  onClick={() => setPage((current) => current + 1)}
                  className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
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
