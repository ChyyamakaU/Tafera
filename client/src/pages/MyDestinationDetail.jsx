import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import {
  NIGERIAN_STATES,
  getCapitalForState,
  getStateCapitalMismatch,
  isNigeriaCountry,
  normalizeStateName,
  resolveCityOnStateChange,
} from '../constants/nigeriaStates'
import { getErrorMessage } from '../services/errors'
import {
  BUDGET_TIER_OPTIONS,
  ROAD_ACCESS_OPTIONS,
} from '../utils/destinationMetadata'
import {
  deleteDestination,
  deleteDestinationImage,
  fetchMyDestination,
  updateDestination,
  uploadDestinationImage,
} from '../services/destinations'

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const inputClass =
  'mt-1.5 w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm font-normal text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

const readOnlyCapitalClass =
  'mt-1.5 w-full rounded-xl border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-2.5 text-sm font-normal text-[#4A5550] cursor-not-allowed focus:outline-none'

const formatUploadDate = (value) => {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const destinationLocation = (destination) => {
  if (destination.location) return destination.location
  if (destination.state) return `${destination.state}, ${destination.country}`
  return destination.country || ''
}

export default function MyDestinationDetail() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const [destination, setDestination] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [deletingId, setDeletingId] = useState(null)
  const [deletingDestination, setDeletingDestination] = useState(false)
  const [savingDetails, setSavingDetails] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [actionError, setActionError] = useState('')
  const [actionSuccess, setActionSuccess] = useState('')

  const [editForm, setEditForm] = useState({
    name: '',
    country: 'Nigeria',
    state: '',
    location: '',
    description: '',
    budgetTier: '',
    bestSeason: '',
    roadAccess: '',
    localGuideRecommended: false,
  })
  const [photoFile, setPhotoFile] = useState(null)
  const [photoCaption, setPhotoCaption] = useState('')

  useEffect(() => {
    let active = true

    setLoading(true)
    setError(null)
    fetchMyDestination(slug)
      .then((result) => {
        if (active) {
          setDestination(result)
          const loadedCountry = result.country || 'Nigeria'
          const normalizedState = isNigeriaCountry(loadedCountry)
            ? normalizeStateName(result.state) || result.state || ''
            : result.state || ''
          setEditForm({
            name: result.name || '',
            country: loadedCountry,
            state: normalizedState,
            location: result.location || '',
            description: result.description || '',
            budgetTier: result.budgetTier || '',
            bestSeason: result.bestSeason || '',
            roadAccess: result.roadAccess || '',
            localGuideRecommended: Boolean(result.localGuideRecommended),
          })
        }
      })
      .catch((err) => {
        if (active) setError(err.message || 'This destination could not be loaded.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [slug])

  const submitDetails = async (event) => {
    event.preventDefault()
    if (!destination) return
    setActionError('')
    setActionSuccess('')

    const countryValue = editForm.country.trim() || 'Nigeria'
    if (isNigeriaCountry(countryValue) && editForm.state.trim()) {
      const canonicalState = normalizeStateName(editForm.state)
      if (!canonicalState) {
        setActionError('Select a valid Nigerian state or Federal Capital Territory.')
        return
      }
      if (editForm.location.trim()) {
        const mismatch = getStateCapitalMismatch(canonicalState, editForm.location, {
          allowCommaLocation: true,
        })
        if (mismatch) {
          setActionError(mismatch.message)
          return
        }
      }
    }

    setSavingDetails(true)
    try {
      const updated = await updateDestination(destination.id, {
        name: editForm.name.trim(),
        country: editForm.country.trim() || 'Nigeria',
        state: editForm.state.trim() || null,
        location: editForm.location.trim() || null,
        description: editForm.description.trim(),
        budgetTier: editForm.budgetTier || null,
        bestSeason: editForm.bestSeason.trim() || null,
        roadAccess: editForm.roadAccess || null,
        localGuideRecommended: Boolean(editForm.localGuideRecommended),
      })
      setDestination((current) => ({
        ...current,
        ...updated,
        isCreator: true,
        images: current.images || [],
        contributedPhotoCount: current.contributedPhotoCount ?? (current.images?.length || 0),
      }))
      setActionSuccess('Destination details updated on Explore.')
      if (updated.slug && updated.slug !== slug) {
        navigate(`/my-destinations/${updated.slug}`, { replace: true })
      }
    } catch (err) {
      setActionError(getErrorMessage(err))
    } finally {
      setSavingDetails(false)
    }
  }

  const handleDeleteDestination = async () => {
    if (!destination) return
    if (!window.confirm(`Delete "${destination.name}" permanently from Tafera Explore?`)) {
      return
    }
    setDeletingDestination(true)
    setActionError('')
    try {
      await deleteDestination(destination.id)
      navigate('/my-destinations', { replace: true })
    } catch (err) {
      setActionError(getErrorMessage(err))
      setDeletingDestination(false)
    }
  }

  const submitPhoto = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    if (!photoFile || !destination) return
    if (!ACCEPTED_IMAGE_TYPES.includes(photoFile.type) || photoFile.size > MAX_IMAGE_BYTES) {
      setActionError('Choose a JPEG, PNG or WebP photo no larger than 5 MB.')
      return
    }
    setUploadingPhoto(true)
    setActionError('')
    setActionSuccess('')
    try {
      const image = await uploadDestinationImage(destination.id, {
        file: photoFile,
        caption: photoCaption,
      })
      setDestination((current) => {
        const images = [...(current.images || []), image]
        return { ...current, images, contributedPhotoCount: images.length }
      })
      setPhotoFile(null)
      setPhotoCaption('')
      setActionSuccess('Your photo was added to this destination on Explore.')
      form.reset()
    } catch (err) {
      setActionError(getErrorMessage(err))
    } finally {
      setUploadingPhoto(false)
    }
  }

  const removePhoto = async (image) => {
    setDeletingId(image.id)
    setActionError('')
    setActionSuccess('')
    try {
      await deleteDestinationImage(destination.id, image.id)
      setDestination((current) => {
        const images = (current.images || []).filter((item) => item.id !== image.id)
        return { ...current, images, contributedPhotoCount: images.length }
      })
      setActionSuccess('Your photo was removed from this destination.')
    } catch (err) {
      setActionError(err.message || 'This photo could not be deleted. Please try again.')
    } finally {
      setDeletingId(null)
    }
  }

  if (loading) {
    return (
      <section className="min-h-svh bg-[#FAF8F3] py-12 sm:py-16">
        <div className="app-container">
          <div className="h-8 w-56 animate-pulse rounded-full bg-[#ECE7DC]" />
          <div className="mt-4 h-4 w-40 animate-pulse rounded bg-[#E5DFD2]" />
          <div className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div key={item} className="aspect-[4/3] animate-pulse rounded-3xl border border-[#E8E4DA] bg-white" />
            ))}
          </div>
        </div>
      </section>
    )
  }

  if (error || !destination) {
    return (
      <section className="min-h-svh bg-[#FAF8F3] py-12 sm:py-16">
        <div className="app-container">
          <div className="mx-auto max-w-xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-16 text-center shadow-sm">
            <p className="mb-6 text-sm text-[#4A5550] sm:text-base">
              {error || 'Destination not found.'}
            </p>
            <Link
              to="/my-destinations"
              className="inline-flex rounded-full border border-[#E8E4DA] bg-white px-6 py-2.5 text-sm font-semibold text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              Back to My Destinations
            </Link>
          </div>
        </div>
      </section>
    )
  }

  const images = destination.images || []

  return (
    <section className="min-h-svh bg-[#FAF8F3] py-10 sm:py-14">
      <div className="app-container">
        <Link
          to="/my-destinations"
          className="mb-6 inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DA] bg-white px-4 py-2 text-sm font-medium text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
        >
          <span aria-hidden="true">←</span> Back to My Destinations
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              {destination.isCreator ? 'Destination you created' : 'Your contributions'}
            </p>
            <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl">
              {destination.name}
            </h1>
            <p className="mt-2 text-sm text-[#4A5550]">
              {destinationLocation(destination)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center rounded-full border border-[#E8E4DA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#14362B]">
              {images.length} {images.length === 1 ? 'photo' : 'photos'} contributed
            </span>
            <Link
              to={`/destinations/${destination.slug}`}
              className="rounded-full border border-[#E8E4DA] bg-white px-5 py-2 text-sm font-semibold text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              View public gallery
            </Link>
            {destination.isCreator && (
              <Button
                size="sm"
                variant="ghost"
                className="text-[#C84A2A] hover:bg-[#FEF2EE] hover:text-[#9A2F16]"
                disabled={deletingDestination}
                onClick={handleDeleteDestination}
              >
                {deletingDestination ? 'Deleting…' : 'Delete destination'}
              </Button>
            )}
          </div>
        </div>

        {actionError && (
          <p role="alert" className="mt-6 rounded-2xl border border-[#F26744]/30 bg-[#FEF2EE] px-4 py-3 text-sm text-[#9A2F16]">
            {actionError}
          </p>
        )}
        {actionSuccess && (
          <p role="status" className="mt-6 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm text-[#14362B]">
            {actionSuccess}
          </p>
        )}

        {destination.isCreator && (
          <form
            onSubmit={submitDetails}
            aria-label="Edit destination details"
            className="mx-auto mt-8 max-w-3xl rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8"
          >
            <h2 className="mb-5 border-b border-[#E8E4DA] pb-4 font-heading text-xl font-semibold text-[#14362B]">
              Edit destination details
            </h2>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-[#14362B] sm:col-span-2">
                Destination name
                <input
                  required
                  minLength={2}
                  maxLength={150}
                  className={inputClass}
                  value={editForm.name}
                  onChange={(event) => setEditForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Erin Ijesha (Olumirin) Waterfalls"
                />
              </label>

              <label className="block text-sm font-semibold text-[#14362B]">
                Country
                <input
                  required
                  maxLength={100}
                  className={inputClass}
                  value={editForm.country}
                  onChange={(event) => setEditForm((current) => ({ ...current, country: event.target.value }))}
                  placeholder="Nigeria"
                />
              </label>

              <label className="block text-sm font-semibold text-[#14362B]">
                State or region
                {isNigeriaCountry(editForm.country) ? (
                  <>
                    <select
                      className={inputClass}
                      value={editForm.state}
                      onChange={(event) => {
                        const nextState = event.target.value
                        setActionError('')
                        setEditForm((current) => ({
                          ...current,
                          state: nextState,
                          location: resolveCityOnStateChange(
                            current.state,
                            nextState,
                            current.location,
                          ),
                        }))
                      }}
                    >
                      <option value="" className="bg-white text-[#14362B]">
                        Select a Nigerian state
                      </option>
                      {editForm.state && !normalizeStateName(editForm.state) && (
                        <option value={editForm.state} className="bg-white text-[#9A2F16]">
                          {editForm.state} (legacy — select a valid Nigerian state)
                        </option>
                      )}
                      {NIGERIAN_STATES.map((stateName) => (
                        <option key={stateName} value={stateName} className="bg-white text-[#14362B]">
                          {stateName}
                        </option>
                      ))}
                    </select>
                    {editForm.state && !normalizeStateName(editForm.state) && (
                      <span className="mt-1 block text-xs font-normal text-[#9A2F16]">
                        Please pick a valid Nigerian state from the list before saving.
                      </span>
                    )}
                  </>
                ) : (
                  <input
                    maxLength={100}
                    className={inputClass}
                    value={editForm.state}
                    onChange={(event) => setEditForm((current) => ({ ...current, state: event.target.value }))}
                    placeholder="Region or province"
                  />
                )}
              </label>

              {isNigeriaCountry(editForm.country) && (
                <div>
                  <label htmlFor="edit-dest-state-capital" className="block text-sm font-semibold text-[#14362B]">
                    State capital
                  </label>
                  <input
                    id="edit-dest-state-capital"
                    type="text"
                    readOnly
                    value={getCapitalForState(editForm.state) || ''}
                    placeholder="Select a state first"
                    className={readOnlyCapitalClass}
                  />
                  <p className="mt-1 text-xs font-normal text-[#4A5550]">
                    Automatically matched to the selected state
                  </p>
                </div>
              )}

              <label
                className={`block text-sm font-semibold text-[#14362B] ${
                  isNigeriaCountry(editForm.country) ? '' : 'sm:col-span-2'
                }`}
              >
                City or specific location
                <input
                  maxLength={255}
                  className={inputClass}
                  value={editForm.location}
                  onChange={(event) => {
                    setActionError('')
                    setEditForm((current) => ({ ...current, location: event.target.value }))
                  }}
                  placeholder="Ijesha, Osun State"
                />
              </label>

              <label className="block text-sm font-semibold text-[#14362B] sm:col-span-2">
                Description &amp; travel tips
                <textarea
                  required
                  minLength={10}
                  maxLength={4000}
                  rows="3"
                  className={inputClass}
                  value={editForm.description}
                  onChange={(event) => setEditForm((current) => ({ ...current, description: event.target.value }))}
                  placeholder="Share highlights, hiking notes, local food stops, and the best season to visit."
                />
              </label>

              <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5 sm:col-span-2">
                <h3 className="font-heading text-base font-semibold text-[#14362B]">
                  Know Before You Go (Optional)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#4A5550]">
                  Help fellow travellers plan their budget, road access, and best time to visit.
                </p>
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold text-[#14362B]">
                    Budget tier
                    <select
                      className={inputClass}
                      value={editForm.budgetTier}
                      onChange={(event) => setEditForm((current) => ({ ...current, budgetTier: event.target.value }))}
                    >
                      <option value="">Not specified</option>
                      {BUDGET_TIER_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-sm font-semibold text-[#14362B]">
                    Road &amp; access
                    <select
                      className={inputClass}
                      value={editForm.roadAccess}
                      onChange={(event) => setEditForm((current) => ({ ...current, roadAccess: event.target.value }))}
                    >
                      <option value="">Not specified</option>
                      {ROAD_ACCESS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-sm font-semibold text-[#14362B] sm:col-span-2">
                    Best season
                    <input
                      type="text"
                      maxLength={120}
                      className={inputClass}
                      value={editForm.bestSeason}
                      onChange={(event) => setEditForm((current) => ({ ...current, bestSeason: event.target.value }))}
                      placeholder="e.g., Nov – Mar (Dry season) or Year-round"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E8E4DA] bg-white px-4 py-3 text-sm font-medium text-[#14362B] sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={editForm.localGuideRecommended}
                      onChange={(event) =>
                        setEditForm((current) => ({
                          ...current,
                          localGuideRecommended: event.target.checked,
                        }))
                      }
                      className="h-4 w-4 rounded border-[#D8D2C5] text-[#14362B] focus:ring-[#14362B]"
                    />
                    <span>Local guide recommended for this destination</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end border-t border-[#E8E4DA] pt-4 sm:col-span-2">
                <Button
                  type="submit"
                  variant="accent"
                  className="bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
                  disabled={savingDetails || !editForm.name.trim() || !editForm.description.trim()}
                >
                  {savingDetails ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            </div>
          </form>
        )}

        <form
          onSubmit={submitPhoto}
          className="mt-8 grid gap-5 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:grid-cols-[1.1fr_1.2fr_auto] sm:items-end sm:p-7"
        >
          <div className="rounded-2xl border-2 border-dashed border-[#D8D2C5] bg-[#FAF8F3] p-4 transition-colors hover:border-[#14362B]/35">
            <label htmlFor="my-destination-photo" className="mb-2 block text-sm font-semibold text-[#14362B]">
              Add a photo
            </label>
            <input
              id="my-destination-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
              onChange={(event) => setPhotoFile(event.target.files?.[0] || null)}
              className="block w-full text-sm text-[#4A5550] file:mr-3 file:rounded-full file:border file:border-[#E8E4DA] file:bg-white file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#14362B] file:transition-colors hover:file:border-[#14362B] hover:file:bg-[#14362B] hover:file:text-white"
            />
          </div>
          <div>
            <label htmlFor="my-destination-photo-caption" className="mb-2 block text-sm font-semibold text-[#14362B]">
              Caption <span className="font-normal text-[#4A5550]">(optional)</span>
            </label>
            <input
              id="my-destination-photo-caption"
              type="text"
              maxLength={500}
              value={photoCaption}
              onChange={(event) => setPhotoCaption(event.target.value)}
              placeholder="e.g., Cooling mist at the second level of Erin Ijesha Waterfalls"
              className="h-12 w-full rounded-xl border border-[#E8E4DA] bg-white px-4 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
            />
          </div>
          <button
            type="submit"
            disabled={!photoFile || uploadingPhoto}
            className="min-h-12 rounded-full bg-[#F26744] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploadingPhoto ? 'Uploading…' : 'Upload photo'}
          </button>
        </form>

        {images.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-[#D8D2C5] bg-white px-6 py-16 text-center shadow-sm">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              You have no photos for this destination
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#4A5550]">
              Upload a photo above to showcase this place on Explore, or browse other
              Nigerian destinations travellers have shared.
            </p>
            <Link
              to="/destinations"
              className="mt-7 inline-flex rounded-full bg-[#F26744] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
            >
              Explore destinations
            </Link>
          </div>
        ) : (
          <ul className="mt-10 grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((image) => (
              <li key={image.id}>
                <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#14362B]/20 hover:shadow-md">
                  <div className="aspect-[4/3] overflow-hidden bg-[#FAF8F3]">
                    <img
                      src={image.imageUrl}
                      alt={image.caption || image.altText || destination.name}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.src = '/Tafera logo.svg'
                        event.currentTarget.alt = 'Image unavailable'
                      }}
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-5">
                    {image.caption && (
                      <p className="text-sm leading-relaxed text-[#4A5550]">
                        {image.caption}
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#F0ECE3] pt-4">
                      <p className="text-xs text-[#4A5550]">
                        {formatUploadDate(image.uploadedAt)}
                      </p>
                      <button
                        type="button"
                        onClick={() => removePhoto(image)}
                        disabled={deletingId === image.id}
                        className="rounded-full px-2.5 py-1 text-xs font-semibold text-[#C84A2A] transition-colors hover:bg-[#FEF2EE] disabled:opacity-50"
                        aria-label={`Delete photo ${image.caption || ''}`}
                      >
                        {deletingId === image.id ? 'Removing…' : 'Delete'}
                      </button>
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
