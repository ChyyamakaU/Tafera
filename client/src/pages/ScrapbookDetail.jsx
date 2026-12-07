import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { useAuth } from '../contexts/AuthContext'
import { getErrorMessage } from '../services/errors'
import { fetchScrapbook } from '../services/scrapbooks'

const formatDate = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const authorInitial = (author) =>
  (author?.fullName || author?.username || 'T').slice(0, 1).toUpperCase()

export default function ScrapbookDetail() {
  const { journalId } = useParams()
  const { user } = useAuth()
  const [journal, setJournal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState(null)
  const [lightboxImage, setLightboxImage] = useState(null)

  const loadScrapbook = useCallback(async () => {
    setLoading(true)
    setError(null)
    setNotFound(false)
    try {
      const data = await fetchScrapbook(journalId)
      setJournal(data)
    } catch (err) {
      if (err?.status === 404 || err?.code === 'SCRAPBOOK_NOT_FOUND') {
        setNotFound(true)
      } else {
        setError(getErrorMessage(err))
      }
    } finally {
      setLoading(false)
    }
  }, [journalId])

  useEffect(() => {
    loadScrapbook()
  }, [loadScrapbook])

  useEffect(() => {
    if (!lightboxImage) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setLightboxImage(null)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [lightboxImage])

  if (loading) {
    return (
      <main className="min-h-screen bg-[#FAF8F3] py-12 sm:py-16">
        <div className="app-container">
          <div
            className="h-52 animate-pulse rounded-3xl border border-[#E8E4DA] bg-[#ECE7DC]"
            aria-label="Loading scrapbook"
          />
        </div>
      </main>
    )
  }

  if (notFound) {
    return (
      <main className="min-h-screen bg-[#FAF8F3] py-14 sm:py-20">
        <div className="app-container">
          <div className="mx-auto max-w-lg rounded-3xl border border-[#E8E4DA] bg-white p-8 text-center shadow-sm">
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
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              Scrapbook not available
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4A5550]">
              This scrapbook may be private or no longer exists.
            </p>
            <Link to="/scrapbooks" className="mt-6 inline-block">
              <Button
                variant="accent"
                className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
              >
                Back to Scrapbook
              </Button>
            </Link>
          </div>
        </div>
      </main>
    )
  }

  if (error || !journal) {
    return (
      <main className="min-h-screen bg-[#FAF8F3] py-14 sm:py-20">
        <div className="app-container">
          <div
            role="alert"
            className="mx-auto max-w-lg rounded-3xl border border-[#F26744]/30 bg-[#FDECE8] p-8 text-center shadow-sm"
          >
            <p className="text-sm font-medium text-[#B83B1D]">
              {error || 'Unable to load scrapbook.'}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Button
                size="sm"
                variant="accent"
                onClick={loadScrapbook}
                className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
              >
                Try again
              </Button>
              <Link to="/scrapbooks">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Back to Scrapbook
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </main>
    )
  }

  const orderedImages = [...(journal.images || [])].sort(
    (left, right) => (left.displayOrder ?? 0) - (right.displayOrder ?? 0),
  )
  const isOwner = Boolean(
    journal.isOwner || (user?.id && journal.author?.id && user.id === journal.author.id),
  )
  const authorName = journal.author?.fullName || 'Tafera traveller'
  const destinationTags = (journal.trip?.destinations || []).filter((dest) => dest?.name)

  return (
    <main className="min-h-screen bg-[#FAF8F3] py-10 sm:py-14">
      <div className="app-container">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/scrapbooks"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4A5550] transition-colors hover:text-[#14362B]"
          >
            <span aria-hidden="true">←</span>
            <span>Back to Scrapbook</span>
          </Link>
          {isOwner && (
            <Link to={`/my-scrapbooks?journal=${journal.id}`}>
              <Button
                size="sm"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                Manage in My Scrapbook
              </Button>
            </Link>
          )}
        </div>

        <header className="mb-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                journal.isPublic
                  ? 'bg-[#E1EFE6] text-[#14362B]'
                  : 'border border-[#E8E4DA] bg-[#FAF8F3] text-[#4A5550]'
              }`}
            >
              {journal.isPublic ? 'Public' : 'Private'}
            </span>
            {journal.trip?.title && (
              <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3 py-1 text-xs font-semibold text-[#14362B]">
                Trip: {journal.trip.title}
              </span>
            )}
            {destinationTags.map((dest) => (
              <span
                key={dest.id || dest.name}
                className="inline-flex items-center rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-3 py-1 text-xs font-medium text-[#14362B]"
              >
                {dest.name}
              </span>
            ))}
          </div>

          <h1 className="mt-4 break-words font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl">
            {journal.title}
          </h1>

          {journal.description && (
            <p className="mt-3 max-w-3xl whitespace-pre-line text-sm leading-relaxed text-[#4A5550] sm:text-base">
              {journal.description}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#E8E4DA] pt-5 text-sm text-[#4A5550]">
            <div className="flex items-center gap-3">
              {journal.author?.profileImage ? (
                <img
                  src={journal.author.profileImage}
                  alt={authorName}
                  className="h-10 w-10 rounded-full border border-[#E8E4DA] object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E8E4DA] bg-[#E1EFE6] text-sm font-semibold text-[#14362B]"
                >
                  {authorInitial(journal.author)}
                </span>
              )}
              <div>
                {journal.author?.id ? (
                  <Link
                    to={`/users/${journal.author.id}`}
                    className="font-semibold text-[#14362B] transition-colors hover:text-[#F26744]"
                  >
                    {authorName}
                  </Link>
                ) : (
                  <p className="font-semibold text-[#14362B]">{authorName}</p>
                )}
                {journal.createdAt && (
                  <p className="text-xs text-[#4A5550]">
                    Shared {formatDate(journal.createdAt)}
                  </p>
                )}
              </div>
            </div>
            <span className="rounded-full bg-[#FAF8F3] px-3 py-1 text-xs font-semibold text-[#4A5550]">
              {orderedImages.length} {orderedImages.length === 1 ? 'photo' : 'photos'}
            </span>
          </div>
        </header>

        <section aria-label="Scrapbook photos">
          {orderedImages.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#D8D2C5] bg-white px-6 py-16 text-center text-sm text-[#4A5550] shadow-sm">
              No photos have been added to this scrapbook yet.
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {orderedImages.map((image) => (
                <li
                  key={image.id}
                  className="overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm transition-all duration-300 hover:border-[#14362B]/30 hover:shadow-md"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxImage(image)}
                    className="block w-full overflow-hidden bg-[#ECE7DC] text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]"
                    aria-label={`View photo${image.caption ? `: ${image.caption}` : ''}`}
                  >
                    <img
                      src={image.imageUrl}
                      alt={image.altText || image.caption || journal.title}
                      className="aspect-[4/3] w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                      loading="lazy"
                    />
                  </button>
                  <div className="space-y-1.5 p-5">
                    {image.caption && (
                      <p className="break-words text-sm leading-relaxed text-[#14362B]">
                        {image.caption}
                      </p>
                    )}
                    <p className="text-xs text-[#4A5550]">
                      {image.takenAt ? formatDate(image.takenAt) : 'Memory'}
                      {image.isCover ? ' · Cover photo' : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/80 p-4 backdrop-blur-sm"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close photo preview"
              className="absolute right-4 top-4 rounded-full bg-[#14362B]/80 px-4 py-1.5 text-xs font-semibold text-[#FAF8F3] backdrop-blur-sm transition-colors hover:bg-[#14362B]"
            >
              Close
            </button>
            <img
              src={lightboxImage.imageUrl}
              alt={lightboxImage.altText || lightboxImage.caption || journal.title}
              className="max-h-[75vh] w-full bg-[#14362B] object-contain"
            />
            {(lightboxImage.caption || lightboxImage.takenAt) && (
              <div className="p-5">
                {lightboxImage.caption && (
                  <p className="text-sm text-[#14362B]">{lightboxImage.caption}</p>
                )}
                {lightboxImage.takenAt && (
                  <p className="mt-1 text-xs text-[#4A5550]">
                    {formatDate(lightboxImage.takenAt)}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  )
}
