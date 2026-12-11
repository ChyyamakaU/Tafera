import { useState, useEffect } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import ShareButton from '../components/common/ShareButton'
import WishlistButton from '../components/common/WishlistButton'
import TripInquiryModal from '../components/guides/TripInquiryModal'
import CitySafetyBanner from '../components/safety/CitySafetyBanner'
import { useDocumentMeta } from '../hooks/useDocumentMeta'
import {
  buildDestinationShareSummary,
  buildDestinationShareText,
  resolveCanonicalShareUrl,
} from '../utils/shareLinks'
import { buildGoogleMapsUrl } from '../utils/googleMaps'
import {
  deleteDestinationImage,
  fetchDestination,
  fetchDestinationGuides,
  uploadDestinationImage,
} from '../services/destinations'
import {
  getBudgetTierMeta,
  getRoadAccessLabel,
  hasKnowBeforeYouGo,
} from '../utils/destinationMetadata'
import { formatTripBudget } from '../utils/tripFormatting'

const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const formatUploadDate = (value) => {
  if (!value) return 'Date unavailable'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

export default function DestinationDetail() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const { user, isAuthenticated, isEmailVerified } = useAuth()
  const [destination, setDestination] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [lightboxImage, setLightboxImage] = useState(null)
  const [photoFile, setPhotoFile] = useState(null)
  const [caption, setCaption] = useState('')
  const [uploading, setUploading] = useState(false)
  const [deletingImageId, setDeletingImageId] = useState(null)
  const [galleryError, setGalleryError] = useState('')
  const [gallerySuccess, setGallerySuccess] = useState('')
  const [matchingGuides, setMatchingGuides] = useState([])
  const [guidesLoading, setGuidesLoading] = useState(false)
  const [inquiryGuide, setInquiryGuide] = useState(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    setMatchingGuides([])
    fetchDestination(slug)
      .then((dest) => {
        if (!active) return
        setDestination(dest)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setError(err.message || 'Failed to load destination')
        setLoading(false)
      })

    if (typeof fetchDestinationGuides === 'function') {
      setGuidesLoading(true)
      Promise.resolve(fetchDestinationGuides(slug))
        .then((guides) => {
          if (active) setMatchingGuides(Array.isArray(guides) ? guides : [])
        })
        .catch(() => {
          if (active) setMatchingGuides([])
        })
        .finally(() => {
          if (active) setGuidesLoading(false)
        })
    }

    return () => {
      active = false
    }
  }, [slug])

  const coverImage = destination?.coverImage
  const images = destination?.images || []
  const canContribute = isAuthenticated && isEmailVerified
  const myImages = canContribute
    ? images.filter((image) => image.contributor?.id === user?.id)
    : []
  const communityImages = images.filter((image) => !myImages.includes(image))

  const refreshDestination = async () => {
    const latest = await fetchDestination(slug)
    setDestination(latest)
  }

  const submitPhoto = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    if (!photoFile || !destination) return
    if (!ACCEPTED_IMAGE_TYPES.includes(photoFile.type) || photoFile.size > MAX_IMAGE_BYTES) {
      setGalleryError('Choose a JPEG, PNG or WebP photo no larger than 5 MB.')
      return
    }

    setUploading(true)
    setGalleryError('')
    setGallerySuccess('')
    try {
      await uploadDestinationImage(destination.id, { file: photoFile, caption })
      await refreshDestination()
      setPhotoFile(null)
      setCaption('')
      setGallerySuccess('Your photo was added to the destination gallery.')
      form.reset()
    } catch (err) {
      setGalleryError(err.message || 'Your photo could not be uploaded. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  const removePhoto = async (image) => {
    setDeletingImageId(image.id)
    setGalleryError('')
    setGallerySuccess('')
    try {
      await deleteDestinationImage(destination.id, image.id)
      await refreshDestination()
      setGallerySuccess('Your photo was removed from the destination gallery.')
    } catch (err) {
      setGalleryError(err.message || 'This photo could not be deleted. Please try again.')
    } finally {
      setDeletingImageId(null)
    }
  }

  const renderGalleryImage = (image, ownContribution) => {
    const contributor = image.contributor
    const canDelete = canContribute && (
      contributor?.id === user?.id || user?.role === 'admin'
    )
    return (
      <article key={image.id} className="group overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-[#14362B]/20 hover:shadow-md">
        <button type="button" onClick={() => openLightbox(image)} className="block aspect-[4/3] w-full overflow-hidden bg-[#FAF8F3] text-left" aria-label={`View photo: ${image.caption || destination.name}`}>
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
        </button>
        <div className="p-5">
          {image.caption && <p className="mb-3.5 text-sm leading-relaxed text-[#4A5550]">{image.caption}</p>}
          <div className="flex items-center gap-2.5 border-t border-[#F0ECE3] pt-3">
            {contributor?.profileImage ? (
              <img src={contributor.profileImage} alt="" className="h-8 w-8 rounded-full object-cover ring-1 ring-[#E8E4DA]" />
            ) : (
              <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E1EFE6] text-xs font-semibold text-[#14362B]">
                {(contributor?.fullName || 'T').slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-[#14362B]">
                {ownContribution ? 'You' : contributor?.fullName || 'Tafera traveller'}
                {ownContribution && <span className="ml-1.5 rounded-full bg-[#E1EFE6] px-2 py-0.5 text-[10px] font-semibold text-[#14362B]">Your photo</span>}
              </p>
              <p className="text-xs text-[#4A5550]">{formatUploadDate(image.uploadedAt)}</p>
            </div>
            {canDelete && (
              <button type="button" onClick={() => removePhoto(image)} disabled={deletingImageId === image.id} className="rounded-full px-2.5 py-1 text-xs font-semibold text-[#C84A2A] transition-colors hover:bg-[#FEF2EE] disabled:opacity-50" aria-label={`Delete photo ${image.caption || ''}`}>
                {deletingImageId === image.id ? 'Removing…' : 'Delete'}
              </button>
            )}
          </div>
        </div>
      </article>
    )
  }

  const openLightbox = (image) => {
    setLightboxImage(image)
    setLightboxOpen(true)
  }

  const closeLightbox = () => {
    setLightboxOpen(false)
    setLightboxImage(null)
  }

  const canonicalDestinationUrl = destination
    ? resolveCanonicalShareUrl(`/destinations/${destination.slug || slug}`)
    : ''

  const destinationMapsUrl = destination
    ? buildGoogleMapsUrl({
        name: destination.name,
        location: destination.location,
        state: destination.state,
        country: destination.country,
        latitude: destination.latitude,
        longitude: destination.longitude,
      })
    : null

  useDocumentMeta(
    destination
      ? {
          title: destination.state
            ? `${destination.name}, ${destination.state} — Tafera`
            : `${destination.name} — Tafera`,
          description: buildDestinationShareSummary(destination),
          image: coverImage?.imageUrl || '',
          url: canonicalDestinationUrl,
        }
      : {},
  )

  if (loading) {
    return (
      <section className="min-h-svh bg-[#FAF8F3] py-12 sm:py-16">
        <div className="app-container">
          <div className="mb-8 h-4 w-36 animate-pulse rounded-full bg-[#ECE7DC]" />
          <div className="grid grid-cols-1 gap-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm lg:grid-cols-12 sm:p-8">
            <div className="aspect-video animate-pulse rounded-2xl bg-[#ECE7DC] lg:col-span-7" />
            <div className="space-y-4 lg:col-span-5">
              <div className="h-6 w-32 animate-pulse rounded-full bg-[#E1EFE6]" />
              <div className="h-10 w-4/5 animate-pulse rounded bg-[#E5DFD2]" />
              <div className="h-4 w-1/2 animate-pulse rounded bg-[#ECE7DC]" />
              <div className="h-24 w-full animate-pulse rounded-xl bg-[#F4F0E8]" />
            </div>
          </div>
        </div>
      </section>
    )
  }

  if (error || !destination) {
    return (
      <section className="min-h-svh bg-[#FAF8F3] py-16">
        <div className="app-container">
          <div className="mx-auto max-w-xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-16 text-center shadow-sm">
            <p className="mb-6 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              {error || 'Destination not found.'}
            </p>
            <Link
              to="/destinations"
              className="inline-flex items-center justify-center rounded-full bg-[#F26744] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
            >
              Browse all destinations &rarr;
            </Link>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="min-h-svh bg-[#FAF8F3]">
      <div className="app-container py-8 sm:py-12">
        <Link
          to="/destinations"
          className="mb-6 inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DA] bg-white px-4 py-2 text-sm font-nav font-medium text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
        >
          <span>←</span> Back to destinations
        </Link>

        {destination?.state && (
          <CitySafetyBanner state={destination.state} className="mb-6" />
        )}

        <div className="grid grid-cols-1 gap-8 rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm sm:p-8 lg:grid-cols-12 lg:items-start">
          {/* Left column: cover image */}
          <div className="lg:col-span-7">
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-[#E8E4DA] bg-[#14362B]">
              {coverImage ? (
                <img
                  src={coverImage.imageUrl}
                  alt={coverImage.altText || destination.name}
                  className="h-full w-full object-cover"
                  loading="lazy"
                  onError={(e) => {
                    e.target.src = '/Tafera logo.svg'
                    e.target.alt = 'Image unavailable'
                  }}
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 bg-gradient-to-br from-[#14362B] via-[#215241] to-[#6E9883]">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-white/12 text-[#FAF8F3]/90 ring-1 ring-white/25"
                  >
                    <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z" />
                      <circle cx="12" cy="11" r="2.25" />
                    </svg>
                  </span>
                  <span className="text-sm font-medium text-[#FAF8F3]/85">
                    No image available
                  </span>
                </div>
              )}
              {destination.featured && (
                <span className="absolute left-4 top-4 rounded-full bg-[#F26744] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white shadow-sm">
                  Featured
                </span>
              )}
            </div>
          </div>

          {/* Right column: editorial content */}
          <div className="flex flex-col lg:col-span-5">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {destination.state && (
                <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 font-nav text-xs font-semibold uppercase tracking-wider text-[#14362B]">
                  {destination.state}
                </span>
              )}
              {destination.country && (
                <span className="inline-flex items-center rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-1 font-nav text-xs font-medium text-[#4A5550]">
                  {destination.country}
                </span>
              )}
            </div>

            <h1 className="font-heading text-3xl font-semibold leading-tight tracking-tight text-[#14362B] sm:text-4xl">
              {destination.name}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-3">
              <p className="text-sm font-nav text-[#4A5550]">
                {destination.location
                  ? destination.location
                  : destination.state
                    ? `${destination.state}, ${destination.country}`
                    : destination.country}
              </p>
              {destinationMapsUrl && (
                <a
                  href={destinationMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DA] bg-white px-3 py-1 text-xs font-semibold text-[#14362B] transition-colors hover:border-[#14362B]/30 hover:bg-[#FAF8F3]"
                >
                  <svg
                    className="h-3.5 w-3.5 shrink-0 text-[#F26744]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10Z"
                    />
                    <circle cx="12" cy="11" r="2.25" />
                  </svg>
                  <span>Open in Google Maps</span>
                  <svg
                    className="h-3 w-3 shrink-0 text-[#4A5550]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
                    />
                  </svg>
                </a>
              )}
            </div>

            {destination.creator && (
              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] px-4 py-3 text-sm text-[#4A5550]">
                {destination.creator.profileImage ? (
                  <img
                    src={destination.creator.profileImage}
                    alt={destination.creator.fullName || 'Contributor'}
                    className="h-9 w-9 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
                  >
                    {(destination.creator.fullName || 'T').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span>
                  Contributed by{' '}
                  {destination.creator.id ? (
                    <Link
                      to={`/users/${destination.creator.id}`}
                      className="font-semibold text-[#14362B] transition-colors hover:text-[#F26744]"
                    >
                      {destination.creator.fullName}
                    </Link>
                  ) : (
                    <span className="font-semibold text-[#14362B]">
                      {destination.creator.fullName}
                    </span>
                  )}
                </span>
              </div>
            )}

            <div className="mt-6 border-t border-[#E8E4DA] pt-5 font-body leading-relaxed text-[#4A5550]">
              {destination.description}
            </div>

            <div className="mt-7 flex flex-wrap gap-3">
              <WishlistButton
                itemType="destination"
                itemId={destination.id}
                itemName={destination.name}
                variant="pill"
              />
              <ShareButton
                url={canonicalDestinationUrl}
                title={
                  destination.state
                    ? `${destination.name}, ${destination.state} — Tafera`
                    : `${destination.name} — Tafera`
                }
                text={buildDestinationShareSummary(destination)}
                whatsappText={buildDestinationShareText(
                  destination,
                  canonicalDestinationUrl,
                )}
                xText={buildDestinationShareSummary(destination)}
                ariaLabel={`Share ${destination.name}`}
                size="md"
              />
              {canContribute && (
                <a
                  href="#destination-photo"
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#F26744] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
                >
                  Upload photos
                </a>
              )}
              <a
                href="#destination-gallery"
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#E8E4DA] bg-white px-5 py-2.5 text-sm font-semibold text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                Browse traveller photos
              </a>
              {(destination.isOwner || (user?.id && destination.creator?.id === user.id)) && (
                <Link
                  to={`/my-destinations/${destination.slug}`}
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#14362B]/20 bg-[#FAF8F3] px-5 py-2.5 text-sm font-semibold text-[#14362B] transition-colors hover:bg-[#14362B] hover:text-white"
                >
                  Manage in My Destinations
                </Link>
              )}
            </div>
            <Link
              to="/destinations"
              onClick={() => navigate('/destinations')}
              className="mt-4 inline-flex items-center justify-center gap-2 rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-5 py-2.5 font-nav text-sm font-medium text-[#14362B] transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              Back to destinations
            </Link>
          </div>
        </div>

        {hasKnowBeforeYouGo(destination) && (
          <section
            aria-labelledby="know-before-you-go-heading"
            className="mt-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8"
          >
            <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Practical travel notes
            </span>
            <h2
              id="know-before-you-go-heading"
              className="mt-3 font-heading text-2xl font-semibold tracking-tight text-[#14362B]"
            >
              Know Before You Go
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {destination.budgetTier && (
                <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5550]">
                    Budget tier
                  </p>
                  <p className="mt-1.5 font-heading text-lg font-semibold text-[#14362B]">
                    {getBudgetTierMeta(destination.budgetTier)?.label || destination.budgetTier}
                  </p>
                </div>
              )}
              {destination.bestSeason && (
                <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5550]">
                    Best season
                  </p>
                  <p className="mt-1.5 font-heading text-lg font-semibold text-[#14362B]">
                    {destination.bestSeason}
                  </p>
                </div>
              )}
              {destination.roadAccess && (
                <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5550]">
                    Road &amp; access
                  </p>
                  <p className="mt-1.5 font-heading text-lg font-semibold text-[#14362B]">
                    {getRoadAccessLabel(destination.roadAccess) || destination.roadAccess}
                  </p>
                </div>
              )}
              {destination.localGuideRecommended && (
                <div className="rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6]/70 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#14362B]">
                    Local guidance
                  </p>
                  <p className="mt-1.5 font-heading text-lg font-semibold text-[#14362B]">
                    Local guide recommended
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        <section
          aria-labelledby="destination-guides-heading"
          className="mt-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
                Trusted local hosts
              </span>
              <h2
                id="destination-guides-heading"
                className="mt-3 font-heading text-2xl font-semibold tracking-tight text-[#14362B]"
              >
                Verified Local Guides &amp; Operators
              </h2>
              <p className="mt-1.5 text-sm text-[#4A5550]">
                Connect with identity-verified Nigerian tour guides familiar with {destination.state || destination.name}.
              </p>
            </div>
            <Link
              to="/tour-guides"
              className="inline-flex items-center rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-4 py-2 text-xs font-semibold text-[#14362B] transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              Browse all verified guides →
            </Link>
          </div>

          {guidesLoading ? (
            <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2" aria-label="Loading verified guides">
              {[1, 2].map((item) => (
                <div
                  key={item}
                  className="h-36 animate-pulse rounded-3xl border border-[#E8E4DA] bg-[#FAF8F3]"
                />
              ))}
            </div>
          ) : matchingGuides.length > 0 ? (
            <ul className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
              {matchingGuides.map((guide) => {
                const guideName = guide.user?.fullName || 'Verified Tafera Guide'
                const guideLocation = [guide.city, guide.state].filter(Boolean).join(', ')
                const formattedRate = formatTripBudget(guide.dailyRate, 'NGN')
                const guideUserId = guide.user?.id || guide.userId
                return (
                  <li
                    key={guide.id}
                    className="flex flex-col justify-between rounded-3xl border border-[#E8E4DA] bg-[#FAF8F3] p-5"
                  >
                    <div>
                      <div className="flex items-start gap-3.5">
                        {guide.user?.profileImage ? (
                          <img
                            src={guide.user.profileImage}
                            alt={guideName}
                            className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#14362B] font-heading text-base font-semibold text-[#FAF8F3]"
                          >
                            {guideName.slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {guideUserId ? (
                              <Link
                                to={`/users/${guideUserId}`}
                                className="truncate font-heading text-lg font-semibold text-[#14362B] hover:text-[#F26744]"
                              >
                                {guideName}
                              </Link>
                            ) : (
                              <span className="truncate font-heading text-lg font-semibold text-[#14362B]">
                                {guideName}
                              </span>
                            )}
                            <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#14362B]">
                              Verified Guide
                            </span>
                          </div>
                          {guideLocation && (
                            <p className="mt-0.5 text-xs font-medium text-[#4A5550]">
                              {guideLocation}
                              {formattedRate ? ` · ${formattedRate}/day` : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      {Array.isArray(guide.specialties) && guide.specialties.length > 0 && (
                        <div className="mt-3.5 flex flex-wrap gap-1.5">
                          {guide.specialties.slice(0, 4).map((specialty) => (
                            <span
                              key={specialty}
                              className="rounded-full border border-[#E8E4DA] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#4A5550]"
                            >
                              {specialty}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E8E4DA] pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          if (!isAuthenticated) {
                            navigate('/login')
                            return
                          }
                          setInquiryGuide({
                            id: guideUserId,
                            fullName: guideName,
                            city: guide.city || destination.location || '',
                            state: guide.state || destination.state || '',
                          })
                        }}
                        className="inline-flex items-center justify-center rounded-full bg-[#F26744] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633]"
                      >
                        Send Inquiry
                      </button>
                      {guideUserId && (
                        <Link
                          to={`/users/${guideUserId}`}
                          className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                        >
                          View profile →
                        </Link>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          ) : (
            <div className="mt-6 rounded-2xl border border-dashed border-[#D8D2C5] bg-[#FAF8F3] p-6 text-center">
              <p className="font-heading text-base font-semibold text-[#14362B]">
                No verified local guides listed for this area yet
              </p>
              <p className="mx-auto mt-1.5 max-w-lg text-sm text-[#4A5550]">
                Explore our directory of verified guides across Nigeria, or apply to become a verified local guide if you host trips here.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                <Link
                  to="/tour-guides"
                  className="inline-flex items-center justify-center rounded-full bg-[#F26744] px-5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
                >
                  Browse verified guides
                </Link>
                <Link
                  to="/my-tour-guide"
                  className="inline-flex items-center justify-center rounded-full border border-[#E8E4DA] bg-white px-5 py-2 text-xs font-semibold text-[#14362B] transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Apply as a local guide
                </Link>
              </div>
            </div>
          )}
        </section>

        <section id="destination-gallery" className="mt-14 border-t border-[#E8E4DA] pt-10" aria-labelledby="destination-gallery-title">
          <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
                Traveller gallery
              </p>
              <h2 id="destination-gallery-title" className="mt-3 font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
                Photos from {destination.name}
              </h2>
              <p className="mt-2 text-sm text-[#4A5550]">Discover moments shared by travellers who have been here.</p>
            </div>
            <span className="inline-flex w-fit items-center rounded-full border border-[#E8E4DA] bg-white px-3.5 py-1 text-xs font-semibold text-[#14362B]">
              {images.length} {images.length === 1 ? 'photo' : 'photos'}
            </span>
          </div>

          {galleryError && (
            <p role="alert" className="mb-5 rounded-2xl border border-[#F26744]/30 bg-[#FEF2EE] px-4 py-3 text-sm text-[#9A2F16]">
              {galleryError}
            </p>
          )}
          {gallerySuccess && (
            <p role="status" className="mb-5 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm text-[#14362B]">
              {gallerySuccess}
            </p>
          )}

          {canContribute ? (
            <form onSubmit={submitPhoto} className="mb-10 grid gap-5 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:grid-cols-[1.1fr_1.2fr_auto] sm:items-end sm:p-7">
              <div className="rounded-2xl border-2 border-dashed border-[#D8D2C5] bg-[#FAF8F3] p-4 transition-colors hover:border-[#14362B]/35">
                <label htmlFor="destination-photo" className="mb-2 block text-sm font-semibold text-[#14362B]">Upload a photo</label>
                <input
                  id="destination-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  required
                  onChange={(event) => setPhotoFile(event.target.files?.[0] || null)}
                  className="block w-full text-sm text-[#4A5550] file:mr-3 file:rounded-full file:border file:border-[#E8E4DA] file:bg-white file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#14362B] file:transition-colors hover:file:border-[#14362B] hover:file:bg-[#14362B] hover:file:text-white"
                />
                <p className="mt-2 text-xs text-[#4A5550]">JPEG, PNG or WebP · up to 5 MB</p>
              </div>
              <div>
                <label htmlFor="destination-photo-caption" className="mb-2 block text-sm font-semibold text-[#14362B]">
                  Caption <span className="font-normal text-[#4A5550]">(optional)</span>
                </label>
                <input
                  id="destination-photo-caption"
                  type="text"
                  maxLength={500}
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                  placeholder="e.g., Canopy walkway views at Lekki or misty sunrise over Obudu plateau"
                  className="h-12 w-full rounded-xl border border-[#E8E4DA] bg-white px-4 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
                />
              </div>
              <button
                type="submit"
                disabled={!photoFile || uploading}
                className="min-h-12 rounded-full bg-[#F26744] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {uploading ? 'Uploading…' : 'Upload photo'}
              </button>
            </form>
          ) : (
            <div className="mb-10 flex flex-col gap-4 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-7">
              <p className="text-sm leading-relaxed text-[#4A5550]">
                Have a photo from this destination? Sign in to share it with other travellers.
              </p>
              <Link
                to="/login"
                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-[#F26744] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
              >
                Sign in to contribute
              </Link>
            </div>
          )}

          {isAuthenticated && myImages.length > 0 && (
            <div className="mb-10">
              <h3 className="mb-4 font-heading text-xl font-semibold text-[#14362B]">
                Your contributions <span className="text-sm font-normal text-[#4A5550]">({myImages.length})</span>
              </h3>
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {myImages.map((image) => renderGalleryImage(image, true))}
              </div>
            </div>
          )}

          <div>
            {isAuthenticated && myImages.length > 0 && (
              <h3 className="mb-4 font-heading text-xl font-semibold text-[#14362B]">Community photos</h3>
            )}
            {communityImages.length === 0 ? (
              <p className="rounded-3xl border border-dashed border-[#D8D2C5] bg-white px-6 py-10 text-center text-sm text-[#4A5550]">
                {images.length === 0 ? 'No traveller photos yet. Be the first to share a moment from here.' : 'You are the first to share a photo here.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {communityImages.map((image) => renderGalleryImage(image, false))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Lightbox for gallery images */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/90 p-4 backdrop-blur-sm"
          onClick={closeLightbox}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="relative flex max-h-[90vh] max-w-4xl flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={closeLightbox}
              className="absolute right-3 top-3 rounded-full bg-[#14362B]/70 p-2 text-[#FAF8F3] transition-colors hover:bg-[#F26744] hover:text-white"
              aria-label="Close"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                strokeWidth="1.75"
                stroke="currentColor"
                fill="none"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
            <img
              src={lightboxImage.imageUrl}
              alt={lightboxImage.altText || destination.name}
              className="max-h-[80vh] max-w-full rounded-2xl border border-white/20 object-contain shadow-xl"
              loading="lazy"
              onError={(e) => {
                e.target.src = '/Tafera logo.svg'
                e.target.alt = 'Image unavailable'
              }}
            />
            <p className="mt-4 text-sm text-[#FAF8F3]/85">
              {lightboxImage.altText || destination.name}
            </p>
          </div>
        </div>
      )}

      <TripInquiryModal
        isOpen={Boolean(inquiryGuide)}
        guide={inquiryGuide}
        onClose={() => setInquiryGuide(null)}
      />
    </section>
  )
}
