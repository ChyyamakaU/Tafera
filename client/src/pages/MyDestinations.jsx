import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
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
  createDestination,
  deleteDestination,
  fetchMyDestinations,
} from '../services/destinations'

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const inputClass =
  'mt-1.5 w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm font-normal text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

const readOnlyCapitalClass =
  'mt-1.5 w-full rounded-xl border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-2.5 text-sm font-normal text-[#4A5550] cursor-not-allowed focus:outline-none'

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
  budgetTier: '',
  bestSeason: '',
  roadAccess: '',
  localGuideRecommended: false,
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

    const countryValue = form.country.trim() || 'Nigeria'
    if (isNigeriaCountry(countryValue) && form.state.trim()) {
      const canonicalState = normalizeStateName(form.state)
      if (!canonicalState) {
        setFormError('Select a valid Nigerian state or Federal Capital Territory.')
        return
      }
      if (form.location.trim()) {
        const mismatch = getStateCapitalMismatch(canonicalState, form.location, {
          allowCommaLocation: true,
        })
        if (mismatch) {
          setFormError(mismatch.message)
          return
        }
      }
    }

    setSaving(true)
    try {
      const createPayload = {
        name: form.name.trim(),
        country: form.country.trim() || 'Nigeria',
        state: form.state.trim() || undefined,
        location: form.location.trim() || undefined,
        description: form.description.trim(),
        caption: form.caption.trim() || undefined,
        file: coverFile,
      }
      if (form.budgetTier) createPayload.budgetTier = form.budgetTier
      if (form.bestSeason.trim()) createPayload.bestSeason = form.bestSeason.trim()
      if (form.roadAccess) createPayload.roadAccess = form.roadAccess
      if (form.localGuideRecommended) createPayload.localGuideRecommended = true

      const created = await createDestination(createPayload)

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
    <section className="bg-[#FAF8F3] py-12 sm:py-16">
      <div className="app-container">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-3xl">
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Your contribution hub
            </p>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl lg:text-5xl">
              My Destinations
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Contribute Nigerian destinations directly to Tafera Explore and manage
              places and photos you have shared.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/destinations">
              <Button
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                Explore community
              </Button>
            </Link>
            <Button
              variant={showCreate ? 'outline' : 'accent'}
              className={
                showCreate
                  ? 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                  : 'bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]'
              }
              onClick={() => { setShowCreate((open) => !open); setFormError('') }}
            >
              {showCreate ? 'Cancel' : '+ Contribute destination'}
            </Button>
          </div>
        </div>

        {createdBanner && (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] p-4 text-sm text-[#14362B]"
          >
            <span>
              <strong>{createdBanner.name}</strong> has been published to{' '}
              <strong>Explore</strong> for travellers across Tafera.
            </span>
            <Link
              to={`/destinations/${createdBanner.slug}`}
              className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
            >
              View on Explore →
            </Link>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-[#F26744]/30 bg-[#FEF2EE] p-4 text-sm text-[#9A2F16]"
          >
            {formError}
          </div>
        )}

        {showCreate && (
          <div className="mx-auto mb-12 max-w-3xl rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-10">
            <div className="mb-6 border-b border-[#E8E4DA] pb-5">
              <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 font-nav text-[11px] font-semibold uppercase tracking-widest text-[#14362B]">
                New destination
              </span>
              <h2 className="mt-3 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
                Contribute a destination to Explore
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4A5550]">
                Share a memorable place in Nigeria — it will publish directly to the community Explore page.
              </p>
            </div>

            <form onSubmit={submitCreate} className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-[#14362B] sm:col-span-2">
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

              <label className="block text-sm font-semibold text-[#14362B]">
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

              <label className="block text-sm font-semibold text-[#14362B]">
                State or region
                {isNigeriaCountry(form.country) ? (
                  <select
                    className={inputClass}
                    value={form.state}
                    onChange={(event) => {
                      const nextState = event.target.value
                      setFormError('')
                      setForm((current) => ({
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
                    {NIGERIAN_STATES.map((stateName) => (
                      <option key={stateName} value={stateName} className="bg-white text-[#14362B]">
                        {stateName}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    maxLength={100}
                    className={inputClass}
                    value={form.state}
                    onChange={(event) => setForm((current) => ({ ...current, state: event.target.value }))}
                    placeholder="Region or province"
                  />
                )}
              </label>

              {isNigeriaCountry(form.country) && (
                <div>
                  <label htmlFor="my-dest-state-capital" className="block text-sm font-semibold text-[#14362B]">
                    State capital
                  </label>
                  <input
                    id="my-dest-state-capital"
                    type="text"
                    readOnly
                    value={getCapitalForState(form.state) || ''}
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
                  isNigeriaCountry(form.country) ? '' : 'sm:col-span-2'
                }`}
              >
                City or specific location
                <input
                  maxLength={255}
                  className={inputClass}
                  value={form.location}
                  onChange={(event) => {
                    setFormError('')
                    setForm((current) => ({ ...current, location: event.target.value }))
                  }}
                  placeholder="Calabar, Cross River State"
                />
              </label>

              <div className="border-t border-[#E8E4DA] pt-5 sm:col-span-2">
                <label className="block text-sm font-semibold text-[#14362B]">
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
              </div>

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
                      value={form.budgetTier}
                      onChange={(event) => setForm((current) => ({ ...current, budgetTier: event.target.value }))}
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
                      value={form.roadAccess}
                      onChange={(event) => setForm((current) => ({ ...current, roadAccess: event.target.value }))}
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
                      value={form.bestSeason}
                      onChange={(event) => setForm((current) => ({ ...current, bestSeason: event.target.value }))}
                      placeholder="e.g., Nov – Mar (Dry season) or Year-round"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#E8E4DA] bg-white px-4 py-3 text-sm font-medium text-[#14362B] sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={form.localGuideRecommended}
                      onChange={(event) =>
                        setForm((current) => ({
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

              <div className="border-t border-[#E8E4DA] pt-5 sm:col-span-2">
                <div className="rounded-2xl border-2 border-dashed border-[#D8D2C5] bg-[#FAF8F3] p-5 transition-colors hover:border-[#14362B]/35">
                  <label className="block text-sm font-semibold text-[#14362B]">
                    Cover photo <span className="font-normal text-[#4A5550]">(JPEG, PNG or WebP · up to 5 MB)</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(event) => setCoverFile(event.target.files?.[0] || null)}
                      className="mt-3 block w-full text-sm font-normal text-[#4A5550] file:mr-3 file:rounded-full file:border file:border-[#E8E4DA] file:bg-white file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#14362B] file:transition-colors hover:file:border-[#14362B] hover:file:bg-[#14362B] hover:file:text-white"
                    />
                  </label>
                </div>
              </div>

              {previewUrl && (
                <div className="sm:col-span-2">
                  <img
                    src={previewUrl}
                    alt="Selected cover preview"
                    className="max-h-60 max-w-full rounded-2xl border border-[#E8E4DA] object-contain"
                  />
                </div>
              )}

              {coverFile && (
                <label className="block text-sm font-semibold text-[#14362B] sm:col-span-2">
                  Photo caption <span className="font-normal text-[#4A5550]">(optional)</span>
                  <input
                    maxLength={500}
                    className={inputClass}
                    value={form.caption}
                    onChange={(event) => setForm((current) => ({ ...current, caption: event.target.value }))}
                    placeholder="Morning mist drifting over the Obudu plateau"
                  />
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E4DA] pt-5 sm:col-span-2">
                <p className="text-xs text-[#4A5550]">
                  Published directly to Explore. You can edit or delete your destination anytime.
                </p>
                <Button
                  type="submit"
                  variant="accent"
                  className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                  disabled={saving || !form.name.trim() || !form.description.trim()}
                >
                  {saving ? 'Publishing…' : 'Publish to Explore'}
                </Button>
              </div>
            </form>
          </div>
        )}

        {error ? (
          <div className="mx-auto max-w-xl rounded-3xl border border-[#F26744]/30 bg-white px-8 py-14 text-center shadow-sm">
            <p className="mb-5 text-sm text-[#9A2F16] sm:text-base">{error}</p>
            <button
              type="button"
              onClick={() => setRefreshKey((key) => key + 1)}
              className="rounded-full border border-[#E8E4DA] bg-white px-6 py-2.5 text-sm font-semibold text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              Try again
            </button>
          </div>
        ) : loading ? (
          <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading your destination contributions">
            {[1, 2, 3].map((item) => (
              <div key={item} className="overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm">
                <div className="aspect-[4/3] animate-pulse bg-[#ECE7DC]" />
                <div className="space-y-3 p-6">
                  <div className="h-5 w-2/3 animate-pulse rounded bg-[#E5DFD2]" />
                  <div className="h-3.5 w-1/2 animate-pulse rounded bg-[#ECE7DC]" />
                </div>
              </div>
            ))}
          </div>
        ) : destinations.length === 0 ? (
          <div className="mx-auto max-w-2xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-16 text-center shadow-sm">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              You have not contributed any destinations yet
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Add a Nigerian destination like Lekki Conservation Centre, Erin Ijesha Waterfalls,
              or Zuma Rock, or browse Explore to add photos to existing places.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Button
                variant="accent"
                className="bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
                onClick={() => setShowCreate(true)}
              >
                + Contribute a destination
              </Button>
              <Link
                to="/destinations"
                className="inline-flex rounded-full border border-[#E8E4DA] bg-white px-6 py-2.5 text-sm font-semibold text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                Explore destinations
              </Link>
            </div>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {destinations.map((destination, index) => {
              const photo = destination.representativeImage || destination.coverImage
              return (
                <li key={destination.id}>
                  <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#14362B]/20 hover:shadow-md">
                    <Link
                      to={`/my-destinations/${destination.slug}`}
                      className="relative block aspect-[4/3] overflow-hidden bg-[#14362B]"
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
                        <div
                          className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br ${
                            index % 2 === 0
                              ? 'from-[#14362B] via-[#215241] to-[#6E9883]'
                              : 'from-[#14362B] via-[#7A4435] to-[#DF6B4B]'
                          }`}
                        >
                          <span className="text-xs font-medium text-[#FAF8F3]/85">
                            No photo available
                          </span>
                        </div>
                      )}
                      <span
                        className={`absolute right-3.5 top-3.5 rounded-full px-3 py-1 text-[11px] font-semibold shadow-sm ${
                          destination.isCreator
                            ? 'bg-[#14362B] text-[#FAF8F3]'
                            : 'bg-[#FAF8F3]/95 text-[#14362B]'
                        }`}
                      >
                        {destination.isCreator ? 'Created by you' : 'Photo contribution'}
                      </span>
                    </Link>

                    <div className="flex flex-1 flex-col p-6">
                      <h2 className="font-heading text-xl font-semibold tracking-tight text-[#14362B]">
                        <Link
                          to={`/my-destinations/${destination.slug}`}
                          className="text-[#14362B] transition-colors group-hover:text-[#F26744]"
                        >
                          {destination.name}
                        </Link>
                      </h2>
                      <p className="mt-1 text-sm text-[#4A5550]">
                        {destinationLocation(destination)}
                      </p>
                      {destination.description && (
                        <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-[#4A5550]">
                          {destination.description}
                        </p>
                      )}
                      <p className="mt-3 inline-flex w-fit rounded-full bg-[#E1EFE6] px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#14362B]">
                        {destination.contributedPhotoCount || 0}{' '}
                        {(destination.contributedPhotoCount || 0) === 1 ? 'photo' : 'photos'} contributed
                      </p>

                      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#F0ECE3] pt-4 text-xs">
                        <div className="flex items-center gap-3">
                          <Link
                            to={`/my-destinations/${destination.slug}`}
                            className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                          >
                            {destination.isCreator ? 'Edit & manage' : 'Manage photos'}
                          </Link>
                          <Link
                            to={`/destinations/${destination.slug}`}
                            className="text-[#4A5550] hover:text-[#14362B] hover:underline"
                          >
                            View on Explore
                          </Link>
                        </div>
                        {destination.isCreator && (
                          <button
                            type="button"
                            disabled={deletingId === destination.id}
                            onClick={() => handleDeleteDestination(destination)}
                            className="rounded-full px-2.5 py-1 font-semibold text-[#C84A2A] transition-colors hover:bg-[#FEF2EE] disabled:opacity-50"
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
