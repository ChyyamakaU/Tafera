import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import ShareButton from '../components/common/ShareButton'
import ProfileActivitySections from '../components/profile/ProfileActivitySections'
import ProfileWishlistSection from '../components/profile/ProfileWishlistSection'
import FollowConnectionsModal from '../components/profile/FollowConnectionsModal'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { getProfile, updateProfile, uploadProfileImage } from '../services/auth'
import { getFollowers, getFollowing } from '../services/users'
import { getErrorMessage, getFieldErrors } from '../services/errors'
import {
  NIGERIAN_STATES,
  getCapitalForState,
  getStateCapitalMismatch,
  normalizeStateName,
  resolveCityOnStateChange,
} from '../constants/nigeriaStates'

const PROFILE_FIELDS = ['fullName', 'username', 'bio', 'city', 'state', 'websiteUrl', 'instagramUrl', 'tiktokUrl', 'youtubeUrl']
const initialForm = {
  fullName: '', username: '', bio: '', city: '', state: '', websiteUrl: '',
  instagramUrl: '', tiktokUrl: '', youtubeUrl: '',
}
const inputClass = 'mt-1 w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'
const readOnlyCapitalClass = 'mt-1 w-full rounded-xl border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#4A5550] cursor-not-allowed focus:outline-none'
const MAX_AVATAR_BYTES = 5 * 1024 * 1024
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export default function Profile() {
  const { user: authUser, isAuthenticated, isLoading: authLoading } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const [profile, setProfile] = useState(null)
  const [form, setForm] = useState(initialForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [success, setSuccess] = useState(false)
  const [isEditing, setIsEditing] = useState(false)
  const [avatarFile, setAvatarFile] = useState(null)
  const [followersCount, setFollowersCount] = useState(0)
  const [followingCount, setFollowingCount] = useState(0)
  const [countsLoading, setCountsLoading] = useState(false)
  const [connectionsModal, setConnectionsModal] = useState({ open: false, type: 'followers' })
  const navigate = useNavigate()
  const avatarPreview = useMemo(() => avatarFile ? URL.createObjectURL(avatarFile) : null, [avatarFile])

  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview) }, [avatarPreview])

  const applyProfile = (user) => {
    setProfile(user)
    const nextForm = Object.fromEntries(PROFILE_FIELDS.map((field) => [field, user[field] || '']))
    if (nextForm.state) {
      nextForm.state = normalizeStateName(nextForm.state) || nextForm.state
    }
    setForm(nextForm)
  }

  const loadProfile = async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await getProfile()
      applyProfile(response)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (authLoading) return
    if (!isAuthenticated) {
      navigate('/login')
      return
    }
    loadProfile()
  }, [authLoading, isAuthenticated, navigate])

  useEffect(() => {
    if (!profile?.id) return undefined
    let active = true
    setCountsLoading(true)
    Promise.allSettled([
      getFollowers(profile.id, { page: 1, limit: 1 }),
      getFollowing(profile.id, { page: 1, limit: 1 }),
    ]).then(([followersResult, followingResult]) => {
      if (!active) return
      if (followersResult.status === 'fulfilled') {
        const data = followersResult.value
        setFollowersCount(data?.pagination?.total ?? data?.followers?.length ?? 0)
      }
      if (followingResult.status === 'fulfilled') {
        const data = followingResult.value
        setFollowingCount(data?.pagination?.total ?? data?.following?.length ?? 0)
      }
      setCountsLoading(false)
    })
    return () => {
      active = false
    }
  }, [profile?.id])

  const handleSave = async (event) => {
    event.preventDefault()
    setError(null)
    setSuccess(false)
    setFieldErrors({})
    if (form.fullName.trim().length < 2) {
      setError('Full name must be at least 2 characters long.')
      return
    }
    if (form.state.trim()) {
      const canonicalState = normalizeStateName(form.state)
      if (!canonicalState) {
        setError('Select a valid Nigerian state or Federal Capital Territory.')
        setFieldErrors({ state: 'Select a valid Nigerian state or Federal Capital Territory.' })
        return
      }
      if (form.city.trim()) {
        const mismatch = getStateCapitalMismatch(canonicalState, form.city)
        if (mismatch) {
          setError(mismatch.message)
          setFieldErrors({ city: mismatch.message })
          return
        }
      }
    }
    setSaving(true)
    try {
      const input = Object.fromEntries(PROFILE_FIELDS.map((field) => [field, form[field].trim() || null]))
      input.fullName = form.fullName.trim()
      const response = await updateProfile(input)
      applyProfile(response)
      setSuccess(true)
      setIsEditing(false)
    } catch (err) {
      setError(getErrorMessage(err))
      setFieldErrors(Object.fromEntries(getFieldErrors(err).map((item) => [item.field, item.message])))
    } finally {
      setSaving(false)
    }
  }

  const handleAvatar = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setError(null)
    if (!IMAGE_TYPES.includes(file.type) || file.size > MAX_AVATAR_BYTES) {
      setError('Choose a JPEG, PNG or WebP image no larger than 5 MB.')
      event.target.value = ''
      return
    }
    setAvatarFile(file)
    setSaving(true)
    try {
      const updated = await uploadProfileImage(file)
      applyProfile(updated)
      setAvatarFile(null)
      setSuccess(true)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
      event.target.value = ''
    }
  }

  if (loading) return (
    <main className="min-h-screen bg-[#FAF8F3] py-16">
      <div className="app-container">
        <div className="animate-pulse rounded-3xl border border-[#E8E4DA] bg-white p-10 text-center text-sm font-medium text-[#4A5550] shadow-sm">
          <div className="mx-auto mb-4 h-20 w-20 rounded-full bg-[#ECE7DC]" />
          <div className="mx-auto mb-3 h-4 w-48 rounded-full bg-[#E5DFD2]" />
          Loading your traveller profile…
        </div>
      </div>
    </main>
  )

  const isIdentityVerified = Boolean(
    profile?.isIdentityVerified ?? authUser?.isIdentityVerified,
  )
  const identityVerificationStatus =
    profile?.identityVerificationStatus ||
    authUser?.identityVerificationStatus ||
    (isIdentityVerified ? 'verified' : 'unverified')

  const verificationBannerCopy =
    identityVerificationStatus === 'pending'
      ? {
          text: 'Verification pending review — we will update your badge once your NIN & Selfie check is complete.',
          cta: 'View Status',
          tone: 'border-[#E8D5A3] bg-[#FDF3DC] text-[#8A5A00]',
        }
      : identityVerificationStatus === 'rejected'
        ? {
            text: 'Verification needs attention — update your NIN & Selfie to host Group Trips & post Safety Alerts.',
            cta: 'View Status',
            tone: 'border-[#F26744]/30 bg-[#FDECE8] text-[#B83B1D]',
          }
        : {
            text: 'Verify your identity to host Group Trips & post Safety Alerts.',
            cta: 'Get Verified',
            tone: 'border-[#E8E4DA] bg-white text-[#14362B] shadow-sm',
          }

  return (
    <main className="min-h-screen bg-[#FAF8F3] py-8 sm:py-12">
      <div className="app-container">
        <header className="mb-6 sm:mb-8">
          <h1 className="font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl">
            Traveller profile
          </h1>
          <p className="mt-1.5 text-sm text-[#4A5550] sm:text-base">
            Share who you are and the journeys you’ve made.
          </p>
        </header>
        {error && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
          >
            <span>{error}</span>
            <button
              onClick={loadProfile}
              className="font-semibold text-[#14362B] underline transition-colors hover:text-[#F26744]"
            >
              Retry
            </button>
          </div>
        )}
        {success && (
          <p
            role="status"
            className="mb-5 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm text-[#14362B]"
          >
            Profile updated successfully.
          </p>
        )}

        <section className="overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm">
          {profile?.coverImage ? (
            <img src={profile.coverImage} alt="Profile cover" className="h-28 w-full object-cover sm:h-40" />
          ) : (
            <div
              className="h-28 bg-gradient-to-r from-[#E1EFE6] via-[#EFECE2] to-[#FDECE8]/80 sm:h-40"
              aria-hidden="true"
            />
          )}
          <div className="grid grid-cols-1 gap-6 p-5 sm:p-8 lg:grid-cols-[minmax(220px,0.72fr)_minmax(0,1.65fr)]">
            <div className="-mt-14 sm:-mt-20">
              {profile?.profileImage ? (
                <img
                  src={profile.profileImage}
                  alt={`${profile?.fullName || 'Your'} profile photo`}
                  className="h-24 w-24 rounded-full bg-white object-cover shadow-sm ring-4 ring-[#FAF8F3] sm:h-32 sm:w-32"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#E1EFE6] font-heading text-3xl font-semibold text-[#14362B] shadow-sm ring-4 ring-[#FAF8F3] sm:h-32 sm:w-32">
                  {profile?.fullName?.slice(0, 1) || 'T'}
                </div>
              )}
              <p className="mt-4 inline-flex rounded-full bg-[#E1EFE6] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-widest text-[#14362B]">
                Your traveller card
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <h2 className="break-words font-heading text-2xl font-semibold text-[#14362B]">
                  {profile?.fullName}
                </h2>
                <VerifiedBadges
                  user={{
                    isIdentityVerified,
                    isVerifiedTourGuide: Boolean(
                      profile?.isVerifiedTourGuide ?? authUser?.isVerifiedTourGuide,
                    ),
                  }}
                  compact
                />
              </div>
              {profile?.username && <p className="mt-0.5 text-sm text-[#4A5550]">@{profile.username}</p>}
              {(profile?.city || profile?.state) && (
                <p className="mt-2 text-sm text-[#4A5550]">
                  {[profile.city, profile.state, 'Nigeria'].filter(Boolean).join(', ')}
                </p>
              )}
              {profile?.bio && (
                <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[#14362B]">
                  {profile.bio}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                {[
                  ['websiteUrl', 'Website'],
                  ['instagramUrl', 'Instagram'],
                  ['tiktokUrl', 'TikTok'],
                  ['youtubeUrl', 'YouTube'],
                ]
                  .filter(([key]) => profile?.[key])
                  .map(([key, label]) => (
                    <a
                      key={key}
                      href={profile[key]}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                    >
                      {label}
                    </a>
                  ))}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setConnectionsModal({ open: true, type: 'followers' })}
                  className="flex min-w-[5.5rem] flex-col items-center rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] px-4 py-2.5 text-center transition-colors hover:border-[#14362B]"
                >
                  <span className="font-heading text-base font-semibold text-[#14362B]">
                    {countsLoading ? '…' : followersCount}
                  </span>
                  <span className="text-xs font-medium text-[#4A5550]">Followers</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConnectionsModal({ open: true, type: 'following' })}
                  className="flex min-w-[5.5rem] flex-col items-center rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] px-4 py-2.5 text-center transition-colors hover:border-[#14362B]"
                >
                  <span className="font-heading text-base font-semibold text-[#14362B]">
                    {countsLoading ? '…' : followingCount}
                  </span>
                  <span className="text-xs font-medium text-[#4A5550]">Following</span>
                </button>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <Button
                  onClick={() => {
                    setError(null)
                    setIsEditing(true)
                  }}
                  className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Edit Profile
                </Button>
                {profile?.id && (
                  <ShareButton
                    url={`/share/users/${encodeURIComponent(profile.id)}`}
                    title={`${profile.fullName || 'My profile'}${profile.username ? ` (@${profile.username})` : ''} on Tafera`}
                    text={profile.bio || `Check out ${profile.fullName || 'my'} travel stories on Tafera.`}
                    size="md"
                    ariaLabel="Share your profile link"
                  />
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={toggleTheme}
                  aria-pressed={isDark}
                  aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  {isDark ? 'Light mode' : 'Dark mode'}
                </Button>
              </div>
            </div>

            {isEditing && (
              <form
                onSubmit={handleSave}
                className="grid grid-cols-1 gap-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-5 sm:grid-cols-2"
              >
                <label className="text-sm font-medium text-[#14362B] sm:col-span-2">
                  Profile photo
                  <div className="mt-1.5 flex items-center gap-3">
                    {avatarPreview && (
                      <img
                        src={avatarPreview}
                        alt="Selected profile photo preview"
                        className="h-12 w-12 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                      />
                    )}
                    <input
                      className={`${inputClass} mt-0 file:mr-3 file:rounded-full file:border file:border-[#E8E4DA] file:bg-[#FAF8F3] file:px-3.5 file:py-1 file:text-xs file:font-semibold file:text-[#14362B] hover:file:bg-[#E1EFE6]`}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleAvatar}
                      disabled={saving}
                      aria-label="Upload profile photo"
                    />
                  </div>
                  <span className="mt-1 block text-xs text-[#4A5550]">
                    JPEG, PNG or WebP · up to 5 MB
                  </span>
                </label>
                <label className="text-sm font-medium text-[#14362B]">
                  Full name
                  <input
                    className={inputClass}
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    required
                    maxLength="100"
                    aria-invalid={Boolean(fieldErrors.fullName)}
                  />
                </label>
                <label className="text-sm font-medium text-[#14362B]">
                  Username
                  <input
                    className={inputClass}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="e.g. ada_travels"
                    maxLength="30"
                    aria-describedby="username-help"
                    aria-invalid={Boolean(fieldErrors.username)}
                  />
                  <span id="username-help" className="mt-1 block text-xs text-[#4A5550]">
                    3–30 letters, numbers or underscores.
                  </span>
                </label>
                {fieldErrors.username && (
                  <p className="text-xs font-medium text-[#B83B1D] sm:col-span-2">
                    {fieldErrors.username}
                  </p>
                )}
                <label className="text-sm font-medium text-[#14362B] sm:col-span-2">
                  Bio
                  <textarea
                    className={inputClass}
                    value={form.bio}
                    onChange={(e) => setForm({ ...form, bio: e.target.value })}
                    rows="3"
                    maxLength="500"
                    placeholder="A little about your travels…"
                  />
                </label>
                <label className="text-sm font-medium text-[#14362B]">
                  Nigerian state / territory
                  <select
                    className={inputClass}
                    value={form.state}
                    onChange={(e) => {
                      const nextState = e.target.value
                      setError(null)
                      setFieldErrors((prev) => ({ ...prev, state: undefined, city: undefined }))
                      setForm((current) => ({
                        ...current,
                        state: nextState,
                        city: resolveCityOnStateChange(current.state, nextState, current.city),
                      }))
                    }}
                  >
                    <option value="" className="bg-white text-[#14362B]">
                      Select a state or territory
                    </option>
                    {form.state && !normalizeStateName(form.state) && (
                      <option value={form.state} className="bg-white text-[#B83B1D]">
                        {form.state} (legacy — select a valid Nigerian state)
                      </option>
                    )}
                    {NIGERIAN_STATES.map((state) => (
                      <option key={state} value={state} className="bg-white text-[#14362B]">
                        {state}
                      </option>
                    ))}
                  </select>
                  {form.state && !normalizeStateName(form.state) && (
                    <span className="mt-1 block text-xs text-[#B83B1D]">
                      Please select a valid Nigerian state from the list.
                    </span>
                  )}
                </label>
                <div>
                  <label htmlFor="profile-state-capital" className="block text-sm font-medium text-[#14362B]">
                    State capital
                  </label>
                  <input
                    id="profile-state-capital"
                    type="text"
                    readOnly
                    value={getCapitalForState(form.state) || ''}
                    placeholder="Select a state first"
                    className={readOnlyCapitalClass}
                  />
                  <p className="mt-1 text-xs text-[#4A5550]">
                    Automatically matched to the selected state
                  </p>
                </div>
                <label className="text-sm font-medium text-[#14362B] sm:col-span-2">
                  City
                  <input
                    className={inputClass}
                    value={form.city}
                    onChange={(e) => {
                      setError(null)
                      setFieldErrors((prev) => ({ ...prev, city: undefined }))
                      setForm({ ...form, city: e.target.value })
                    }}
                    maxLength="100"
                    placeholder="Lagos"
                  />
                </label>
                {[
                  ['websiteUrl', 'Personal website'],
                  ['instagramUrl', 'Instagram URL'],
                  ['tiktokUrl', 'TikTok URL'],
                  ['youtubeUrl', 'YouTube URL'],
                ].map(([field, label]) => (
                  <label key={field} className="text-sm font-medium text-[#14362B]">
                    {label}
                    <input
                      className={inputClass}
                      type="url"
                      value={form[field]}
                      onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                      placeholder="https://…"
                    />
                  </label>
                ))}
                {Object.entries(fieldErrors)
                  .filter(([field]) => field !== 'username')
                  .map(([field, message]) => (
                    <p key={field} className="text-xs font-medium text-[#B83B1D] sm:col-span-2">
                      {message}
                    </p>
                  ))}
                <div className="flex flex-wrap gap-2.5 pt-2 sm:col-span-2">
                  <Button
                    type="submit"
                    disabled={saving}
                    className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                  >
                    {saving ? 'Saving…' : 'Save profile'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                    onClick={() => {
                      setIsEditing(false)
                      setAvatarFile(null)
                      setFieldErrors({})
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </div>
        </section>

        {!isIdentityVerified && (
          <div
            data-testid="profile-verification-banner"
            className={`mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-4 ${verificationBannerCopy.tone}`}
          >
            <p className="text-sm font-medium">{verificationBannerCopy.text}</p>
            <Link
              to="/settings#verification"
              className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#F26744] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]"
            >
              {verificationBannerCopy.cta}
            </Link>
          </div>
        )}

        {profile?.id && (
          <>
            <ProfileWishlistSection />
            <ProfileActivitySections
              userId={profile.id}
              isOwnProfile
              profileName={profile.fullName || 'Your'}
            />
            <FollowConnectionsModal
              isOpen={connectionsModal.open}
              type={connectionsModal.type}
              userId={profile.id}
              profileName={profile.fullName || 'Your profile'}
              canUnfollow
              onClose={() => setConnectionsModal((current) => ({ ...current, open: false }))}
              onTypeChange={(nextType) => setConnectionsModal({ open: true, type: nextType })}
              onFollowingChanged={(delta) =>
                setFollowingCount((count) => Math.max(0, count + delta))
              }
            />
          </>
        )}
        <div className="mt-8">
          <Link
            to="/"
            className="text-sm font-medium text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
          >
            Back to home
          </Link>
        </div>
      </div>
    </main>
  )
}
