import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { NIGERIAN_STATES } from '../constants/nigeriaStates'
import { getErrorMessage } from '../services/errors'
import {
  createDestination,
  deleteDestination,
  fetchMyDestinations,
} from '../services/destinations'

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const inputClass =
  'mt-1.5 w-full rounded-lg border border-tafera-border bg-tafera-card px-3 py-2 text-sm font-normal text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary'

const destinationLocation = (destination) => {
  if (destination.location) return destination.location
  if (destination.state) return `${destination.state}, ${destination.country}`
  return destination.country || ''
}

const emptyForm = {
  name: '',
  country: 'Nigeria',
  state: '',
  location: '',
  description: '',
  caption: '',
}

export default function MyDestinations() {
  const [destinations, setDestinations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  // Contribute new destination form state
  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [coverFile, setCoverFile] = useState(null)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)
  const [formError, setFormError] = useState('')
  const [createdBanner, setCreatedBanner] = useState(null)

  const previewUrl = useMemo(
    () => (coverFile ? URL.createObjectURL(coverFile) : null),
    [coverFile],
  )

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    },
    [previewUrl],
  )

  useEffect(() => {
    let active = true

    setLoading(true)
    setError(null)
    fetchMyDestinations()
      .then((rows) => {
        if (active) setDestinations(rows)
      })
      .catch((err) => {
        if (active) setError(err.message || 'Your destinations could not be loaded.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [refreshKey])

  const submitCreate = async (event) => {
    event.preventDefault()
    setFormError('')
    setCreatedBanner(null)

    if (coverFile) {
      if (!ACCEPTED_IMAGE_TYPES.includes(coverFile.type) || coverFile.size > MAX_IMAGE_BYTES) {
        setFormError('Choose a JPEG, PNG or WebP cover image no larger than 5 MB.')
        return
      }
    }

    setSaving(true)
    try {
      const created = await createDestination({
        name: form.name.trim(),
        country: form.country.trim() || 'Nigeria',
        state: form.state.trim() || undefined,
        location: form.location.trim() || undefined,
        description: form.description.trim(),
        caption: form.caption.trim() || undefined,
        file: coverFile,
      })

      const normalized = {
        ...created,
        isCreator: true,
        contributedPhotoCount: created.images?.length ?? (coverFile ? 1 : 0),
        representativeImage: created.coverImage || created.images?.[0] || null,
      }

      setDestinations((current) => [
        normalized,
        ...current.filter((item) => item.id !== normalized.id),
      ])
      setForm(emptyForm)
      setCoverFile(null)
      setShowCreate(false)
      setCreatedBanner(created)
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteDestination = async (destination) => {
    if (!window.confirm(`Delete "${destination.name}" from Tafera Explore and your destinations?`)) {
      return
    }
    setDeletingId(destination.id)
    setFormError('')
    try {
      await deleteDestination(destination.id)
      setDestinations((current) => current.filter((item) => item.id !== destination.id))
      if (createdBanner?.id === destination.id) setCreatedBanner(null)
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <section className="bg-tafera-bg py-10 sm:py-14">
      <div className="app-container">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
              Your contribution hub
            </p>
            <h1 className="mt-1 text-2xl font-heading font-bold text-tafera-text sm:text-4xl">
              My Destinations
            </h1>
            <p className="mt-2.5 text-sm text-tafera-text-muted sm:mt-3 sm:text-base">
              Contribute Nigerian destinations directly to Tafera Explore and manage
              places and photos you have shared.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/destinations">
              <Button variant="outline">Explore community</Button>
            </Link>
            <Button onClick={() => { setShowCreate((open) => !open); setFormError('') }}>
              {showCreate ? 'Cancel' : '+ Contribute destination'}
            </Button>
          </div>
        </div>

        {createdBanner && (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-tafera-text"
          >
            <span>
              <strong>{createdBanner.name}</strong> has been published to{' '}
              <strong>Explore</strong> for travellers across Tafera.
            </span>
            <Link
              to={`/destinations/${createdBanner.slug}`}
              className="font-semibold text-tafera-primary hover:underline"
            >
              View on Explore →
            </Link>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-tafera-text"
          >
            {formError}
          </div>
        )}

        {showCreate && (
          <div className="mx-auto mb-10 max-w-3xl rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft sm:p-7">
            <div className="mb-5">
              <h2 className="font-heading text-xl font-bold text-tafera-text">
                Contribute a destination to Explore
              </h2>
              <p className="mt-1 text-sm text-tafera-text-muted">
                Share a memorable place in Nigeria — it will publish directly to the community Explore page.
              </p>
            </div>

            <form onSubmit={submitCreate} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-tafera-text sm:col-span-2">
                Destination name
                <input
                  required
                  minLength={2}
                  maxLength={150}
                  className={inputClass}
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Obudu Mountain Resort"
                />
              </label>

              <label className="block text-sm font-semibold text-tafera-text">
                Country
                <input
                  required
                  maxLength={100}
                  className={inputClass}
                  value={form.country}
                  onChange={(event) => setForm((current) => ({ ...current, country: event.target.value }))}
                  placeholder="Nigeria"
                />
              </label>

              <label className="block text-sm font-semibold text-tafera-text">
                State or region
                <input
                  list="my-destinations-nigerian-states"
                  maxLength={100}
                  className={inputClass}
                  value={form.state}
                  onChange={(event) => setForm((current) => ({ ...current, state: event.target.value }))}
                  placeholder="Cross River"
                />
                <datalist id="my-destinations-nigerian-states">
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
                  value={form.location}
                  onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))}
                  placeholder="Calabar, Cross River State"
                />
              </label>

              <label className="block text-sm font-semibold text-tafera-text sm:col-span-2">
                Description &amp; travel tips
                <textarea
                  required
                  minLength={10}
                  maxLength={4000}
                  rows="4"
                  className={inputClass}
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  placeholder="Describe highlights and practical tips — e.g., mountain cable car rides, canopy walkway views, Wikki Warm Springs, local cuisine, and the best dry-season months to visit."
                />
              </label>

              <label className="block text-sm font-semibold text-tafera-text sm:col-span-2">
                Cover photo <span className="font-normal text-tafera-text-muted">(JPEG, PNG or WebP · up to 5 MB)</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => setCoverFile(event.target.files?.[0] || null)}
                  className={`${inputClass} file:mr-3 file:rounded-md file:border file:border-tafera-border file:bg-tafera-surface file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-tafera-text hover:file:bg-tafera-bg`}
                />
              </label>

              {previewUrl && (
                <div className="sm:col-span-2">
                  <img
                    src={previewUrl}
                    alt="Selected cover preview"
                    className="max-h-60 max-w-full rounded-lg border border-tafera-border object-contain"
                  />
                </div>
              )}

              {coverFile && (
                <label className="block text-sm font-semibold text-tafera-text sm:col-span-2">
                  Photo caption <span className="font-normal text-tafera-text-muted">(optional)</span>
                  <input
                    maxLength={500}
                    className={inputClass}
                    value={form.caption}
                    onChange={(event) => setForm((current) => ({ ...current, caption: event.target.value }))}
                    placeholder="Morning mist drifting over the Obudu plateau"
                  />
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 sm:col-span-2">
                <p className="text-xs text-tafera-text-muted">
                  Published directly to Explore. You can edit or delete your destination anytime.
                </p>
                <Button type="submit" disabled={saving || !form.name.trim() || !form.description.trim()}>
                  {saving ? 'Publishing…' : 'Publish to Explore'}
                </Button>
              </div>
            </form>
          </div>
        )}

        {error ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <p className="mb-5 text-tafera-text-muted">{error}</p>
            <button
              type="button"
              onClick={() => setRefreshKey((key) => key + 1)}
              className="rounded-lg border border-tafera-border bg-tafera-card px-5 py-2.5 text-sm font-semibold text-tafera-text hover:bg-tafera-surface"
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading your destination contributions">
            {[1, 2, 3].map((item) => (
              <div key={item} className="overflow-hidden rounded-xl border border-tafera-border bg-tafera-surface">
                <div className="aspect-[4/3] animate-pulse bg-tafera-border/50" />
                <div className="space-y-2 p-4">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-tafera-border/50" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-tafera-border/50" />
                </div>
              </div>
            ))}
          </div>
        ) : destinations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-16 text-center">
            <h2 className="text-xl font-heading font-bold text-tafera-text">
              You have not contributed any destinations yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-tafera-text-muted">
              Add a Nigerian destination like Lekki Conservation Centre, Erin Ijesha Waterfalls,
              or Zuma Rock, or browse Explore to add photos to existing places.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Button onClick={() => setShowCreate(true)}>
                + Contribute a destination
              </Button>
              <Link
                to="/destinations"
                className="inline-flex rounded-lg border border-tafera-border bg-tafera-card px-5 py-2.5 text-sm font-semibold text-tafera-text hover:bg-tafera-surface"
              >
                Explore destinations
              </Link>
            </div>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {destinations.map((destination) => {
              const photo = destination.representativeImage || destination.coverImage
              return (
                <li key={destination.id}>
                  <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-tafera-border bg-tafera-card shadow-soft transition-colors hover:border-tafera-primary/40">
                    <Link
                      to={`/my-destinations/${destination.slug}`}
                      className="relative block aspect-[4/3] overflow-hidden bg-tafera-surface"
                    >
                      {photo ? (
                        <img
                          src={photo.imageUrl}
                          alt={photo.caption || photo.altText || destination.name}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          loading="lazy"
                          onError={(event) => {
                            event.currentTarget.src = '/Tafera logo.svg'
                            event.currentTarget.alt = 'Image unavailable'
                          }}
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-sm text-tafera-text-muted">
                          No photo available
                        </div>
                      )}
                      <span
                        className={`absolute right-3 top-3 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          destination.isCreator
                            ? 'bg-emerald-500/90 text-white'
                            : 'bg-tafera-bg/90 text-tafera-text'
                        }`}
                      >
                        {destination.isCreator ? 'Created by you' : 'Photo contribution'}
                      </span>
                    </Link>

                    <div className="flex flex-1 flex-col p-4">
                      <h2 className="font-heading text-lg font-bold text-tafera-text">
                        <Link
                          to={`/my-destinations/${destination.slug}`}
                          className="hover:text-tafera-primary"
                        >
                          {destination.name}
                        </Link>
                      </h2>
                      <p className="mt-0.5 text-sm text-tafera-text-muted">
                        {destinationLocation(destination)}
                      </p>
                      {destination.description && (
                        <p className="mt-2 line-clamp-2 text-sm text-tafera-text-muted">
                          {destination.description}
                        </p>
                      )}
                      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-tafera-primary">
                        {destination.contributedPhotoCount || 0}{' '}
                        {(destination.contributedPhotoCount || 0) === 1 ? 'photo' : 'photos'} contributed
                      </p>

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-tafera-border/60 pt-3 text-xs">
                        <div className="flex items-center gap-3">
                          <Link
                            to={`/my-destinations/${destination.slug}`}
                            className="font-semibold text-tafera-primary hover:underline"
                          >
                            {destination.isCreator ? 'Edit & manage' : 'Manage photos'}
                          </Link>
                          <Link
                            to={`/destinations/${destination.slug}`}
                            className="text-tafera-text-muted hover:text-tafera-primary hover:underline"
                          >
                            View on Explore
                          </Link>
                        </div>
                        {destination.isCreator && (
                          <button
                            type="button"
                            disabled={deletingId === destination.id}
                            onClick={() => handleDeleteDestination(destination)}
                            className="font-semibold text-red-500 hover:underline disabled:opacity-50"
                          >
                            {deletingId === destination.id ? 'Deleting…' : 'Delete'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
