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
      <main className="app-container py-8 sm:py-12">
        <div
          className="h-48 animate-pulse rounded-xl border border-tafera-border bg-tafera-surface"
          aria-label="Loading scrapbook"
        />
      </main>
    )
  }

  if (notFound) {
    return (
      <main className="app-container py-12 sm:py-16">
        <div className="mx-auto max-w-lg rounded-2xl border border-tafera-border bg-tafera-surface p-8 text-center">
          <h1 className="font-heading text-2xl font-bold text-tafera-text">
            Scrapbook not available
          </h1>
          <p className="mt-2 text-sm text-tafera-text-muted">
            This scrapbook may be private or no longer exists.
          </p>
          <Link to="/scrapbooks" className="mt-6 inline-block">
            <Button>Back to Scrapbook</Button>
          </Link>
        </div>
      </main>
    )
  }

  if (error || !journal) {
    return (
      <main className="app-container py-12 sm:py-16">
        <div role="alert" className="mx-auto max-w-lg rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-center">
          <p className="text-sm text-tafera-text">{error || 'Unable to load scrapbook.'}</p>
          <div className="mt-4 flex justify-center gap-3">
            <Button size="sm" onClick={loadScrapbook}>Try again</Button>
            <Link to="/scrapbooks">
              <Button size="sm" variant="outline">Back to Scrapbook</Button>
            </Link>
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
    <main className="bg-tafera-bg py-8 sm:py-12">
      <div className="app-container">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/scrapbooks"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-tafera-text-muted transition-colors hover:text-tafera-primary"
          >
            <span aria-hidden="true">←</span>
            <span>Back to Scrapbook</span>
          </Link>
          {isOwner && (
            <Link to={`/my-scrapbooks?journal=${journal.id}`}>
              <Button size="sm" variant="outline">Manage in My Scrapbook</Button>
            </Link>
          )}
        </div>

        <header className="mb-8 rounded-2xl border border-tafera-border bg-tafera-surface p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                journal.isPublic
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'bg-tafera-card text-tafera-text-muted border border-tafera-border'
              }`}
            >
              {journal.isPublic ? 'Public' : 'Private'}
            </span>
            {journal.trip?.title && (
              <span className="inline-flex items-center rounded-full bg-tafera-primary/10 px-2.5 py-0.5 text-xs font-medium text-tafera-primary">
                Trip: {journal.trip.title}
              </span>
            )}
            {destinationTags.map((dest) => (
              <span
                key={dest.id || dest.name}
                className="inline-flex items-center rounded-full border border-tafera-border bg-tafera-card px-2.5 py-0.5 text-xs font-medium text-tafera-text"
              >
                {dest.name}
              </span>
            ))}
          </div>

          <h1 className="mt-3 break-words font-heading text-2xl font-bold text-tafera-text sm:text-4xl">
            {journal.title}
          </h1>

          {journal.description && (
            <p className="mt-3 max-w-3xl whitespace-pre-line text-sm text-tafera-text-muted sm:text-base">
              {journal.description}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-tafera-border pt-4 text-sm text-tafera-text-muted">
            <div className="flex items-center gap-3">
              {journal.author?.profileImage ? (
                <img
                  src={journal.author.profileImage}
                  alt={authorName}
                  className="h-9 w-9 rounded-full border border-tafera-border object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-tafera-border bg-tafera-card text-sm font-semibold text-tafera-primary"
                >
                  {authorInitial(journal.author)}
                </span>
              )}
              <div>
                {journal.author?.id ? (
                  <Link
                    to={`/users/${journal.author.id}`}
                    className="font-semibold text-tafera-text transition-colors hover:text-tafera-primary"
                  >
                    {authorName}
                  </Link>
                ) : (
                  <p className="font-semibold text-tafera-text">{authorName}</p>
                )}
                {journal.createdAt && (
                  <p className="text-xs text-tafera-text-muted">
                    Shared {formatDate(journal.createdAt)}
                  </p>
                )}
              </div>
            </div>
            <span className="text-xs font-medium text-tafera-text-muted">
              {orderedImages.length} {orderedImages.length === 1 ? 'photo' : 'photos'}
            </span>
          </div>
        </header>

        <section aria-label="Scrapbook photos">
          {orderedImages.length === 0 ? (
            <div className="rounded-xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-14 text-center text-sm text-tafera-text-muted">
              No photos have been added to this scrapbook yet.
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {orderedImages.map((image) => (
                <li
                  key={image.id}
                  className="overflow-hidden rounded-xl border border-tafera-border bg-tafera-card shadow-soft"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxImage(image)}
                    className="block w-full overflow-hidden bg-tafera-surface text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-tafera-primary"
                    aria-label={`View photo${image.caption ? `: ${image.caption}` : ''}`}
                  >
                    <img
                      src={image.imageUrl}
                      alt={image.altText || image.caption || journal.title}
                      className="aspect-[4/3] w-full object-cover transition-transform duration-300 hover:scale-[1.02]"
                      loading="lazy"
                    />
                  </button>
                  <div className="space-y-1.5 p-4">
                    {image.caption && (
                      <p className="break-words text-sm text-tafera-text">
                        {image.caption}
                      </p>
                    )}
                    <p className="text-xs text-tafera-text-muted">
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-xl border border-tafera-border bg-tafera-card"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              aria-label="Close photo preview"
              className="absolute right-3 top-3 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white hover:bg-black/80"
            >
              Close
            </button>
            <img
              src={lightboxImage.imageUrl}
              alt={lightboxImage.altText || lightboxImage.caption || journal.title}
              className="max-h-[75vh] w-full object-contain bg-black"
            />
            {(lightboxImage.caption || lightboxImage.takenAt) && (
              <div className="p-4">
                {lightboxImage.caption && (
                  <p className="text-sm text-tafera-text">{lightboxImage.caption}</p>
                )}
                {lightboxImage.takenAt && (
                  <p className="mt-1 text-xs text-tafera-text-muted">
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
