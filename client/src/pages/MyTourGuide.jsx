import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedGuideBadge, VerifiedUserBadge } from '../components/common/VerifiedBadge'
import { useAuth } from '../contexts/AuthContext'
import { getErrorMessage } from '../services/errors'
import {
  applyAsTourGuide,
  fetchMyTourGuide,
  updateTourGuideRequest,
} from '../services/tourGuides'

const NIGERIAN_STATES = [
  'Abia',
  'Adamawa',
  'Akwa Ibom',
  'Anambra',
  'Bauchi',
  'Bayelsa',
  'Benue',
  'Borno',
  'Cross River',
  'Delta',
  'Ebonyi',
  'Edo',
  'Ekiti',
  'Enugu',
  'FCT Abuja',
  'Gombe',
  'Imo',
  'Jigawa',
  'Kaduna',
  'Kano',
  'Katsina',
  'Kebbi',
  'Kogi',
  'Kwara',
  'Lagos',
  'Nasarawa',
  'Niger',
  'Ogun',
  'Ondo',
  'Osun',
  'Oyo',
  'Plateau',
  'Rivers',
  'Sokoto',
  'Taraba',
  'Yobe',
  'Zamfara',
]

const SPECIALTY_OPTIONS = [
  'Cultural Heritage',
  'Food & Nightlife',
  'Nature & Waterfalls',
  'City Tours',
  'Wildlife & Safari',
  'Historical Sites',
  'Beach & Coastal',
  'Photography Walks',
]

const LANGUAGE_OPTIONS = [
  'English',
  'Nigerian Pidgin',
  'Yoruba',
  'Igbo',
  'Hausa',
  'Efik',
  'French',
]

const inputClass =
  'w-full rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-2 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary'

const requestStatusClass = (status) => {
  if (status === 'accepted') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  if (status === 'completed') return 'bg-tafera-primary/15 text-tafera-primary'
  if (status === 'declined' || status === 'cancelled') {
    return 'bg-red-500/15 text-red-700 dark:text-red-300'
  }
  return 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
}

export default function MyTourGuide() {
  const { isLoading: authLoading } = useAuth()
  const [profile, setProfile] = useState(null)
  const [incomingRequests, setIncomingRequests] = useState([])
  const [outgoingRequests, setOutgoingRequests] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  const [showResubmitForm, setShowResubmitForm] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [busyRequestId, setBusyRequestId] = useState(null)

  const [form, setForm] = useState({
    city: '',
    state: 'Lagos',
    bio: '',
    specialties: ['City Tours'],
    languages: ['English'],
    dailyRate: '',
    yearsExperience: '1',
    nin: '',
  })
  const [selfieFile, setSelfieFile] = useState(null)
  const [selfiePreview, setSelfiePreview] = useState(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchMyTourGuide()
      setProfile(data.profile || null)
      setIncomingRequests(data.incomingRequests || [])
      setOutgoingRequests(data.outgoingRequests || [])
      if (data.profile) {
        setForm((current) => ({
          ...current,
          city: data.profile.city || current.city,
          state: data.profile.state || current.state,
          bio: data.profile.bio || current.bio,
          specialties:
            data.profile.specialties?.length > 0
              ? data.profile.specialties
              : current.specialties,
          languages:
            data.profile.languages?.length > 0 ? data.profile.languages : current.languages,
          dailyRate:
            data.profile.dailyRate !== null && data.profile.dailyRate !== undefined
              ? String(data.profile.dailyRate)
              : '',
          yearsExperience: String(data.profile.yearsExperience ?? 0),
        }))
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!authLoading) loadDashboard()
  }, [authLoading, loadDashboard])

  useEffect(() => {
    if (!selfieFile) {
      setSelfiePreview(null)
      return undefined
    }
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return undefined
    }
    const previewUrl = URL.createObjectURL(selfieFile)
    setSelfiePreview(previewUrl)
    return () => {
      if (typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [selfieFile])

  const toggleArrayValue = (field, item) => {
    setForm((current) => {
      const exists = current[field].includes(item)
      return {
        ...current,
        [field]: exists
          ? current[field].filter((v) => v !== item)
          : [...current[field], item],
      }
    })
  }

  const handleSubmitApplication = async (event) => {
    event.preventDefault()
    setError(null)
    setNotice(null)

    if (!/^\d{11}$/.test(form.nin.trim())) {
      setError('Please enter a valid 11-digit National Identification Number (NIN).')
      return
    }
    if (!selfieFile) {
      setError('Please upload or capture a clear selfie verification photo.')
      return
    }
    if (form.specialties.length === 0) {
      setError('Please select at least one specialty.')
      return
    }
    if (form.languages.length === 0) {
      setError('Please select at least one language.')
      return
    }

    setSubmitting(true)
    try {
      const submitted = await applyAsTourGuide({
        city: form.city.trim(),
        state: form.state,
        bio: form.bio.trim(),
        specialties: form.specialties,
        languages: form.languages,
        dailyRate: form.dailyRate === '' ? null : Number(form.dailyRate),
        yearsExperience: Number(form.yearsExperience) || 0,
        nin: form.nin.trim(),
        selfie: selfieFile,
      })
      setProfile(submitted)
      setShowResubmitForm(false)
      setSelfieFile(null)
      setForm((current) => ({ ...current, nin: '' }))
      setNotice(
        'Your tour guide application has been submitted for admin verification. You will see your verified guide dashboard here once approved.',
      )
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleRequestAction = async (requestId, status) => {
    setBusyRequestId(requestId)
    setError(null)
    setNotice(null)
    try {
      await updateTourGuideRequest(requestId, status)
      await loadDashboard()
      const messages = {
        accepted: 'Traveller request accepted.',
        declined: 'Traveller request declined.',
        completed: 'Tour marked as completed.',
        cancelled: 'Your tour guide request was cancelled.',
      }
      setNotice(messages[status] || 'Request updated.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyRequestId(null)
    }
  }

  const isVerifiedGuide = profile?.verificationStatus === 'verified'
  const shouldShowApplicationForm =
    !profile ||
    profile.verificationStatus === 'rejected' ||
    (profile.verificationStatus === 'pending' && showResubmitForm)

  if (authLoading || loading) {
    return (
      <main className="app-container py-10">
        <div
          className="h-44 animate-pulse rounded-2xl border border-tafera-border bg-tafera-surface"
          aria-label="Loading tour guide dashboard"
        />
      </main>
    )
  }

  return (
    <main className="bg-tafera-bg py-8 sm:py-12">
      <div className="app-container">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
              {isVerifiedGuide ? 'Verified guide workspace' : 'Tour guide verification'}
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-tafera-text sm:text-4xl">
              My Tour Guide
            </h1>
            <p className="mt-2 text-sm text-tafera-text-muted sm:text-base">
              {isVerifiedGuide
                ? 'Manage incoming traveller requests and track your outgoing bookings in one place.'
                : 'Apply with your NIN and selfie verification photo to become a trusted local guide on Tafera.'}
            </p>
          </div>
          <Link to="/tour-guides">
            <Button variant="outline">Browse Tour Guides</Button>
          </Link>
        </header>

        {notice && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-tafera-text"
          >
            {notice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-tafera-text"
          >
            {error}
          </div>
        )}

        {profile && (
          <section
            aria-label="Verification status"
            className={`mb-8 rounded-2xl border p-5 shadow-soft sm:p-6 ${
              profile.verificationStatus === 'verified'
                ? 'border-emerald-500/30 bg-emerald-500/5'
                : profile.verificationStatus === 'rejected'
                  ? 'border-red-500/30 bg-red-500/5'
                  : 'border-amber-500/30 bg-amber-500/5'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {profile.verificationStatus === 'verified' ? (
                    <>
                      <VerifiedGuideBadge />
                      <VerifiedUserBadge />
                    </>
                  ) : (
                    <span
                      className={`rounded-full px-3 py-0.5 text-xs font-bold uppercase tracking-wide ${
                        profile.verificationStatus === 'rejected'
                          ? 'bg-red-500/15 text-red-700 dark:text-red-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {profile.verificationStatus === 'rejected'
                        ? 'Action Needed'
                        : 'Pending Review'}
                    </span>
                  )}
                  <span className="text-sm font-semibold text-tafera-text">
                    {profile.city}, {profile.state}
                  </span>
                </div>

                {profile.verificationStatus === 'pending' && (
                  <p className="mt-2 text-sm text-tafera-text-muted">
                    Our admin team is reviewing your NIN ({profile.maskedNin || 'submitted'}) and
                    selfie verification photo. Once approved, your profile will appear in the
                    public Tour Guides directory and <strong>My Tour Guide</strong> will unlock in
                    your My Travels menu.
                  </p>
                )}

                {profile.verificationStatus === 'verified' && (
                  <p className="mt-2 text-sm text-tafera-text-muted">
                    Your profile is live in the public Tour Guides directory. Verified NIN:{' '}
                    <span className="font-semibold text-tafera-text">{profile.maskedNin}</span>.
                  </p>
                )}

                {profile.verificationStatus === 'rejected' && (
                  <div className="mt-2 text-sm text-tafera-text">
                    <p className="font-semibold text-red-600 dark:text-red-400">
                      Your previous application was not approved:
                    </p>
                    <p className="mt-1 text-tafera-text-muted">
                      {profile.rejectionReason ||
                        'Please update your verification details and resubmit a clear selfie photo.'}
                    </p>
                  </div>
                )}
              </div>

              {profile.verificationStatus === 'pending' && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowResubmitForm((open) => !open)}
                >
                  {showResubmitForm ? 'Hide resubmission form' : 'Update application'}
                </Button>
              )}
            </div>
          </section>
        )}

        {shouldShowApplicationForm && (
          <section
            aria-label="Tour guide verification application"
            className="mx-auto mb-10 max-w-2xl rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft sm:p-7"
          >
            <h2 className="font-heading text-xl font-bold text-tafera-text">
              {profile?.verificationStatus === 'rejected'
                ? 'Resubmit your Tour Guide application'
                : 'Apply to become a verified Tour Guide'}
            </h2>
            <p className="mt-1.5 text-sm text-tafera-text-muted">
              Complete your guide profile with an 11-digit Nigerian NIN and a live selfie photo for
              admin review. Your NIN and selfie are strictly private and are never shown publicly.
            </p>

            <form onSubmit={handleSubmitApplication} className="mt-6 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="tg-city" className="mb-1 block text-sm font-medium text-tafera-text">
                    City
                  </label>
                  <input
                    id="tg-city"
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="e.g., Lekki, Calabar, Bauchi"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tg-state" className="mb-1 block text-sm font-medium text-tafera-text">
                    Nigerian State
                  </label>
                  <select
                    id="tg-state"
                    required
                    value={form.state}
                    onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                    className={inputClass}
                  >
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st} className="bg-tafera-card text-tafera-text">
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="tg-bio" className="mb-1 block text-sm font-medium text-tafera-text">
                  Guide Bio
                </label>
                <textarea
                  id="tg-bio"
                  rows="4"
                  required
                  minLength="20"
                  maxLength="2000"
                  value={form.bio}
                  onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
                  placeholder="Introduce yourself and share local spots you guide — e.g., Lekki Conservation Centre, Obudu Mountain Resort, Yankari Game Reserve, or Erin Ijesha Waterfalls."
                  className={inputClass}
                />
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-tafera-text">Specialties</p>
                <div className="flex flex-wrap gap-2">
                  {SPECIALTY_OPTIONS.map((item) => {
                    const selected = form.specialties.includes(item)
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleArrayValue('specialties', item)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                          selected
                            ? 'bg-tafera-primary text-tafera-on-primary'
                            : 'border border-tafera-border bg-tafera-card text-tafera-text-muted hover:text-tafera-text'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-medium text-tafera-text">Languages spoken</p>
                <div className="flex flex-wrap gap-2">
                  {LANGUAGE_OPTIONS.map((item) => {
                    const selected = form.languages.includes(item)
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleArrayValue('languages', item)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                          selected
                            ? 'bg-tafera-primary text-tafera-on-primary'
                            : 'border border-tafera-border bg-tafera-card text-tafera-text-muted hover:text-tafera-text'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="tg-rate" className="mb-1 block text-sm font-medium text-tafera-text">
                    Daily Rate in NGN (optional)
                  </label>
                  <input
                    id="tg-rate"
                    type="number"
                    min="0"
                    max="10000000"
                    value={form.dailyRate}
                    onChange={(e) => setForm((f) => ({ ...f, dailyRate: e.target.value }))}
                    placeholder="e.g., 35000"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="tg-years" className="mb-1 block text-sm font-medium text-tafera-text">
                    Years of Experience
                  </label>
                  <input
                    id="tg-years"
                    type="number"
                    min="0"
                    max="60"
                    value={form.yearsExperience}
                    onChange={(e) => setForm((f) => ({ ...f, yearsExperience: e.target.value }))}
                    className={inputClass}
                  />
                </div>
              </div>

              <div className="rounded-xl border border-tafera-border bg-tafera-bg p-4 space-y-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-tafera-primary">
                  Identity Verification (Private — Admin Only)
                </p>

                <div>
                  <label htmlFor="tg-nin" className="mb-1 block text-sm font-medium text-tafera-text">
                    National Identification Number (11-digit NIN)
                  </label>
                  <input
                    id="tg-nin"
                    type="text"
                    inputMode="numeric"
                    pattern="\d{11}"
                    maxLength={11}
                    required
                    value={form.nin}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, nin: e.target.value.replace(/\D/g, '').slice(0, 11) }))
                    }
                    placeholder="Enter 11-digit NIN"
                    className={inputClass}
                  />
                  <p className="mt-1 text-xs text-tafera-text-muted">
                    Encrypted/hashed on submission. Only the last 4 digits are shown to admins.
                  </p>
                </div>

                <div>
                  <label htmlFor="tg-selfie" className="mb-1 block text-sm font-medium text-tafera-text">
                    Selfie Verification Photo
                  </label>
                  <input
                    id="tg-selfie"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="user"
                    onChange={(e) => setSelfieFile(e.target.files?.[0] || null)}
                    className="block w-full text-sm text-tafera-text file:mr-3 file:rounded-md file:border file:border-tafera-border file:bg-tafera-card file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-tafera-text hover:file:bg-tafera-surface"
                  />
                  {selfiePreview && (
                    <div className="mt-3">
                      <img
                        src={selfiePreview}
                        alt="Selfie verification preview"
                        className="h-32 w-32 rounded-xl border border-tafera-border object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>

              <p className="rounded-lg border border-tafera-border bg-tafera-bg/60 px-3.5 py-2.5 text-xs leading-relaxed text-tafera-text-muted">
                Your NIN and selfie are used solely to verify your identity and guide authenticity
                and are never displayed publicly. Read our{' '}
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-tafera-primary hover:underline"
                >
                  Privacy Policy
                </a>
                .
              </p>

              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Submitting application...' : 'Submit verification application'}
                </Button>
                {profile?.verificationStatus === 'pending' && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowResubmitForm(false)}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          </section>
        )}

        {isVerifiedGuide && (
          <section className="mb-10" aria-label="Incoming traveller requests">
            <h2 className="mb-4 font-heading text-xl font-bold text-tafera-text">
              Incoming Traveller Requests ({incomingRequests.length})
            </h2>
            {incomingRequests.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-10 text-center text-sm text-tafera-text-muted">
                No incoming traveller requests yet. When travellers request your guiding services,
                you can accept, decline, or mark tours completed here.
              </div>
            ) : (
              <ul className="space-y-4">
                {incomingRequests.map((req) => (
                  <li
                    key={req.id}
                    className="rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-heading text-base font-bold text-tafera-text">
                            {req.requester?.fullName || 'Tafera Traveller'}
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${requestStatusClass(req.status)}`}
                          >
                            {req.status}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-tafera-text-muted">
                          {req.city}, {req.state} · {req.startDate} – {req.endDate} ·{' '}
                          {req.groupSize} {req.groupSize === 1 ? 'traveller' : 'travellers'}
                        </p>
                        {req.notes && (
                          <p className="mt-2 text-sm text-tafera-text">{req.notes}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {req.status === 'pending' && (
                          <>
                            <Button
                              size="sm"
                              disabled={busyRequestId === req.id}
                              onClick={() => handleRequestAction(req.id, 'accepted')}
                            >
                              Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyRequestId === req.id}
                              onClick={() => handleRequestAction(req.id, 'declined')}
                            >
                              Decline
                            </Button>
                          </>
                        )}
                        {req.status === 'accepted' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busyRequestId === req.id}
                            onClick={() => handleRequestAction(req.id, 'completed')}
                          >
                            Mark Completed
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

        <section aria-label="Outgoing guide requests">
          <h2 className="mb-4 font-heading text-xl font-bold text-tafera-text">
            Your Guide Requests ({outgoingRequests.length})
          </h2>
          {outgoingRequests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-10 text-center text-sm text-tafera-text-muted">
              You haven’t requested a tour guide yet.{' '}
              <Link to="/tour-guides" className="font-semibold text-tafera-primary hover:underline">
                Explore verified tour guides
              </Link>
              .
            </div>
          ) : (
            <ul className="space-y-4">
              {outgoingRequests.map((req) => (
                <li
                  key={req.id}
                  className="rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-heading text-base font-bold text-tafera-text">
                          {req.guide?.user?.fullName || 'Verified Tour Guide'}
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${requestStatusClass(req.status)}`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-tafera-text-muted">
                        {req.city}, {req.state} · {req.startDate} – {req.endDate} ·{' '}
                        {req.groupSize} {req.groupSize === 1 ? 'traveller' : 'travellers'}
                      </p>
                      {req.notes && <p className="mt-2 text-sm text-tafera-text">{req.notes}</p>}
                    </div>

                    {['pending', 'accepted'].includes(req.status) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyRequestId === req.id}
                        onClick={() => handleRequestAction(req.id, 'cancelled')}
                      >
                        Cancel Request
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
