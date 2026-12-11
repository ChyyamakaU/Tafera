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
import {
  NIGERIAN_STATES,
  getCapitalForState,
  getStateCapitalMismatch,
  normalizeStateName,
  resolveCityOnStateChange,
} from '../constants/nigeriaStates'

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
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

const requestStatusClass = (status) => {
  if (status === 'accepted') return 'bg-[#E1EFE6] text-[#14362B]'
  if (status === 'completed') return 'border border-[#14362B]/15 bg-[#E1EFE6] text-[#14362B]'
  if (status === 'declined' || status === 'cancelled') {
    return 'bg-[#FDECE8] text-[#B83B1D]'
  }
  return 'bg-[#FDF3DC] text-[#8A5A00]'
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
          state: normalizeStateName(data.profile.state) || data.profile.state || current.state,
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
    const canonicalState = normalizeStateName(form.state)
    if (!canonicalState) {
      setError('Select a valid Nigerian state or Federal Capital Territory.')
      return
    }
    const mismatch = getStateCapitalMismatch(canonicalState, form.city)
    if (mismatch) {
      setError(mismatch.message)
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
      <main className="min-h-screen bg-[#FAF8F3] py-12 sm:py-16">
        <div className="app-container">
          <div
            className="h-44 animate-pulse rounded-3xl border border-[#E8E4DA] bg-[#ECE7DC]"
            aria-label="Loading tour guide dashboard"
          />
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#FAF8F3] py-12 sm:py-16">
      <div className="app-container">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              {isVerifiedGuide ? 'Verified guide workspace' : 'Tour guide verification'}
            </p>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl lg:text-5xl">
              My Tour Guide
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              {isVerifiedGuide
                ? 'Manage incoming traveller requests and track your outgoing bookings in one place.'
                : 'Apply with your NIN and selfie verification photo to become a trusted local guide on Tafera.'}
            </p>
          </div>
          <Link to="/tour-guides">
            <Button
              variant="outline"
              className="border-[#E8E4DA] bg-white px-6 py-2.5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              Browse Tour Guides
            </Button>
          </Link>
        </header>

        {notice && (
          <div
            role="status"
            className="mb-6 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm text-[#14362B]"
          >
            {notice}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
          >
            {error}
          </div>
        )}

        {profile && (
          <section
            aria-label="Verification status"
            className={`mb-8 rounded-3xl border p-6 shadow-sm sm:p-7 ${
              profile.verificationStatus === 'verified'
                ? 'border-[#14362B]/15 bg-[#E1EFE6]'
                : profile.verificationStatus === 'rejected'
                  ? 'border-[#F26744]/30 bg-[#FDECE8]'
                  : 'border-[#D99B16]/30 bg-[#FDF3DC]'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  {profile.verificationStatus === 'verified' ? (
                    <>
                      <VerifiedGuideBadge />
                      <VerifiedUserBadge />
                    </>
                  ) : (
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
                        profile.verificationStatus === 'rejected'
                          ? 'bg-white/80 text-[#B83B1D]'
                          : 'bg-white/80 text-[#8A5A00]'
                      }`}
                    >
                      {profile.verificationStatus === 'rejected'
                        ? 'Action Needed'
                        : 'Pending Review'}
                    </span>
                  )}
                  <span className="text-sm font-semibold text-[#14362B]">
                    {profile.city}, {profile.state}
                  </span>
                </div>

                {profile.verificationStatus === 'pending' && (
                  <p className="mt-2.5 text-sm leading-relaxed text-[#4A5550]">
                    Our admin team is reviewing your NIN ({profile.maskedNin || 'submitted'}) and
                    selfie verification photo. Once approved, your profile will appear in the
                    public Tour Guides directory and <strong className="text-[#14362B]">My Tour Guide</strong> will unlock in
                    your My Travels menu.
                  </p>
                )}

                {profile.verificationStatus === 'verified' && (
                  <p className="mt-2.5 text-sm leading-relaxed text-[#4A5550]">
                    Your profile is live in the public Tour Guides directory. Verified NIN:{' '}
                    <span className="font-semibold text-[#14362B]">{profile.maskedNin}</span>.
                  </p>
                )}

                {profile.verificationStatus === 'rejected' && (
                  <div className="mt-2.5 text-sm text-[#14362B]">
                    <p className="font-semibold text-[#B83B1D]">
                      Your previous application was not approved:
                    </p>
                    <p className="mt-1 text-[#4A5550]">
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
                  className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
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
            className="mx-auto mb-10 max-w-2xl rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8"
          >
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              {profile?.verificationStatus === 'rejected'
                ? 'Resubmit your Tour Guide application'
                : 'Apply to become a verified Tour Guide'}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5550]">
              Complete your guide profile with an 11-digit Nigerian NIN and a live selfie photo for
              admin review. Your NIN and selfie are strictly private and are never shown publicly.
            </p>

            <form onSubmit={handleSubmitApplication} className="mt-6 space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="tg-state" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                    Nigerian State
                  </label>
                  <select
                    id="tg-state"
                    required
                    value={form.state}
                    onChange={(e) => {
                      const nextState = e.target.value
                      setError(null)
                      setForm((f) => ({
                        ...f,
                        state: nextState,
                        city: resolveCityOnStateChange(f.state, nextState, f.city),
                      }))
                    }}
                    className={inputClass}
                  >
                    {form.state && !normalizeStateName(form.state) && (
                      <option value={form.state} className="bg-white text-[#B83B1D]">
                        {form.state} (legacy — select a valid Nigerian state)
                      </option>
                    )}
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st} className="bg-white text-[#14362B]">
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="tg-capital" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                    State capital
                  </label>
                  <input
                    id="tg-capital"
                    type="text"
                    readOnly
                    value={getCapitalForState(form.state) || ''}
                    placeholder="Select a state first"
                    className="w-full rounded-xl border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#4A5550] cursor-not-allowed focus:outline-none"
                  />
                  <p className="mt-1 text-xs text-[#4A5550]">
                    Automatically matched to the selected state
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="tg-city" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                    City
                  </label>
                  <input
                    id="tg-city"
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => {
                      setError(null)
                      setForm((f) => ({ ...f, city: e.target.value }))
                    }}
                    placeholder="e.g., Lekki, Calabar, Bauchi"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="tg-bio" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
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
                <p className="mb-2 text-sm font-semibold text-[#14362B]">Specialties</p>
                <div className="flex flex-wrap gap-2">
                  {SPECIALTY_OPTIONS.map((item) => {
                    const selected = form.specialties.includes(item)
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleArrayValue('specialties', item)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border border-[#14362B]/25 bg-[#E1EFE6] text-[#14362B]'
                            : 'border border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#14362B]/40 hover:text-[#14362B]'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold text-[#14362B]">Languages spoken</p>
                <div className="flex flex-wrap gap-2">
                  {LANGUAGE_OPTIONS.map((item) => {
                    const selected = form.languages.includes(item)
                    return (
                      <button
                        key={item}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleArrayValue('languages', item)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          selected
                            ? 'border border-[#14362B]/25 bg-[#E1EFE6] text-[#14362B]'
                            : 'border border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#14362B]/40 hover:text-[#14362B]'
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
                  <label htmlFor="tg-rate" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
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
                  <label htmlFor="tg-years" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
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

              <div className="space-y-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5">
                <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#14362B]">
                  Identity Verification (Private — Admin Only)
                </p>

                <div>
                  <label htmlFor="tg-nin" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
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
                  <p className="mt-1.5 text-xs text-[#4A5550]">
                    Encrypted/hashed on submission. Only the last 4 digits are shown to admins.
                  </p>
                </div>

                <div className="rounded-2xl border-2 border-dashed border-[#D8D2C5] bg-white p-4">
                  <label htmlFor="tg-selfie" className="mb-2 block text-sm font-semibold text-[#14362B]">
                    Selfie Verification Photo
                  </label>
                  <input
                    id="tg-selfie"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="user"
                    onChange={(e) => setSelfieFile(e.target.files?.[0] || null)}
                    className="block w-full text-sm text-[#4A5550] file:mr-3 file:rounded-full file:border file:border-[#E8E4DA] file:bg-[#E1EFE6] file:px-4 file:py-1.5 file:text-xs file:font-semibold file:text-[#14362B] hover:file:bg-[#14362B] hover:file:text-white"
                  />
                  {selfiePreview && (
                    <div className="mt-3">
                      <img
                        src={selfiePreview}
                        alt="Selfie verification preview"
                        className="h-32 w-32 rounded-2xl border border-[#E8E4DA] object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>

              <p className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] px-4 py-3 text-xs leading-relaxed text-[#4A5550]">
                Your NIN and selfie are used solely to verify your identity and guide authenticity
                and are never displayed publicly. Read our{' '}
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#14362B] underline hover:text-[#F26744]"
                >
                  Privacy Policy
                </a>
                .
              </p>

              <div className="flex flex-wrap gap-2.5">
                <Button
                  type="submit"
                  variant="accent"
                  disabled={submitting}
                  className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  {submitting ? 'Submitting application...' : 'Submit verification application'}
                </Button>
                {profile?.verificationStatus === 'pending' && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setShowResubmitForm(false)}
                    className="text-[#4A5550] hover:bg-[#FAF8F3] hover:text-[#14362B]"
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
            <h2 className="mb-4 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              Incoming Traveller Requests ({incomingRequests.length})
            </h2>
            {incomingRequests.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-[#D8D2C5] bg-white px-6 py-12 text-center text-sm text-[#4A5550] shadow-sm">
                No incoming traveller requests yet. When travellers request your guiding services,
                you can accept, decline, or mark tours completed here.
              </div>
            ) : (
              <ul className="space-y-4">
                {incomingRequests.map((req) => (
                  <li
                    key={req.id}
                    className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="font-heading text-lg font-semibold text-[#14362B]">
                            {req.requester?.fullName || 'Tafera Traveller'}
                          </h3>
                          <span
                            className={`rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${requestStatusClass(req.status)}`}
                          >
                            {req.status}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-[#4A5550]">
                          {req.city}, {req.state} · {req.startDate} – {req.endDate} ·{' '}
                          {req.groupSize} {req.groupSize === 1 ? 'traveller' : 'travellers'}
                        </p>
                        {req.notes && (
                          <p className="mt-2.5 text-sm leading-relaxed text-[#14362B]">{req.notes}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {req.status === 'pending' && (
                          <>
                            <Button
                              size="sm"
                              variant="accent"
                              disabled={busyRequestId === req.id}
                              onClick={() => handleRequestAction(req.id, 'accepted')}
                              className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                            >
                              Accept
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={busyRequestId === req.id}
                              onClick={() => handleRequestAction(req.id, 'declined')}
                              className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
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
                            className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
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
          <h2 className="mb-4 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
            Your Guide Requests ({outgoingRequests.length})
          </h2>
          {outgoingRequests.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-[#D8D2C5] bg-white px-6 py-12 text-center text-sm text-[#4A5550] shadow-sm">
              You haven’t requested a tour guide yet.{' '}
              <Link to="/tour-guides" className="font-semibold text-[#14362B] underline hover:text-[#F26744]">
                Explore verified tour guides
              </Link>
              .
            </div>
          ) : (
            <ul className="space-y-4">
              {outgoingRequests.map((req) => (
                <li
                  key={req.id}
                  className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-heading text-lg font-semibold text-[#14362B]">
                          {req.guide?.user?.fullName || 'Verified Tour Guide'}
                        </h3>
                        <span
                          className={`rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${requestStatusClass(req.status)}`}
                        >
                          {req.status}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-[#4A5550]">
                        {req.city}, {req.state} · {req.startDate} – {req.endDate} ·{' '}
                        {req.groupSize} {req.groupSize === 1 ? 'traveller' : 'travellers'}
                      </p>
                      {req.notes && <p className="mt-2.5 text-sm leading-relaxed text-[#14362B]">{req.notes}</p>}
                    </div>

                    {['pending', 'accepted'].includes(req.status) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyRequestId === req.id}
                        onClick={() => handleRequestAction(req.id, 'cancelled')}
                        className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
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
