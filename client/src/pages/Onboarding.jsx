import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import OnlineIndicator from '../components/common/OnlineIndicator'
import { useAuth } from '../contexts/AuthContext'
import { NIGERIAN_STATES } from '../constants/nigeriaStates'
import {
  fetchOnboardingSuggestions,
  updateProfile,
  uploadProfileImage,
} from '../services/profile'
import { followUser, unfollowUser } from '../services/users'
import { getErrorMessage } from '../services/errors'
import { getSafeRedirectPath } from '../utils/safeRedirect'

const MAX_AVATAR_BYTES = 5 * 1024 * 1024
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const inputClass =
  'w-full rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-2 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary'

export default function Onboarding() {
  const { user, completeOnboarding, updateUser } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const safeRedirect = getSafeRedirectPath(searchParams.get('redirect'))
  const destination = safeRedirect || '/feed'

  const [step, setStep] = useState(1)
  const [bio, setBio] = useState(user?.bio || '')
  const [city, setCity] = useState(user?.city || '')
  const [stateName, setStateName] = useState(user?.state || '')
  const [avatarFile, setAvatarFile] = useState(null)
  const [avatarPreview, setAvatarPreview] = useState(user?.profileImage || '')
  const [savingStep1, setSavingStep1] = useState(false)
  const [finishing, setFinishing] = useState(false)
  const [error, setError] = useState(null)

  const [suggestions, setSuggestions] = useState([])
  const [suggestionsLoading, setSuggestionsLoading] = useState(false)
  const [followedIds, setFollowedIds] = useState({})
  const [followBusyIds, setFollowBusyIds] = useState({})
  const previewUrlRef = useRef(null)

  useEffect(() => {
    return () => {
      if (previewUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
        URL.revokeObjectURL(previewUrlRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (step !== 2 || user?.onboardingCompleted === true) return undefined
    let active = true
    setSuggestionsLoading(true)
    fetchOnboardingSuggestions(10)
      .then((list) => {
        if (active) setSuggestions(Array.isArray(list) ? list : [])
      })
      .catch(() => {
        // Non-fatal: users can still finish onboarding cleanly even if suggestions fail.
      })
      .finally(() => {
        if (active) setSuggestionsLoading(false)
      })
    return () => {
      active = false
    }
  }, [step, user?.onboardingCompleted])

  if (user?.onboardingCompleted === true) {
    return <Navigate to={destination} replace />
  }

  const followedCount = Object.values(followedIds).filter(Boolean).length

  const handleAvatarChange = (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) {
      setError('Profile photo must be a JPEG, PNG, or WebP image.')
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError('Profile photo must be 5 MB or smaller.')
      return
    }
    setError(null)
    setAvatarFile(file)
    if (previewUrlRef.current && typeof URL?.revokeObjectURL === 'function') {
      URL.revokeObjectURL(previewUrlRef.current)
    }
    if (typeof URL?.createObjectURL === 'function') {
      const nextUrl = URL.createObjectURL(file)
      previewUrlRef.current = nextUrl
      setAvatarPreview(nextUrl)
    }
  }

  const handleSaveStep1 = async (event) => {
    event.preventDefault()
    if (savingStep1 || finishing) return

    const patch = {}
    if (bio.trim()) patch.bio = bio.trim()
    if (city.trim()) patch.city = city.trim()
    if (stateName.trim()) patch.state = stateName.trim()

    if (!avatarFile && Object.keys(patch).length === 0) {
      setStep(2)
      return
    }

    setSavingStep1(true)
    setError(null)
    try {
      let latestUser = null
      if (avatarFile) {
        latestUser = await uploadProfileImage(avatarFile)
        setAvatarFile(null)
      }
      if (Object.keys(patch).length > 0) {
        latestUser = await updateProfile(patch)
      }
      if (latestUser && typeof updateUser === 'function') {
        updateUser(latestUser)
      }
      setStep(2)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSavingStep1(false)
    }
  }

  const handleToggleFollow = async (targetUserId) => {
    if (!targetUserId || followBusyIds[targetUserId]) return
    const wasFollowing = Boolean(followedIds[targetUserId])
    setFollowBusyIds((prev) => ({ ...prev, [targetUserId]: true }))
    setFollowedIds((prev) => ({ ...prev, [targetUserId]: !wasFollowing }))
    setError(null)
    try {
      if (wasFollowing) {
        await unfollowUser(targetUserId)
      } else {
        await followUser(targetUserId)
      }
    } catch (err) {
      setFollowedIds((prev) => ({ ...prev, [targetUserId]: wasFollowing }))
      setError(getErrorMessage(err))
    } finally {
      setFollowBusyIds((prev) => ({ ...prev, [targetUserId]: false }))
    }
  }

  const handleCompleteAndExit = async () => {
    if (finishing) return
    setFinishing(true)
    setError(null)
    try {
      await completeOnboarding()
      navigate(destination, { replace: true })
    } catch (err) {
      setError(getErrorMessage(err))
      setFinishing(false)
    }
  }

  return (
    <main className="app-container max-w-2xl py-8 sm:py-12">
      <div className="rounded-2xl border border-tafera-border bg-tafera-surface p-6 shadow-soft sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span
              data-testid="onboarding-step-label"
              className="inline-flex rounded-full bg-tafera-primary/10 px-3 py-1 text-xs font-semibold text-tafera-primary"
            >
              Step {step} of 2
            </span>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span
                className={`h-1.5 w-8 rounded-full transition-colors ${
                  step >= 1 ? 'bg-tafera-primary' : 'bg-tafera-border'
                }`}
              />
              <span
                className={`h-1.5 w-8 rounded-full transition-colors ${
                  step >= 2 ? 'bg-tafera-primary' : 'bg-tafera-border'
                }`}
              />
            </div>
          </div>

          <button
            type="button"
            disabled={finishing || savingStep1}
            onClick={handleCompleteAndExit}
            className="text-xs font-semibold text-tafera-text-muted transition-colors hover:text-tafera-primary disabled:opacity-50"
          >
            Skip for now
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-tafera-text"
          >
            {error}
          </div>
        )}

        {step === 1 ? (
          <section aria-label="Set up your profile" className="mt-6">
            <h1 className="font-heading text-2xl font-bold text-tafera-text">
              Welcome to Tafera, {user?.fullName?.split(/\s+/)[0] || 'traveller'}
            </h1>
            <p className="mt-1.5 text-sm text-tafera-text-muted">
              Add a few optional details so other travellers and verified guides can recognize you.
            </p>

            <form onSubmit={handleSaveStep1} className="mt-6 space-y-5">
              <div className="flex flex-wrap items-center gap-4">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="Profile photo preview"
                    className="h-16 w-16 rounded-full border border-tafera-border object-cover"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-16 w-16 items-center justify-center rounded-full border border-tafera-border bg-tafera-card text-xl font-bold text-tafera-primary"
                  >
                    {user?.fullName?.slice(0, 1).toUpperCase() || 'T'}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="onboarding-avatar"
                    className="mb-1 block text-xs font-semibold text-tafera-text"
                  >
                    Profile photo <span className="font-normal text-tafera-text-muted">(optional)</span>
                  </label>
                  <input
                    id="onboarding-avatar"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={savingStep1 || finishing}
                    onChange={handleAvatarChange}
                    className="block w-full text-xs text-tafera-text-muted file:mr-3 file:rounded-md file:border file:border-tafera-border file:bg-tafera-card file:px-3 py-1 file:text-xs file:font-semibold file:text-tafera-text"
                  />
                  <span className="mt-1 block text-[11px] text-tafera-text-muted">
                    JPEG, PNG, or WebP · up to 5 MB
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="onboarding-bio"
                  className="mb-1 block text-sm font-medium text-tafera-text"
                >
                  Short bio <span className="font-normal text-tafera-text-muted">(optional)</span>
                </label>
                <textarea
                  id="onboarding-bio"
                  rows={3}
                  maxLength={500}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell fellow travellers what places or experiences you love..."
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="onboarding-city"
                    className="mb-1 block text-sm font-medium text-tafera-text"
                  >
                    City <span className="font-normal text-tafera-text-muted">(optional)</span>
                  </label>
                  <input
                    id="onboarding-city"
                    type="text"
                    maxLength={100}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Lagos, Abuja, Calabar"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label
                    htmlFor="onboarding-state"
                    className="mb-1 block text-sm font-medium text-tafera-text"
                  >
                    State / territory <span className="font-normal text-tafera-text-muted">(optional)</span>
                  </label>
                  <select
                    id="onboarding-state"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    className={inputClass}
                  >
                    <option value="" className="bg-tafera-card text-tafera-text">
                      Select a state or territory
                    </option>
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st} className="bg-tafera-card text-tafera-text">
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-tafera-border pt-4">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={savingStep1 || finishing}
                  onClick={() => {
                    setError(null)
                    setStep(2)
                  }}
                >
                  Skip
                </Button>
                <Button type="submit" variant="primary" disabled={savingStep1 || finishing}>
                  {savingStep1 ? 'Saving...' : 'Continue'}
                </Button>
              </div>
            </form>
          </section>
        ) : (
          <section aria-label="Follow travellers and verified guides" className="mt-6">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h1 className="font-heading text-2xl font-bold text-tafera-text">
                  Follow travellers &amp; verified guides
                </h1>
                <p className="mt-1 text-sm text-tafera-text-muted">
                  Follow a few people to fill your feed with real stories and trusted local tips.
                </p>
              </div>
              <span
                data-testid="onboarding-following-count"
                className="text-xs font-semibold text-tafera-primary"
              >
                {followedCount > 0
                  ? `Following ${followedCount} ${followedCount === 1 ? 'traveller' : 'travellers'}`
                  : 'Optional'}
              </span>
            </div>

            {suggestionsLoading ? (
              <div className="mt-5 space-y-3" aria-label="Loading suggested travellers">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-16 animate-pulse rounded-xl border border-tafera-border bg-tafera-card"
                  />
                ))}
              </div>
            ) : suggestions.length === 0 ? (
              <p className="mt-5 rounded-xl border border-dashed border-tafera-border bg-tafera-card p-4 text-sm text-tafera-text-muted">
                You&apos;re all set — explore the Discover tab anytime to meet new travellers and guides.
              </p>
            ) : (
              <ul className="mt-5 space-y-3">
                {suggestions.map((person) => {
                  const isFollowing = Boolean(followedIds[person.id])
                  const busy = Boolean(followBusyIds[person.id])
                  const locationText = [person.city, person.state].filter(Boolean).join(', ')
                  return (
                    <li
                      key={person.id}
                      className="flex items-start justify-between gap-3 rounded-xl border border-tafera-border bg-tafera-card p-3.5"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="relative inline-flex shrink-0">
                          {person.profileImage ? (
                            <img
                              src={person.profileImage}
                              alt=""
                              className="h-10 w-10 rounded-full object-cover"
                            />
                          ) : (
                            <span
                              aria-hidden="true"
                              className="flex h-10 w-10 items-center justify-center rounded-full bg-tafera-primary/15 text-sm font-bold text-tafera-primary"
                            >
                              {person.fullName?.slice(0, 1).toUpperCase() || '?'}
                            </span>
                          )}
                          <OnlineIndicator isOnline={Boolean(person.isOnline)} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-tafera-text">
                              {person.fullName}
                            </span>
                            <VerifiedBadges user={person} compact />
                          </div>
                          {locationText && (
                            <p className="text-xs text-tafera-text-muted">{locationText}</p>
                          )}
                          {person.bio && (
                            <p className="mt-0.5 line-clamp-2 text-xs text-tafera-text-muted">
                              {person.bio}
                            </p>
                          )}
                        </div>
                      </div>

                      <Button
                        type="button"
                        size="sm"
                        variant={isFollowing ? 'outline' : 'primary'}
                        disabled={busy || finishing}
                        aria-pressed={isFollowing}
                        aria-label={`${isFollowing ? 'Unfollow' : 'Follow'} ${person.fullName}`}
                        onClick={() => handleToggleFollow(person.id)}
                        className="shrink-0"
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </Button>
                    </li>
                  )
                })}
              </ul>
            )}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-tafera-border pt-4">
              <Button
                type="button"
                variant="ghost"
                disabled={finishing}
                onClick={() => setStep(1)}
              >
                Back
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={finishing}
                onClick={handleCompleteAndExit}
              >
                {finishing ? 'Finishing...' : 'Finish & explore feed'}
              </Button>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
