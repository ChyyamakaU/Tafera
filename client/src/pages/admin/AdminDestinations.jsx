import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import {
  createAdminDestination,
  deleteAdminDestination,
  deleteAdminDestinationPhoto,
  fetchAdminDestinationPhotos,
  fetchAdminDestinations,
  setDestinationCoverImage,
  updateAdminDestination,
  uploadAdminDestinationPhoto,
} from '../../services/admin'
import { getErrorMessage } from '../../services/errors'
import {
  NIGERIAN_STATES,
  getCapitalForState,
  getStateCapitalMismatch,
  isNigeriaCountry,
  normalizeStateName,
  resolveCityOnStateChange,
} from '../../constants/nigeriaStates'

const inputClass =
  'mt-1 w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

const readOnlyCapitalClass =
  'mt-1 w-full rounded-xl border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#4A5550] cursor-not-allowed focus:outline-none'

const emptyForm = {
  name: '',
  country: 'Nigeria',
  state: '',
  location: '',
  description: '',
  latitude: '',
  longitude: '',
  featured: false,
  status: 'published',
}

export default function AdminDestinations() {
  const [activeTab, setActiveTab] = useState('destinations')
  const [destinations, setDestinations] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [filters, setFilters] = useState({ search: '', status: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  // Create / edit destination form
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)

  // Destination images drawer
  const [managingImagesFor, setManagingImagesFor] = useState(null)
  const [photoFile, setPhotoFile] = useState(null)
  const [photoCaption, setPhotoCaption] = useState('')
  const [uploadingPhoto, setUploadingPhoto] = useState(false)

  // Community photos tab
  const [communityPhotos, setCommunityPhotos] = useState([])
  const [photosLoading, setPhotosLoading] = useState(false)

  const loadDestinations = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchAdminDestinations({
        page,
        limit: 15,
        search: filters.search,
        status: filters.status,
      })
      setDestinations(result.destinations || [])
      setPagination(result.pagination || null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [page, filters])

  const loadCommunityPhotos = useCallback(async () => {
    setPhotosLoading(true)
    setError(null)
    try {
      const result = await fetchAdminDestinationPhotos({ page: 1, limit: 30 })
      setCommunityPhotos(result.photos || [])
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setPhotosLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDestinations()
  }, [loadDestinations])

  useEffect(() => {
    if (activeTab === 'photos') {
      loadCommunityPhotos()
    }
  }, [activeTab, loadCommunityPhotos])

  const openCreate = () => {
    setEditingId(null)
    setForm(emptyForm)
    setShowForm(true)
    setError(null)
  }

  const openEdit = (dest) => {
    setEditingId(dest.id)
    const destCountry = dest.country || ''
    const normalizedState = isNigeriaCountry(destCountry)
      ? normalizeStateName(dest.state) || dest.state || ''
      : dest.state || ''
    setForm({
      name: dest.name || '',
      country: destCountry,
      state: normalizedState,
      location: dest.location || '',
      description: dest.description || '',
      latitude: dest.latitude ?? '',
      longitude: dest.longitude ?? '',
      featured: Boolean(dest.featured),
      status: dest.status || 'published',
    })
    setShowForm(true)
    setError(null)
  }

  const handleSaveDestination = async (event) => {
    event.preventDefault()
    setError(null)
    setNotice(null)

    const countryValue = form.country.trim()
    if (isNigeriaCountry(countryValue) && form.state.trim()) {
      const canonicalState = normalizeStateName(form.state)
      if (!canonicalState) {
        setError('Select a valid Nigerian state or Federal Capital Territory.')
        return
      }
      if (form.location.trim()) {
        const mismatch = getStateCapitalMismatch(canonicalState, form.location, {
          allowCommaLocation: true,
        })
        if (mismatch) {
          setError(mismatch.message)
          return
        }
      }
    }

    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        country: form.country.trim(),
        state: form.state.trim() || null,
        location: form.location.trim() || null,
        description: form.description.trim(),
        latitude: form.latitude === '' ? null : Number(form.latitude),
        longitude: form.longitude === '' ? null : Number(form.longitude),
        featured: Boolean(form.featured),
        status: form.status,
      }

      if (editingId) {
        const updated = await updateAdminDestination(editingId, payload)
        setDestinations((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        )
        setNotice(`Updated destination “${updated.name}”.`)
      } else {
        const created = await createAdminDestination(payload)
        setDestinations((current) => [created, ...current])
        setNotice(`Created destination “${created.name}”.`)
      }
      setShowForm(false)
      setEditingId(null)
      setForm(emptyForm)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleTogglePublish = async (dest) => {
    const nextStatus = dest.status === 'published' ? 'draft' : 'published'
    setBusyId(dest.id)
    setError(null)
    setNotice(null)
    try {
      const updated = await updateAdminDestination(dest.id, { status: nextStatus })
      setDestinations((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      setNotice(
        nextStatus === 'published'
          ? `Published “${updated.name}”.`
          : `Unpublished “${updated.name}” (now draft).`,
      )
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteDestination = async (dest) => {
    if (!window.confirm(`Delete destination “${dest.name}”?`)) return
    setBusyId(dest.id)
    setError(null)
    setNotice(null)
    try {
      await deleteAdminDestination(dest.id)
      setDestinations((current) => current.filter((item) => item.id !== dest.id))
      setNotice(`Deleted “${dest.name}”.`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const handleUploadPhoto = async (event) => {
    event.preventDefault()
    if (!managingImagesFor || !photoFile) return
    setUploadingPhoto(true)
    setError(null)
    try {
      await uploadAdminDestinationPhoto(managingImagesFor.id, {
        file: photoFile,
        caption: photoCaption.trim(),
      })
      setPhotoFile(null)
      setPhotoCaption('')
      await loadDestinations()
      const refreshed = await fetchAdminDestinations({ page, limit: 15, ...filters })
      const updatedDest = (refreshed.destinations || []).find(
        (d) => d.id === managingImagesFor.id,
      )
      if (updatedDest) setManagingImagesFor(updatedDest)
      setNotice('Uploaded destination photo.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleSetCover = async (destinationId, imageId) => {
    setBusyId(imageId)
    setError(null)
    try {
      await setDestinationCoverImage(destinationId, imageId)
      await loadDestinations()
      setManagingImagesFor((current) =>
        current
          ? {
              ...current,
              images: (current.images || []).map((img) => ({
                ...img,
                isCover: img.id === imageId,
              })),
            }
          : null,
      )
      setNotice('Updated cover image.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const handleRemovePhoto = async (destinationId, imageId) => {
    if (!window.confirm('Remove this destination photo?')) return
    setBusyId(imageId)
    setError(null)
    try {
      await deleteAdminDestinationPhoto(destinationId, imageId, 'Removed by admin')
      setCommunityPhotos((current) => current.filter((p) => p.id !== imageId))
      setManagingImagesFor((current) =>
        current
          ? {
              ...current,
              images: (current.images || []).filter((img) => img.id !== imageId),
            }
          : null,
      )
      setDestinations((current) =>
        current.map((dest) =>
          dest.id === destinationId
            ? {
                ...dest,
                images: (dest.images || []).filter((img) => img.id !== imageId),
                imageCount: Math.max(0, (dest.imageCount || 1) - 1),
              }
            : dest,
        ),
      )
      setNotice('Removed destination photo.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#14362B]">
            Destination management
          </p>
          <h1 className="mt-2 font-heading text-2xl font-bold text-[#14362B] sm:text-3xl">
            Destinations &amp; Photos
          </h1>
          <p className="mt-1 text-sm text-[#4A5550]">
            Create, edit, publish/unpublish destinations, and review community-contributed photos.
          </p>
        </div>
        <Button
          type="button"
          variant="accent"
          className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
          onClick={openCreate}
        >
          + New destination
        </Button>
      </header>

      <div role="tablist" className="flex gap-2 border-b border-[#E8E4DA]">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'destinations'}
          onClick={() => setActiveTab('destinations')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === 'destinations'
              ? 'border-[#14362B] text-[#14362B]'
              : 'border-transparent text-[#4A5550] hover:text-[#14362B]'
          }`}
        >
          Destinations
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'photos'}
          onClick={() => setActiveTab('photos')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === 'photos'
              ? 'border-[#14362B] text-[#14362B]'
              : 'border-transparent text-[#4A5550] hover:text-[#14362B]'
          }`}
        >
          Community Photos
        </button>
      </div>

      {error && (
        <div role="alert" className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm text-[#14362B]">
          {notice}
        </div>
      )}

      {showForm && (
        <section
          aria-label={editingId ? 'Edit destination' : 'Create destination'}
          className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm"
        >
          <h2 className="mb-4 font-heading text-lg font-bold text-[#14362B]">
            {editingId ? 'Edit destination' : 'Create destination'}
          </h2>
          <form onSubmit={handleSaveDestination} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="text-xs font-semibold text-[#14362B]">
              Destination name
              <input
                required
                className={inputClass}
                value={form.name}
                onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))}
                placeholder="Yankari Game Reserve"
              />
            </label>
            <label className="text-xs font-semibold text-[#14362B]">
              Country
              <input
                required
                className={inputClass}
                value={form.country}
                onChange={(e) => setForm((c) => ({ ...c, country: e.target.value }))}
                placeholder="Nigeria"
              />
            </label>
            <label className="text-xs font-semibold text-[#14362B]">
              State / region
              {isNigeriaCountry(form.country) ? (
                <>
                  <select
                    className={inputClass}
                    value={form.state}
                    onChange={(e) => {
                      const nextState = e.target.value
                      setError(null)
                      setForm((c) => ({
                        ...c,
                        state: nextState,
                        location: resolveCityOnStateChange(c.state, nextState, c.location),
                      }))
                    }}
                  >
                    <option value="" className="bg-white text-[#14362B]">
                      Select a Nigerian state
                    </option>
                    {form.state && !normalizeStateName(form.state) && (
                      <option value={form.state} className="bg-white text-[#B83B1D]">
                        {form.state} (legacy — select a valid Nigerian state)
                      </option>
                    )}
                    {NIGERIAN_STATES.map((stateName) => (
                      <option key={stateName} value={stateName} className="bg-white text-[#14362B]">
                        {stateName}
                      </option>
                    ))}
                  </select>
                  {form.state && !normalizeStateName(form.state) && (
                    <span className="mt-1 block text-[11px] font-normal text-[#B83B1D]">
                      Please pick a valid Nigerian state from the list before saving.
                    </span>
                  )}
                </>
              ) : (
                <input
                  className={inputClass}
                  value={form.state}
                  onChange={(e) => setForm((c) => ({ ...c, state: e.target.value }))}
                  placeholder="Region or province"
                />
              )}
            </label>
            {isNigeriaCountry(form.country) && (
              <div>
                <label htmlFor="admin-dest-state-capital" className="block text-xs font-semibold text-[#14362B]">
                  State capital
                </label>
                <input
                  id="admin-dest-state-capital"
                  type="text"
                  readOnly
                  value={getCapitalForState(form.state) || ''}
                  placeholder="Select a state first"
                  className={readOnlyCapitalClass}
                />
                <p className="mt-1 text-[11px] font-normal text-[#4A5550]">
                  Automatically matched to the selected state
                </p>
              </div>
            )}
            <label
              className={`text-xs font-semibold text-[#14362B] ${
                isNigeriaCountry(form.country) ? 'sm:col-span-2' : ''
              }`}
            >
              Location label
              <input
                className={inputClass}
                value={form.location}
                onChange={(e) => {
                  setError(null)
                  setForm((c) => ({ ...c, location: e.target.value }))
                }}
                placeholder="Alkaleri, Bauchi State"
              />
            </label>
            <label className="text-xs font-semibold text-[#14362B] sm:col-span-2">
              Description
              <textarea
                required
                rows="3"
                className={inputClass}
                value={form.description}
                onChange={(e) => setForm((c) => ({ ...c, description: e.target.value }))}
                placeholder="Highlight key attractions and travel tips — e.g., Wikki Warm Springs, safari drives, local cuisine, and the best dry-season visiting months."
              />
            </label>
            <label className="text-xs font-semibold text-[#14362B]">
              Latitude (optional)
              <input
                type="number"
                step="any"
                className={inputClass}
                value={form.latitude}
                onChange={(e) => setForm((c) => ({ ...c, latitude: e.target.value }))}
              />
            </label>
            <label className="text-xs font-semibold text-[#14362B]">
              Longitude (optional)
              <input
                type="number"
                step="any"
                className={inputClass}
                value={form.longitude}
                onChange={(e) => setForm((c) => ({ ...c, longitude: e.target.value }))}
              />
            </label>
            <label className="text-xs font-semibold text-[#14362B]">
              Visibility
              <select
                className={inputClass}
                value={form.status}
                onChange={(e) => setForm((c) => ({ ...c, status: e.target.value }))}
              >
                <option value="published" className="bg-white text-[#14362B]">Published</option>
                <option value="draft" className="bg-white text-[#14362B]">Draft (Unpublished)</option>
              </select>
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-[#14362B]">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={(e) => setForm((c) => ({ ...c, featured: e.target.checked }))}
              />
              Featured destination
            </label>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button
                type="submit"
                variant="accent"
                className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                disabled={saving}
              >
                {saving ? 'Saving…' : editingId ? 'Save changes' : 'Create destination'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                onClick={() => setShowForm(false)}
              >
                Cancel
              </Button>
            </div>
          </form>
        </section>
      )}

      {activeTab === 'destinations' ? (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setPage(1)
              setFilters((c) => ({ ...c, search: searchInput.trim() }))
            }}
            className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E8E4DA] bg-white p-4 shadow-sm sm:grid-cols-[1.5fr_0.8fr_auto] sm:items-end"
          >
            <label className="text-xs font-semibold text-[#14362B]">
              Search destinations
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Name, country, or state"
                className={inputClass}
              />
            </label>
            <label className="text-xs font-semibold text-[#14362B]">
              Status
              <select
                aria-label="Filter destinations by status"
                value={filters.status}
                onChange={(e) => {
                  setPage(1)
                  setFilters((c) => ({ ...c, status: e.target.value }))
                }}
                className={inputClass}
              >
                <option value="" className="bg-white text-[#14362B]">All statuses</option>
                <option value="published" className="bg-white text-[#14362B]">Published</option>
                <option value="draft" className="bg-white text-[#14362B]">Draft</option>
              </select>
            </label>
            <Button
              type="submit"
              variant="accent"
              className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
            >
              Search
            </Button>
          </form>

          {loading ? (
            <div className="space-y-3" aria-label="Loading destinations">
              {[1, 2, 3].map((row) => (
                <div key={row} className="h-20 animate-pulse rounded-3xl border border-[#E8E4DA] bg-white" />
              ))}
            </div>
          ) : destinations.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-[#E8E4DA] bg-white px-4 py-12 text-center text-sm text-[#4A5550] shadow-sm">
              No destinations found.
            </p>
          ) : (
            <ul className="space-y-3">
              {destinations.map((dest) => (
                <li
                  key={dest.id}
                  className="flex flex-col gap-4 rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-4">
                    {dest.coverImage?.imageUrl ? (
                      <img
                        src={dest.coverImage.imageUrl}
                        alt={dest.name}
                        className="h-16 w-20 shrink-0 rounded-2xl border border-[#E8E4DA] object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] text-[11px] text-[#4A5550]">
                        No photo
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-heading text-base font-bold text-[#14362B]">
                          {dest.name}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            dest.status === 'published'
                              ? 'bg-[#E1EFE6] text-[#14362B]'
                              : 'bg-[#FDF3DC] text-[#8A5A00]'
                          }`}
                        >
                          {dest.status === 'published' ? 'Published' : 'Draft'}
                        </span>
                        {dest.featured && (
                          <span className="rounded-full bg-[#14362B] px-2.5 py-0.5 text-[10px] font-bold text-[#FAF8F3]">
                            Featured
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[#4A5550]">
                        {[dest.state, dest.country].filter(Boolean).join(', ')} · {dest.imageCount || 0} photos
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                      disabled={busyId === dest.id}
                      onClick={() => handleTogglePublish(dest)}
                    >
                      {dest.status === 'published' ? 'Unpublish' : 'Publish'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                      onClick={() => setManagingImagesFor(dest)}
                    >
                      Photos
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => openEdit(dest)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                      disabled={busyId === dest.id}
                      onClick={() => handleDeleteDestination(dest)}
                    >
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                disabled={!pagination.hasPreviousPage}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <span className="text-xs text-[#4A5550]">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                disabled={!pagination.hasNextPage}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      ) : (
        <section aria-label="Community destination photos">
          {photosLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((row) => (
                <div key={row} className="h-56 animate-pulse rounded-3xl border border-[#E8E4DA] bg-white" />
              ))}
            </div>
          ) : communityPhotos.length === 0 ? (
            <p className="rounded-3xl border border-dashed border-[#E8E4DA] bg-white px-4 py-12 text-center text-sm text-[#4A5550] shadow-sm">
              No destination photos available to review.
            </p>
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {communityPhotos.map((photo) => (
                <li
                  key={photo.id}
                  className="flex flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm"
                >
                  <img
                    src={photo.imageUrl}
                    alt={photo.altText || photo.destination?.name || 'Destination photo'}
                    className="aspect-[4/3] w-full object-cover"
                    loading="lazy"
                  />
                  <div className="flex flex-1 flex-col p-4">
                    <p className="font-heading text-sm font-bold text-[#14362B]">
                      {photo.destination?.name || 'Destination'}
                    </p>
                    <p className="text-xs text-[#4A5550]">
                      By {photo.contributor?.fullName || 'Admin'}
                      {photo.isCover ? ' · Cover' : ''}
                    </p>
                    {photo.caption && (
                      <p className="mt-2 line-clamp-2 text-xs text-[#14362B]">
                        {photo.caption}
                      </p>
                    )}
                    <div className="mt-auto flex flex-wrap gap-2 pt-3">
                      {!photo.isCover && photo.destination?.id && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                          disabled={busyId === photo.id}
                          onClick={() => handleSetCover(photo.destination.id, photo.id)}
                        >
                          Set cover
                        </Button>
                      )}
                      {photo.destination?.id && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                          disabled={busyId === photo.id}
                          onClick={() => handleRemovePhoto(photo.destination.id, photo.id)}
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Manage Destination Images Modal */}
      {managingImagesFor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/40 p-4 backdrop-blur-[2px]"
          onClick={() => setManagingImagesFor(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="manage-dest-photos-title"
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E8E4DA] bg-[#FAF8F3] px-6 py-4">
              <h2 id="manage-dest-photos-title" className="font-heading text-lg font-bold text-[#14362B]">
                Photos — {managingImagesFor.name}
              </h2>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                onClick={() => setManagingImagesFor(null)}
              >
                Close
              </Button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              <form
                onSubmit={handleUploadPhoto}
                className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4 sm:grid-cols-2"
              >
                <label className="text-xs font-semibold text-[#14362B]">
                  Upload photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    required
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                    className={inputClass}
                  />
                </label>
                <label className="text-xs font-semibold text-[#14362B]">
                  Caption (optional)
                  <input
                    type="text"
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    placeholder="Photo description"
                    className={inputClass}
                  />
                </label>
                <div className="sm:col-span-2">
                  <Button
                    type="submit"
                    size="sm"
                    variant="accent"
                    className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                    disabled={uploadingPhoto || !photoFile}
                  >
                    {uploadingPhoto ? 'Uploading…' : 'Upload image'}
                  </Button>
                </div>
              </form>

              {!managingImagesFor.images?.length ? (
                <p className="text-center text-sm text-[#4A5550]">No photos uploaded yet.</p>
              ) : (
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {managingImagesFor.images.map((img) => (
                    <li key={img.id} className="overflow-hidden rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]">
                      <img src={img.imageUrl} alt={img.altText || managingImagesFor.name} className="aspect-video w-full object-cover" />
                      <div className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                        <span className="text-[#4A5550]">
                          {img.isCover ? 'Cover image' : img.contributor?.fullName || 'Gallery'}
                        </span>
                        <div className="flex gap-1.5">
                          {!img.isCover && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                              disabled={busyId === img.id}
                              onClick={() => handleSetCover(managingImagesFor.id, img.id)}
                            >
                              Set cover
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                            disabled={busyId === img.id}
                            onClick={() => handleRemovePhoto(managingImagesFor.id, img.id)}
                          >
                            Remove
                          </Button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
