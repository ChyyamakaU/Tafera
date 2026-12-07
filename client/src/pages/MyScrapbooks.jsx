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
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function imageDate(takenAt) {
  if (!takenAt) return ''
  return String(takenAt).slice(0, 10)
}

function VisibilityBadge({ isPublic }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-3 py-0.5 text-xs font-semibold ${
        isPublic
          ? 'bg-[#E1EFE6] text-[#14362B]'
          : 'border border-[#E8E4DA] bg-[#FAF8F3] text-[#4A5550]'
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
      <main className="min-h-screen bg-[#FAF8F3] py-12 sm:py-16">
        <div className="app-container">
          <div
            className="h-44 animate-pulse rounded-3xl border border-[#E8E4DA] bg-[#ECE7DC]"
            aria-label="Loading your scrapbooks"
          />
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#FAF8F3] py-12 sm:py-16">
      <div className="app-container">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-5 sm:mb-10">
          <div className="max-w-2xl">
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Personal collection
            </p>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl">
              My Scrapbook
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Keep your private travel albums organized, or publish favourites to the public Tafera Scrapbook.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/scrapbooks">
              <Button
                variant="outline"
                className="border-[#E8E4DA] bg-white px-5 py-2.5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                Explore public Scrapbook
              </Button>
            </Link>
            {isAuthenticated && (
              <Button
                variant="accent"
                onClick={() => setShowCreate((value) => !value)}
                className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
              >
                {showCreate ? 'Cancel' : 'Create scrapbook'}
              </Button>
            )}
          </div>
        </header>

        {!isAuthenticated ? (
          <section className="mx-auto max-w-xl rounded-3xl border border-[#E8E4DA] bg-white p-8 text-center shadow-sm">
            <p className="text-sm leading-relaxed text-[#4A5550]">
              Sign in to create and manage your personal travel scrapbooks.
            </p>
            <Link to="/login" className="mt-5 inline-block">
              <Button
                variant="accent"
                className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
              >
                Sign in
              </Button>
            </Link>
          </section>
        ) : (
          <>
            {error && (
              <div
                role="alert"
                className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
              >
                <span>{error}</span>
                <button
                  type="button"
                  className="font-semibold text-[#14362B] underline hover:text-[#F26744]"
                  onClick={loadJournals}
                >
                  Retry
                </button>
              </div>
            )}

            {showCreate && (
              <form
                onSubmit={submitCreate}
                className="mb-8 grid grid-cols-1 gap-4 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:grid-cols-2 sm:p-7"
              >
                <label className="text-sm font-semibold text-[#14362B]">
                  Album title
                  <input
                    className={`${inputClass} mt-1.5 font-normal`}
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    required
                    maxLength="150"
                  />
                </label>

                <label className="text-sm font-semibold text-[#14362B]">
                  Link a personal trip (optional)
                  <select
                    className={`${inputClass} mt-1.5 font-normal`}
                    value={tripId}
                    onChange={(event) => setTripId(event.target.value)}
                  >
                    <option value="" className="bg-white text-[#14362B]">
                      No trip linked
                    </option>
                    {trips.map((trip) => (
                      <option key={trip.id} value={trip.id} className="bg-white text-[#14362B]">
                        {trip.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="text-sm font-semibold text-[#14362B] sm:col-span-2">
                  Description
                  <textarea
                    className={`${inputClass} mt-1.5 font-normal`}
                    rows="2"
                    maxLength="1000"
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </label>

                <div className="sm:col-span-2">
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4">
                    <input
                      type="checkbox"
                      checked={createIsPublic}
                      onChange={(event) => setCreateIsPublic(event.target.checked)}
                      className="mt-1 h-4 w-4 accent-[#14362B]"
                    />
                    <span className="text-sm">
                      <span className="block font-semibold text-[#14362B]">
                        Publish to the public Scrapbook feed
                      </span>
                      <span className="mt-0.5 block text-xs text-[#4A5550]">
                        {createIsPublic
                          ? 'Public — anyone on Tafera can view this scrapbook.'
                          : 'Private by default — only you can view this scrapbook until you publish it.'}
                      </span>
                    </span>
                  </label>
                </div>

                <div className="sm:col-span-2">
                  <Button
                    type="submit"
                    variant="accent"
                    disabled={saving || !title.trim()}
                    className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                  >
                    {saving ? 'Creating...' : 'Create scrapbook'}
                  </Button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.8fr)]">
              <section
                aria-label="Your scrapbooks"
                className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm sm:p-6"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-heading text-xl font-semibold tracking-tight text-[#14362B]">
                    Your albums ({journals.length})
                  </h2>
                  <div className="flex items-center gap-1.5" role="group" aria-label="Filter by visibility">
                    {[
                      { id: 'all', label: `All (${journals.length})` },
                      { id: 'public', label: `Public (${publicCount})` },
                      { id: 'private', label: `Private (${privateCount})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setVisibilityFilter(tab.id)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                          visibilityFilter === tab.id
                            ? 'bg-[#E1EFE6] text-[#14362B]'
                            : 'border border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#14362B]/30 hover:text-[#14362B]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredJournals.length === 0 ? (
                  <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5 text-sm text-[#4A5550]">
                    {journals.length === 0
                      ? 'No scrapbooks yet. Create an album for a trip or a collection of memories.'
                      : `No ${visibilityFilter} scrapbooks yet.`}
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {filteredJournals.map((journal) => (
                      <li
                        key={journal.id}
                        className={`rounded-2xl border p-4 transition-colors ${
                          selected?.id === journal.id
                            ? 'border-[#14362B] bg-[#FAF8F3] shadow-sm'
                            : 'border-[#E8E4DA] bg-white hover:border-[#14362B]/35'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => chooseJournal(journal)}
                          className="w-full text-left"
                          aria-current={selected?.id === journal.id ? 'true' : undefined}
                        >
                          <span className="flex items-start justify-between gap-2">
                            <span className="font-heading text-base font-semibold text-[#14362B]">
                              {journal.title}
                            </span>
                            <VisibilityBadge isPublic={journal.isPublic} />
                          </span>
                          <span className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#4A5550]">
                            <span>
                              {journal.imageCount || 0}{' '}
                              {(journal.imageCount || 0) === 1 ? 'photo' : 'photos'}
                            </span>
                            {journal.trip?.title && (
                              <span className="truncate">· {journal.trip.title}</span>
                            )}
                          </span>
                        </button>

                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#E8E4DA] pt-2.5">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => toggleJournalVisibility(journal)}
                            className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline disabled:opacity-50"
                          >
                            {journal.isPublic ? 'Unpublish (make private)' : 'Publish to Scrapbook'}
                          </button>
                          {journal.isPublic && (
                            <Link
                              to={`/scrapbooks/${journal.id}`}
                              className="text-xs font-medium text-[#4A5550] hover:text-[#14362B] hover:underline"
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

              <section className="min-w-0 rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm sm:p-7">
                {!selected ? (
                  <div className="py-16 text-center">
                    <span
                      aria-hidden="true"
                      className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] text-[#F5C761] shadow-sm"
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
                    <p className="text-sm text-[#4A5550]">
                      Choose an album to view, edit visibility, and organize its memories.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h2 className="break-words font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
                            {selected.title}
                          </h2>
                          <VisibilityBadge isPublic={selected.isPublic} />
                        </div>
                        <p className="mt-1.5 text-sm leading-relaxed text-[#4A5550]">
                          {selected.description || 'No description yet.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {selected.isPublic && (
                          <Link to={`/scrapbooks/${selected.id}`}>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-[#14362B] hover:bg-[#E1EFE6]"
                            >
                              View public page
                            </Button>
                          </Link>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={saving}
                          onClick={() => toggleJournalVisibility(selected)}
                          className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                        >
                          {selected.isPublic ? 'Make private' : 'Make public'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={saving}
                          onClick={removeJournal}
                          className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                        >
                          Delete album
                        </Button>
                      </div>
                    </div>

                    <form
                      onSubmit={submitEdit}
                      aria-label="Edit scrapbook details"
                      className="mt-5 grid grid-cols-1 gap-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5 sm:grid-cols-2"
                    >
                      <label className="text-xs font-semibold text-[#14362B]">
                        Album title
                        <input
                          aria-label="Edit album title"
                          className={`${inputClass} mt-1.5 font-normal`}
                          value={editTitle}
                          onChange={(event) => setEditTitle(event.target.value)}
                          required
                          maxLength="150"
                        />
                      </label>

                      <label className="text-xs font-semibold text-[#14362B]">
                        Trip association
                        <select
                          aria-label="Link scrapbook to a trip"
                          className={`${inputClass} mt-1.5 font-normal`}
                          value={selected.tripId || ''}
                          onChange={(event) => updateTripLink(event.target.value)}
                          disabled={saving}
                        >
                          <option value="" className="bg-white text-[#14362B]">
                            No trip linked
                          </option>
                          {trips.map((trip) => (
                            <option
                              key={trip.id}
                              value={trip.id}
                              className="bg-white text-[#14362B]"
                            >
                              {trip.title}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-xs font-semibold text-[#14362B] sm:col-span-2">
                        Description
                        <textarea
                          aria-label="Edit album description"
                          className={`${inputClass} mt-1.5 font-normal`}
                          rows="2"
                          maxLength="1000"
                          value={editDescription}
                          onChange={(event) => setEditDescription(event.target.value)}
                        />
                      </label>

                      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#14362B]">
                          <input
                            type="checkbox"
                            checked={editIsPublic}
                            onChange={(event) => setEditIsPublic(event.target.checked)}
                            className="h-4 w-4 accent-[#14362B]"
                          />
                          <span>Visible on public Scrapbook</span>
                        </label>
                        <Button
                          type="submit"
                          size="sm"
                          variant="accent"
                          disabled={saving || !editTitle.trim()}
                          className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                        >
                          {saving ? 'Saving...' : 'Save changes'}
                        </Button>
                      </div>
                    </form>

                    <form
                      onSubmit={submitImage}
                      className="mt-6 grid grid-cols-1 gap-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5 sm:grid-cols-2"
                    >
                      <h3 className="font-heading text-lg font-semibold text-[#14362B] sm:col-span-2">
                        Add a travel photo
                      </h3>
                      <label className="block rounded-2xl border-2 border-dashed border-[#D8D2C5] bg-white p-4 text-sm font-medium text-[#14362B] sm:col-span-2">
                        Photo (JPEG, PNG or WebP, up to 5 MB)
                        <input
                          className="mt-2 block w-full text-sm text-[#4A5550] file:mr-3 file:rounded-full file:border file:border-[#E8E4DA] file:bg-[#E1EFE6] file:px-4 file:py-1.5 file:text-xs file:font-semibold file:text-[#14362B] hover:file:bg-[#14362B] hover:file:text-white"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          required
                          onChange={(event) => setFile(event.target.files?.[0] || null)}
                        />
                      </label>
                      {previewUrl && (
                        <div className="sm:col-span-2">
                          <img
                            className="max-h-56 max-w-full rounded-2xl border border-[#E8E4DA] object-contain"
                            src={previewUrl}
                            alt="Selected photo preview"
                          />
                        </div>
                      )}
                      <label className="text-sm font-medium text-[#14362B]">
                        Caption
                        <input
                          className={`${inputClass} mt-1.5 font-normal`}
                          value={caption}
                          maxLength="1000"
                          onChange={(event) => setCaption(event.target.value)}
                        />
                      </label>
                      <label className="text-sm font-medium text-[#14362B]">
                        Date taken
                        <input
                          className={`${inputClass} mt-1.5 font-normal`}
                          type="date"
                          value={takenAt}
                          onChange={(event) => setTakenAt(event.target.value)}
                        />
                      </label>
                      <label className="text-sm font-medium text-[#14362B] sm:col-span-2">
                        Image description for accessibility
                        <input
                          className={`${inputClass} mt-1.5 font-normal`}
                          value={altText}
                          maxLength="255"
                          onChange={(event) => setAltText(event.target.value)}
                        />
                      </label>
                      <div className="sm:col-span-2">
                        <Button
                          type="submit"
                          variant="accent"
                          disabled={saving || !file}
                          className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                        >
                          {saving ? 'Uploading...' : 'Upload photo'}
                        </Button>
                      </div>
                    </form>

                    <div className="mt-6">
                      <h3 className="mb-3.5 font-heading text-lg font-semibold text-[#14362B]">
                        Memories ({selected.images?.length || 0}/50)
                      </h3>
                      {!selected.images?.length ? (
                        <p className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5 text-sm text-[#4A5550]">
                          No photos in this album yet. Your first upload becomes its cover photo.
                        </p>
                      ) : (
                        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          {[...selected.images]
                            .sort((a, b) => a.displayOrder - b.displayOrder)
                            .map((image, index, ordered) => (
                              <li
                                key={image.id}
                                className="min-w-0 overflow-hidden rounded-2xl border border-[#E8E4DA] bg-white shadow-sm"
                              >
                                <img
                                  src={image.imageUrl}
                                  alt={image.altText || image.caption || 'Travel memory'}
                                  className="aspect-video w-full object-cover"
                                  loading="lazy"
                                />
                                <div className="space-y-2 p-4">
                                  <p className="break-words text-sm text-[#14362B]">
                                    {image.caption || 'No caption'}
                                  </p>
                                  <p className="text-xs text-[#4A5550]">
                                    {image.takenAt
                                      ? new Date(image.takenAt).toLocaleDateString()
                                      : 'Date not recorded'}
                                    {image.isCover ? ' · Cover' : ''}
                                  </p>
                                  <div className="flex flex-wrap gap-1 pt-1">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      aria-label="Edit photo caption and date"
                                      className="text-[#14362B] hover:bg-[#E1EFE6]"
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
                                      className="text-[#4A5550] hover:bg-[#FAF8F3] hover:text-[#14362B]"
                                    >
                                      Move earlier
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      disabled={saving || index === ordered.length - 1}
                                      onClick={() => moveImage(image, 1)}
                                      className="text-[#4A5550] hover:bg-[#FAF8F3] hover:text-[#14362B]"
                                    >
                                      Move later
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      disabled={saving || image.isCover}
                                      onClick={() => saveImage(image, { isCover: true })}
                                      className="text-[#14362B] hover:bg-[#E1EFE6]"
                                    >
                                      Set cover
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      disabled={saving}
                                      onClick={() => removeImage(image)}
                                      className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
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
      </div>
    </main>
  )
}
