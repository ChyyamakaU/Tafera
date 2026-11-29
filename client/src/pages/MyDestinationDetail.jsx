import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { NIGERIAN_STATES } from '../constants/nigeriaStates'
import { getErrorMessage } from '../services/errors'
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
  'mt-1.5 w-full rounded-lg border border-tafera-border bg-tafera-card px-3 py-2 text-sm font-normal text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary'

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
          setEditForm({
            name: result.name || '',
            country: result.country || 'Nigeria',
            state: result.state || '',
            location: result.location || '',
            description: result.description || '',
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
    setSavingDetails(true)
    setActionError('')
    setActionSuccess('')
    try {
      const updated = await updateDestination(destination.id, {
        name: editForm.name.trim(),
        country: editForm.country.trim() || 'Nigeria',
        state: editForm.state.trim() || null,
        location: editForm.location.trim() || null,
        description: editForm.description.trim(),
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
      <section className="bg-tafera-bg py-10 sm:py-14">
        <div className="app-container">
          <div className="h-8 w-56 animate-pulse rounded bg-tafera-surface" />
          <div className="mt-4 h-4 w-40 animate-pulse rounded bg-tafera-surface" />
          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
              <div key={item} className="aspect-[4/3] animate-pulse rounded-xl bg-tafera-surface" />
            ))}
          </div>
        </div>
      </section>
    )
  }

  if (error || !destination) {
    return (
      <section className="bg-tafera-bg py-10 sm:py-14">
        <div className="app-container">
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <p className="mb-5 text-tafera-text-muted">
              {error || 'Destination not found.'}
            </p>
            <Link
              to="/my-destinations"
              className="rounded-lg border border-tafera-border bg-tafera-card px-5 py-2.5 text-sm font-semibold text-tafera-text hover:bg-tafera-surface"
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
    <section className="bg-tafera-bg py-10 sm:py-14">
      <div className="app-container">
        <Link
          to="/my-destinations"
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-tafera-text-muted hover:text-tafera-primary"
        >
          <span aria-hidden="true">←</span> Back to My Destinations
        </Link>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
              {destination.isCreator ? 'Destination you created' : 'Your contributions'}
            </p>
            <h1 className="mt-1 text-2xl font-heading font-bold text-tafera-text sm:text-4xl">
              {destination.name}
            </h1>
            <p className="mt-2 text-sm text-tafera-text-muted">
              {destinationLocation(destination)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-tafera-text-muted">
              {images.length} {images.length === 1 ? 'photo' : 'photos'} contributed
            </span>
            <Link
              to={`/destinations/${destination.slug}`}
              className="rounded-lg border border-tafera-border bg-tafera-card px-4 py-2 text-sm font-semibold text-tafera-text hover:bg-tafera-surface hover:text-tafera-primary"
            >
              View public gallery
            </Link>
            {destination.isCreator && (
              <Button
                size="sm"
                variant="ghost"
                disabled={deletingDestination}
                onClick={handleDeleteDestination}
              >
                {deletingDestination ? 'Deleting…' : 'Delete destination'}
              </Button>
            )}
          </div>
        </div>

        {actionError && (
          <p role="alert" className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-tafera-text">
            {actionError}
          </p>
        )}
        {actionSuccess && (
          <p role="status" className="mt-5 rounded-lg border border-tafera-primary/30 bg-tafera-primary/10 px-4 py-3 text-sm text-tafera-text">
            {actionSuccess}
          </p>
        )}

        {destination.isCreator && (
          <form
            onSubmit={submitDetails}
            aria-label="Edit destination details"
            className="mx-auto mt-8 max-w-3xl rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft sm:p-6"
          >
            <h2 className="mb-4 font-heading text-lg font-bold text-tafera-text">
              Edit destination details
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-tafera-text sm:col-span-2">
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

              <label className="block text-sm font-semibold text-tafera-text">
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

              <label className="block text-sm font-semibold text-tafera-text">
                State or region
                <input
                  list="edit-destination-nigerian-states"
                  maxLength={100}
                  className={inputClass}
                  value={editForm.state}
                  onChange={(event) => setEditForm((current) => ({ ...current, state: event.target.value }))}
                  placeholder="Osun"
                />
                <datalist id="edit-destination-nigerian-states">
                  {NIGERIAN_STATES.map((stateName) => (
                    <option key={stateName} value={stateName} />
                  ))}
                </datalist>
              </label>

              <label className="block text-sm font-semibold text-tafera-text sm:col-span-2">
                City or specific location
                <input
                  maxLength={255}
                  className={inputClass}
                  value={editForm.location}
                  onChange={(event) => setEditForm((current) => ({ ...current, location: event.target.value }))}
                  placeholder="Ijesha, Osun State"
                />
              </label>

              <label className="block text-sm font-semibold text-tafera-text sm:col-span-2">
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

              <div className="sm:col-span-2 flex justify-end">
                <Button type="submit" disabled={savingDetails || !editForm.name.trim() || !editForm.description.trim()}>
                  {savingDetails ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            </div>
          </form>
        )}

        <form
          onSubmit={submitPhoto}
          className="mt-8 grid gap-4 rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft sm:grid-cols-[1fr_1.2fr_auto] sm:items-end sm:p-6"
        >
          <div>
            <label htmlFor="my-destination-photo" className="mb-1.5 block text-sm font-semibold text-tafera-text">
              Add a photo
            </label>
            <input
              id="my-destination-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
              onChange={(event) => setPhotoFile(event.target.files?.[0] || null)}
              className="block w-full text-sm text-tafera-text file:mr-3 file:rounded-lg file:border file:border-tafera-border file:bg-tafera-card file:px-4 py-2 file:font-semibold file:text-tafera-text hover:file:bg-tafera-bg"
            />
          </div>
          <div>
            <label htmlFor="my-destination-photo-caption" className="mb-1.5 block text-sm font-semibold text-tafera-text">
              Caption <span className="font-normal text-tafera-text-muted">(optional)</span>
            </label>
            <input
              id="my-destination-photo-caption"
              type="text"
              maxLength={500}
              value={photoCaption}
              onChange={(event) => setPhotoCaption(event.target.value)}
              placeholder="e.g., Cooling mist at the second level of Erin Ijesha Waterfalls"
              className="h-11 w-full rounded-lg border border-tafera-border bg-tafera-card px-3 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary"
            />
          </div>
          <button
            type="submit"
            disabled={!photoFile || uploadingPhoto}
            className="min-h-11 rounded-lg bg-tafera-primary px-5 py-2.5 text-sm font-semibold text-tafera-on-primary transition-colors hover:bg-tafera-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploadingPhoto ? 'Uploading…' : 'Upload photo'}
          </button>
        </form>

        {images.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-14 text-center">
            <h2 className="text-xl font-heading font-bold text-tafera-text">
              You have no photos for this destination
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-tafera-text-muted">
              Upload a photo above to showcase this place on Explore, or browse other
              Nigerian destinations travellers have shared.
            </p>
            <Link
              to="/destinations"
              className="mt-6 inline-flex rounded-lg bg-tafera-primary px-5 py-2.5 text-sm font-semibold text-tafera-on-primary hover:bg-tafera-primary/90"
            >
              Explore destinations
            </Link>
          </div>
        ) : (
          <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {images.map((image) => (
              <li key={image.id}>
                <article className="flex h-full flex-col overflow-hidden rounded-xl border border-tafera-border bg-tafera-card shadow-soft">
                  <div className="aspect-[4/3] overflow-hidden bg-tafera-surface">
                    <img
                      src={image.imageUrl}
                      alt={image.caption || image.altText || destination.name}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      onError={(event) => {
                        event.currentTarget.src = '/Tafera logo.svg'
                        event.currentTarget.alt = 'Image unavailable'
                      }}
                    />
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    {image.caption && (
                      <p className="text-sm leading-relaxed text-tafera-text">
                        {image.caption}
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                      <p className="text-xs text-tafera-text-muted">
                        {formatUploadDate(image.uploadedAt)}
                      </p>
                      <button
                        type="button"
                        onClick={() => removePhoto(image)}
                        disabled={deletingId === image.id}
                        className="rounded-md px-2 py-1 text-xs font-semibold text-red-500 hover:bg-red-500/10 disabled:opacity-50"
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
