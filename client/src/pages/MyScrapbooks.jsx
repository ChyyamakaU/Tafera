import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { useAuth } from '../contexts/AuthContext'
import { fetchMyTrips } from '../services/trips'
import { getErrorMessage } from '../services/errors'
import {
  createScrapbook,
  deleteScrapbook,
  deleteScrapbookImage,
  fetchMyScrapbooks,
  fetchScrapbook,
  linkScrapbookTrip,
  reorderScrapbookImages,
  setScrapbookVisibility,
  unlinkScrapbookTrip,
  updateScrapbook,
  updateScrapbookImage,
  uploadScrapbookImage,
} from '../services/scrapbooks'

const inputClass =
  'w-full rounded-lg border border-tafera-border bg-tafera-card px-3 py-2 text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary'
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function imageDate(takenAt) {
  if (!takenAt) return ''
  return String(takenAt).slice(0, 10)
}

function VisibilityBadge({ isPublic }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        isPublic
          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
          : 'border border-tafera-border bg-tafera-surface text-tafera-text-muted'
      }`}
    >
      {isPublic ? 'Public' : 'Private'}
    </span>
  )
}

export default function MyScrapbooks() {
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedJournalId = searchParams.get('journal')

  const [journals, setJournals] = useState([])
  const [trips, setTrips] = useState([])
  const [selected, setSelected] = useState(null)
  const [visibilityFilter, setVisibilityFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  // Create form state (defaults to Private)
  const [showCreate, setShowCreate] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [tripId, setTripId] = useState('')
  const [createIsPublic, setCreateIsPublic] = useState(false)

  // Edit selected album state
  const [editTitle, setEditTitle] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editIsPublic, setEditIsPublic] = useState(false)

  // Image upload state
  const [file, setFile] = useState(null)
  const [caption, setCaption] = useState('')
  const [altText, setAltText] = useState('')
  const [takenAt, setTakenAt] = useState('')
  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    },
    [previewUrl],
  )

  const selectJournalState = useCallback((journal) => {
    setSelected(journal)
    if (journal) {
      setEditTitle(journal.title || '')
      setEditDescription(journal.description || '')
      setEditIsPublic(Boolean(journal.isPublic))
    }
  }, [])

  const loadJournals = useCallback(async () => {
    if (!isAuthenticated) {
      setJournals([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [result, tripResult] = await Promise.all([
        fetchMyScrapbooks({ page: 1, limit: 50 }),
        fetchMyTrips({ page: 1, limit: 50 }),
      ])
      const loadedJournals = result.journals || []
      setJournals(loadedJournals)
      setTrips((tripResult.trips || []).filter((trip) => trip.tripType === 'personal'))

      if (requestedJournalId) {
        const match = loadedJournals.find((item) => item.id === requestedJournalId)
        if (match) {
          const detail = await fetchScrapbook(match.id)
          selectJournalState(detail)
        }
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated, requestedJournalId, selectJournalState])

  useEffect(() => {
    if (!authLoading) loadJournals()
  }, [authLoading, loadJournals])

  const filteredJournals = useMemo(() => {
    if (visibilityFilter === 'public') return journals.filter((item) => item.isPublic)
    if (visibilityFilter === 'private') return journals.filter((item) => !item.isPublic)
    return journals
  }, [journals, visibilityFilter])

  const publicCount = useMemo(
    () => journals.filter((item) => item.isPublic).length,
    [journals],
  )
  const privateCount = journals.length - publicCount

  const syncJournalInList = (updated) => {
    setJournals((current) =>
      current.map((item) =>
        item.id === updated.id
          ? {
              ...item,
              ...updated,
              imageCount:
                updated.images !== undefined
                  ? updated.images.length
                  : updated.imageCount ?? item.imageCount,
            }
          : item,
      ),
    )
  }

  const refreshSelected = async (journalId) => {
    const updated = await fetchScrapbook(journalId)
    selectJournalState(updated)
    syncJournalInList(updated)
    return updated
  }

  const chooseJournal = async (journal) => {
    setError(null)
    setSaving(true)
    try {
      const detail = await fetchScrapbook(journal.id)
      selectJournalState(detail)
      if (requestedJournalId) {
        setSearchParams({}, { replace: true })
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const submitCreate = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const journal = await createScrapbook({
        title: title.trim(),
        description: description.trim() || null,
        tripId: tripId || null,
        isPublic: createIsPublic,
      })
      setJournals((current) => [
        journal,
        ...current.filter((item) => item.id !== journal.id),
      ])
      selectJournalState(journal)
      setTitle('')
      setDescription('')
      setTripId('')
      setCreateIsPublic(false)
      setShowCreate(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const submitEdit = async (event) => {
    event.preventDefault()
    if (!selected || !editTitle.trim()) return
    setSaving(true)
    setError(null)
    try {
      const updated = await updateScrapbook(selected.id, {
        title: editTitle.trim(),
        description: editDescription.trim() || null,
        isPublic: editIsPublic,
      })
      selectJournalState(updated)
      syncJournalInList(updated)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const toggleJournalVisibility = async (journal) => {
    setSaving(true)
    setError(null)
    try {
      const updated = await setScrapbookVisibility(journal.id, !journal.isPublic)
      syncJournalInList(updated)
      if (selected?.id === journal.id) {
        selectJournalState(updated)
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const submitImage = async (event) => {
    event.preventDefault()
    if (!file || !selected) return
    if (!ACCEPTED_TYPES.includes(file.type) || file.size > MAX_IMAGE_BYTES) {
      setError('Choose a JPEG, PNG or WebP image no larger than 5 MB.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await uploadScrapbookImage(selected.id, {
        file,
        caption: caption.trim(),
        altText: altText.trim(),
        takenAt,
      })
      await refreshSelected(selected.id)
      setFile(null)
      setCaption('')
      setAltText('')
      setTakenAt('')
      event.target.reset()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const saveImage = async (image, changes) => {
    setSaving(true)
    setError(null)
    try {
      await updateScrapbookImage(selected.id, image.id, changes)
      await refreshSelected(selected.id)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const removeImage = async (image) => {
    if (!window.confirm('Delete this photo from your scrapbook?')) return
    setSaving(true)
    try {
      await deleteScrapbookImage(selected.id, image.id)
      await refreshSelected(selected.id)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const moveImage = async (image, direction) => {
    const ordered = [...(selected.images || [])].sort(
      (a, b) => a.displayOrder - b.displayOrder,
    )
    const index = ordered.findIndex((item) => item.id === image.id)
    const target = index + direction
    if (target < 0 || target >= ordered.length) return
    ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
    setSaving(true)
    try {
      await reorderScrapbookImages(
        selected.id,
        ordered.map((item) => item.id),
      )
      await refreshSelected(selected.id)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const removeJournal = async () => {
    if (!window.confirm('Delete this scrapbook and all of its photos?')) return
    setSaving(true)
    try {
      await deleteScrapbook(selected.id)
      setJournals((current) => current.filter((item) => item.id !== selected.id))
      setSelected(null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const updateTripLink = async (value) => {
    setSaving(true)
    setError(null)
    try {
      const updated = value
        ? await linkScrapbookTrip(selected.id, value)
        : await unlinkScrapbookTrip(selected.id)
      setSelected(updated)
      syncJournalInList(updated)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  if (authLoading || loading) {
    return (
      <main className="app-container py-8 sm:py-10">
        <div
          className="h-36 animate-pulse rounded-lg border border-tafera-border bg-tafera-surface"
          aria-label="Loading your scrapbooks"
        />
      </main>
    )
  }

  return (
    <main className="app-container py-6 sm:py-10">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
            Personal collection
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold text-tafera-text sm:text-3xl">
            My Scrapbook
          </h1>
          <p className="mt-1 text-sm text-tafera-text-muted sm:text-base">
            Keep your private travel albums organized, or publish favourites to the public Tafera Scrapbook.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/scrapbooks">
            <Button variant="outline">Explore public Scrapbook</Button>
          </Link>
          {isAuthenticated && (
            <Button onClick={() => setShowCreate((value) => !value)}>
              {showCreate ? 'Cancel' : 'Create scrapbook'}
            </Button>
          )}
        </div>
      </header>

      {!isAuthenticated ? (
        <section className="rounded-lg border border-tafera-border bg-tafera-surface p-5">
          <p>Sign in to create and manage your personal travel scrapbooks.</p>
          <Link to="/login" className="mt-3 inline-block">
            <Button>Sign in</Button>
          </Link>
        </section>
      ) : (
        <>
          {error && (
            <div
              role="alert"
              className="mb-5 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-tafera-text"
            >
              {error}
              <button
                type="button"
                className="ml-2 font-semibold text-tafera-primary underline"
                onClick={loadJournals}
              >
                Retry
              </button>
            </div>
          )}

          {showCreate && (
            <form
              onSubmit={submitCreate}
              className="mb-6 grid grid-cols-1 gap-4 rounded-xl border border-tafera-border bg-tafera-surface p-4 sm:grid-cols-2 sm:p-5"
            >
              <label className="text-sm font-medium text-tafera-text">
                Album title
                <input
                  className={`${inputClass} mt-1`}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  required
                  maxLength="150"
                />
              </label>

              <label className="text-sm font-medium text-tafera-text">
                Link a personal trip (optional)
                <select
                  className={`${inputClass} mt-1`}
                  value={tripId}
                  onChange={(event) => setTripId(event.target.value)}
                >
                  <option value="" className="bg-tafera-card text-tafera-text">
                    No trip linked
                  </option>
                  {trips.map((trip) => (
                    <option key={trip.id} value={trip.id} className="bg-tafera-card text-tafera-text">
                      {trip.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-medium text-tafera-text sm:col-span-2">
                Description
                <textarea
                  className={`${inputClass} mt-1`}
                  rows="2"
                  maxLength="1000"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </label>

              <div className="sm:col-span-2">
                <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-tafera-border bg-tafera-card p-3">
                  <input
                    type="checkbox"
                    checked={createIsPublic}
                    onChange={(event) => setCreateIsPublic(event.target.checked)}
                    className="mt-1 h-4 w-4 accent-tafera-primary"
                  />
                  <span className="text-sm">
                    <span className="block font-semibold text-tafera-text">
                      Publish to the public Scrapbook feed
                    </span>
                    <span className="block text-xs text-tafera-text-muted">
                      {createIsPublic
                        ? 'Public — anyone on Tafera can view this scrapbook.'
                        : 'Private by default — only you can view this scrapbook until you publish it.'}
                    </span>
                  </span>
                </label>
              </div>

              <div className="sm:col-span-2">
                <Button type="submit" disabled={saving || !title.trim()}>
                  {saving ? 'Creating...' : 'Create scrapbook'}
                </Button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.8fr)]">
            <section
              aria-label="Your scrapbooks"
              className="rounded-xl border border-tafera-border bg-tafera-surface p-4 sm:p-5"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-bold text-tafera-text">
                  Your albums ({journals.length})
                </h2>
                <div className="flex items-center gap-1" role="group" aria-label="Filter by visibility">
                  {[
                    { id: 'all', label: `All (${journals.length})` },
                    { id: 'public', label: `Public (${publicCount})` },
                    { id: 'private', label: `Private (${privateCount})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setVisibilityFilter(tab.id)}
                      className={`rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                        visibilityFilter === tab.id
                          ? 'bg-tafera-primary text-tafera-on-primary'
                          : 'bg-tafera-card text-tafera-text-muted hover:text-tafera-text'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredJournals.length === 0 ? (
                <div className="rounded-md border border-tafera-border bg-tafera-card p-4 text-sm text-tafera-text-muted">
                  {journals.length === 0
                    ? 'No scrapbooks yet. Create an album for a trip or a collection of memories.'
                    : `No ${visibilityFilter} scrapbooks yet.`}
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {filteredJournals.map((journal) => (
                    <li
                      key={journal.id}
                      className={`rounded-lg border p-3 transition-colors ${
                        selected?.id === journal.id
                          ? 'border-tafera-primary bg-tafera-card'
                          : 'border-tafera-border/70 bg-tafera-card hover:border-tafera-primary/50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => chooseJournal(journal)}
                        className="w-full text-left"
                        aria-current={selected?.id === journal.id ? 'true' : undefined}
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-tafera-text">
                            {journal.title}
                          </span>
                          <VisibilityBadge isPublic={journal.isPublic} />
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-tafera-text-muted">
                          <span>
                            {journal.imageCount || 0}{' '}
                            {(journal.imageCount || 0) === 1 ? 'photo' : 'photos'}
                          </span>
                          {journal.trip?.title && (
                            <span className="truncate">· {journal.trip.title}</span>
                          )}
                        </span>
                      </button>

                      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-tafera-border/60 pt-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => toggleJournalVisibility(journal)}
                          className="text-xs font-medium text-tafera-primary hover:underline disabled:opacity-50"
                        >
                          {journal.isPublic ? 'Unpublish (make private)' : 'Publish to Scrapbook'}
                        </button>
                        {journal.isPublic && (
                          <Link
                            to={`/scrapbooks/${journal.id}`}
                            className="text-xs text-tafera-text-muted hover:text-tafera-primary hover:underline"
                          >
                            View public
                          </Link>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="min-w-0 rounded-xl border border-tafera-border bg-tafera-surface p-4 sm:p-5">
              {!selected ? (
                <div className="py-12 text-center text-sm text-tafera-text-muted">
                  Choose an album to view, edit visibility, and organize its memories.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="break-words font-heading text-xl font-bold text-tafera-text sm:text-2xl">
                          {selected.title}
                        </h2>
                        <VisibilityBadge isPublic={selected.isPublic} />
                      </div>
                      <p className="mt-1 text-sm text-tafera-text-muted">
                        {selected.description || 'No description yet.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selected.isPublic && (
                        <Link to={`/scrapbooks/${selected.id}`}>
                          <Button size="sm" variant="ghost">
                            View public page
                          </Button>
                        </Link>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={saving}
                        onClick={() => toggleJournalVisibility(selected)}
                      >
                        {selected.isPublic ? 'Make private' : 'Make public'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={saving}
                        onClick={removeJournal}
                      >
                        Delete album
                      </Button>
                    </div>
                  </div>

                  <form
                    onSubmit={submitEdit}
                    aria-label="Edit scrapbook details"
                    className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-tafera-border bg-tafera-bg p-4 sm:grid-cols-2"
                  >
                    <label className="text-xs font-medium text-tafera-text-muted">
                      Album title
                      <input
                        aria-label="Edit album title"
                        className={`${inputClass} mt-1`}
                        value={editTitle}
                        onChange={(event) => setEditTitle(event.target.value)}
                        required
                        maxLength="150"
                      />
                    </label>

                    <label className="text-xs font-medium text-tafera-text-muted">
                      Trip association
                      <select
                        aria-label="Link scrapbook to a trip"
                        className={`${inputClass} mt-1`}
                        value={selected.tripId || ''}
                        onChange={(event) => updateTripLink(event.target.value)}
                        disabled={saving}
                      >
                        <option value="" className="bg-tafera-card text-tafera-text">
                          No trip linked
                        </option>
                        {trips.map((trip) => (
                          <option
                            key={trip.id}
                            value={trip.id}
                            className="bg-tafera-card text-tafera-text"
                          >
                            {trip.title}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-xs font-medium text-tafera-text-muted sm:col-span-2">
                      Description
                      <textarea
                        aria-label="Edit album description"
                        className={`${inputClass} mt-1`}
                        rows="2"
                        maxLength="1000"
                        value={editDescription}
                        onChange={(event) => setEditDescription(event.target.value)}
                      />
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-tafera-text">
                        <input
                          type="checkbox"
                          checked={editIsPublic}
                          onChange={(event) => setEditIsPublic(event.target.checked)}
                          className="h-4 w-4 accent-tafera-primary"
                        />
                        <span>Visible on public Scrapbook</span>
                      </label>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={saving || !editTitle.trim()}
                      >
                        {saving ? 'Saving...' : 'Save changes'}
                      </Button>
                    </div>
                  </form>

                  <form
                    onSubmit={submitImage}
                    className="mt-5 grid grid-cols-1 gap-3 rounded-lg border border-tafera-border bg-tafera-bg p-4 sm:grid-cols-2"
                  >
                    <h3 className="font-semibold text-tafera-text sm:col-span-2">
                      Add a travel photo
                    </h3>
                    <label className="text-sm text-tafera-text-muted sm:col-span-2">
                      Photo (JPEG, PNG or WebP, up to 5 MB)
                      <input
                        className={`${inputClass} mt-1 file:mr-3 file:rounded-md file:border file:border-tafera-border file:bg-tafera-surface file:px-3 file:py-1 file:text-xs file:font-semibold file:text-tafera-text hover:file:bg-tafera-bg`}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        required
                        onChange={(event) => setFile(event.target.files?.[0] || null)}
                      />
                    </label>
                    {previewUrl && (
                      <div className="sm:col-span-2">
                        <img
                          className="max-h-56 max-w-full rounded-md object-contain"
                          src={previewUrl}
                          alt="Selected photo preview"
                        />
                      </div>
                    )}
                    <label className="text-sm text-tafera-text-muted">
                      Caption
                      <input
                        className={`${inputClass} mt-1`}
                        value={caption}
                        maxLength="1000"
                        onChange={(event) => setCaption(event.target.value)}
                      />
                    </label>
                    <label className="text-sm text-tafera-text-muted">
                      Date taken
                      <input
                        className={`${inputClass} mt-1`}
                        type="date"
                        value={takenAt}
                        onChange={(event) => setTakenAt(event.target.value)}
                      />
                    </label>
                    <label className="text-sm text-tafera-text-muted sm:col-span-2">
                      Image description for accessibility
                      <input
                        className={`${inputClass} mt-1`}
                        value={altText}
                        maxLength="255"
                        onChange={(event) => setAltText(event.target.value)}
                      />
                    </label>
                    <div className="sm:col-span-2">
                      <Button type="submit" disabled={saving || !file}>
                        {saving ? 'Uploading...' : 'Upload photo'}
                      </Button>
                    </div>
                  </form>

                  <div className="mt-5">
                    <h3 className="mb-3 font-semibold text-tafera-text">
                      Memories ({selected.images?.length || 0}/50)
                    </h3>
                    {!selected.images?.length ? (
                      <p className="rounded-md border border-tafera-border bg-tafera-card p-4 text-sm text-tafera-text-muted">
                        No photos in this album yet. Your first upload becomes its cover photo.
                      </p>
                    ) : (
                      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {[...selected.images]
                          .sort((a, b) => a.displayOrder - b.displayOrder)
                          .map((image, index, ordered) => (
                            <li
                              key={image.id}
                              className="min-w-0 overflow-hidden rounded-md border border-tafera-border bg-tafera-card"
                            >
                              <img
                                src={image.imageUrl}
                                alt={image.altText || image.caption || 'Travel memory'}
                                className="aspect-video w-full object-cover"
                                loading="lazy"
                              />
                              <div className="space-y-2 p-3">
                                <p className="break-words text-sm text-tafera-text">
                                  {image.caption || 'No caption'}
                                </p>
                                <p className="text-xs text-tafera-text-muted">
                                  {image.takenAt
                                    ? new Date(image.takenAt).toLocaleDateString()
                                    : 'Date not recorded'}
                                  {image.isCover ? ' · Cover' : ''}
                                </p>
                                <div className="flex flex-wrap gap-1">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    aria-label="Edit photo caption and date"
                                    onClick={() => {
                                      const nextCaption = window.prompt(
                                        'Photo caption',
                                        image.caption || '',
                                      )
                                      if (nextCaption === null) return
                                      const nextDate = window.prompt(
                                        'Date taken (YYYY-MM-DD)',
                                        imageDate(image.takenAt),
                                      )
                                      if (nextDate === null) return
                                      const changes = {
                                        caption: nextCaption.trim() || undefined,
                                      }
                                      if (nextDate.trim()) {
                                        changes.takenAt = nextDate.trim()
                                      } else if (image.takenAt) {
                                        changes.takenAt = imageDate(image.takenAt)
                                      }
                                      saveImage(image, changes)
                                    }}
                                  >
                                    Edit details
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={saving || index === 0}
                                    onClick={() => moveImage(image, -1)}
                                  >
                                    Move earlier
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={saving || index === ordered.length - 1}
                                    onClick={() => moveImage(image, 1)}
                                  >
                                    Move later
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={saving || image.isCover}
                                    onClick={() => saveImage(image, { isCover: true })}
                                  >
                                    Set cover
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={saving}
                                    onClick={() => removeImage(image)}
                                  >
                                    Delete photo
                                  </Button>
                                </div>
                              </div>
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </section>
          </div>
        </>
      )}
    </main>
  )
}
