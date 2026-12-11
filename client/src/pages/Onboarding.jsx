import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import OnlineIndicator from '../components/common/OnlineIndicator'
import { useAuth } from '../contexts/AuthContext'
import {
  NIGERIAN_STATES,
  getCapitalForState,
  getStateCapitalMismatch,
  normalizeStateName,
  resolveCityOnStateChange,
} from '../constants/nigeriaStates'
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
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'
const readOnlyCapitalClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#4A5550] cursor-not-allowed focus:outline-none'

export default function Onboarding() {
  const { user, completeOnboarding, updateUser } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const safeRedirect = getSafeRedirectPath(searchParams.get('redirect'))
  const destination = safeRedirect || '/feed'

  const [step, setStep] = useState(1)
  const [bio, setBio] = useState(user?.bio || '')
  const [city, setCity] = useState(user?.city || '')
  const [stateName, setStateName] = useState(
    normalizeStateName(user?.state) || user?.state || '',
  )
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
    if (stateName.trim()) {
      const canonicalState = normalizeStateName(stateName)
      if (!canonicalState) {
        setError('Select a valid Nigerian state or Federal Capital Territory.')
        return
      }
      if (city.trim()) {
        const mismatch = getStateCapitalMismatch(canonicalState, city)
        if (mismatch) {
          setError(mismatch.message)
          return
        }
      }
      patch.state = canonicalState
    }
    if (city.trim()) patch.city = city.trim()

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
    <main className="min-h-screen bg-[#FAF8F3] py-8 sm:py-12">
      <div className="app-container max-w-2xl">
        <div className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-9">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span
                data-testid="onboarding-step-label"
                className="inline-flex rounded-full bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold text-[#14362B]"
              >
                Step {step} of 2
              </span>
              <div className="flex items-center gap-2" aria-hidden="true">
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                    step > 1
                      ? 'bg-[#E1EFE6] text-[#14362B]'
                      : 'bg-[#14362B] text-white'
                  }`}
                >
                  {step > 1 ? (
                    <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                      <path
                        fillRule="evenodd"
                        d="M16.704 5.29a1 1 0 010 1.415l-7.25 7.25a1 1 0 01-1.414 0l-3.25-3.25a1 1 0 011.414-1.414L8.75 11.836l6.543-6.545a1 1 0 011.411 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                  ) : (
                    '1'
                  )}
                </span>
                <span
                  className={`h-1 w-7 rounded-full transition-colors ${
                    step >= 2 ? 'bg-[#14362B]' : 'bg-[#E8E4DA]'
                  }`}
                />
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                    step === 2
                      ? 'bg-[#14362B] text-white'
                      : 'border border-[#E8E4DA] bg-[#FAF8F3] text-[#4A5550]'
                  }`}
                >
                  2
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={finishing || savingStep1}
              onClick={handleCompleteAndExit}
              className="text-xs font-semibold text-[#4A5550] transition-colors hover:text-[#14362B] disabled:opacity-50"
            >
              Skip for now
            </button>
          </div>

          {error && (
            <div
              role="alert"
              className="mt-5 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
            >
              {error}
            </div>
          )}

          {step === 1 ? (
            <section aria-label="Set up your profile" className="mt-6">
              <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
                Welcome to Tafera, {user?.fullName?.split(/\s+/)[0] || 'traveller'}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#4A5550]">
                Add a few optional details so other travellers and verified guides can recognize you.
              </p>

              <form onSubmit={handleSaveStep1} className="mt-6 space-y-5">
                <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-4">
                  {avatarPreview ? (
                    <img
                      src={avatarPreview}
                      alt="Profile photo preview"
                      className="h-16 w-16 rounded-full object-cover ring-4 ring-[#FAF8F3]"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex h-16 w-16 items-center justify-center rounded-full bg-[#E1EFE6] font-heading text-xl font-semibold text-[#14362B] ring-4 ring-[#FAF8F3]"
                    >
                      {user?.fullName?.slice(0, 1).toUpperCase() || 'T'}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor="onboarding-avatar"
                      className="mb-1.5 block text-xs font-semibold text-[#14362B]"
                    >
                      Profile photo <span className="font-normal text-[#4A5550]">(optional)</span>
                    </label>
                    <input
                      id="onboarding-avatar"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={savingStep1 || finishing}
                      onChange={handleAvatarChange}
                      className="block w-full text-xs text-[#4A5550] file:mr-3 file:rounded-full file:border file:border-[#E8E4DA] file:bg-white file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-[#14362B] hover:file:bg-[#E1EFE6]"
                    />
                    <span className="mt-1.5 block text-[11px] text-[#4A5550]">
                      JPEG, PNG, or WebP · up to 5 MB
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="onboarding-bio"
                    className="mb-1.5 block text-sm font-medium text-[#14362B]"
                  >
                    Short bio <span className="font-normal text-[#4A5550]">(optional)</span>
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
                      htmlFor="onboarding-state"
                      className="mb-1.5 block text-sm font-medium text-[#14362B]"
                    >
                      State / territory <span className="font-normal text-[#4A5550]">(optional)</span>
                    </label>
                    <select
                      id="onboarding-state"
                      value={stateName}
                      onChange={(e) => {
                        const nextState = e.target.value
                        setError(null)
                        setStateName(nextState)
                        setCity((prevCity) =>
                          resolveCityOnStateChange(stateName, nextState, prevCity),
                        )
                      }}
                      className={inputClass}
                    >
                      <option value="" className="bg-white text-[#14362B]">
                        Select a state or territory
                      </option>
                      {stateName && !normalizeStateName(stateName) && (
                        <option value={stateName} className="bg-white text-[#B83B1D]">
                          {stateName} (legacy — select a valid Nigerian state)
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
                    <label
                      htmlFor="onboarding-capital"
                      className="mb-1.5 block text-sm font-medium text-[#14362B]"
                    >
                      State capital
                    </label>
                    <input
                      id="onboarding-capital"
                      type="text"
                      readOnly
                      value={getCapitalForState(stateName) || ''}
                      placeholder="Select a state first"
                      className={readOnlyCapitalClass}
                    />
                    <p className="mt-1 text-xs text-[#4A5550]">
                      Automatically matched to the selected state
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="onboarding-city"
                      className="mb-1.5 block text-sm font-medium text-[#14362B]"
                    >
                      City <span className="font-normal text-[#4A5550]">(optional)</span>
                    </label>
                    <input
                      id="onboarding-city"
                      type="text"
                      maxLength={100}
                      value={city}
                      onChange={(e) => {
                        setError(null)
                        setCity(e.target.value)
                      }}
                      placeholder="e.g., Lagos, Abuja, Calabar"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E4DA] pt-5">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingStep1 || finishing}
                    onClick={() => {
                      setError(null)
                      setStep(2)
                    }}
                    className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  >
                    Skip
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={savingStep1 || finishing}
                    className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                  >
                    {savingStep1 ? 'Saving...' : 'Continue'}
                  </Button>
                </div>
              </form>
            </section>
          ) : (
            <section aria-label="Follow travellers and verified guides" className="mt-6">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
                    Follow travellers &amp; verified guides
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#4A5550]">
                    Follow a few people to fill your feed with real stories and trusted local tips.
                  </p>
                </div>
                <span
                  data-testid="onboarding-following-count"
                  className="rounded-full bg-[#E1EFE6] px-3 py-1 text-xs font-semibold text-[#14362B]"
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
                      className="h-16 animate-pulse rounded-2xl border border-[#E8E4DA] bg-[#ECE7DC]"
                    />
                  ))}
                </div>
              ) : suggestions.length === 0 ? (
                <p className="mt-5 rounded-2xl border border-dashed border-[#E8E4DA] bg-[#FAF8F3] p-5 text-sm text-[#4A5550]">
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
                        className="flex items-start justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-4"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="relative inline-flex shrink-0">
                            {person.profileImage ? (
                              <img
                                src={person.profileImage}
                                alt=""
                                className="h-10 w-10 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E1EFE6] font-heading text-sm font-semibold text-[#14362B] ring-1 ring-[#E8E4DA]"
                              >
                                {person.fullName?.slice(0, 1).toUpperCase() || '?'}
                              </span>
                            )}
                            <OnlineIndicator isOnline={Boolean(person.isOnline)} />
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-[#14362B]">
                                {person.fullName}
                              </span>
                              <VerifiedBadges user={person} compact />
                            </div>
                            {locationText && (
                              <p className="text-xs text-[#4A5550]">{locationText}</p>
                            )}
                            {person.bio && (
                              <p className="mt-0.5 line-clamp-2 text-xs text-[#4A5550]">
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
                          className={`shrink-0 rounded-full ${
                            isFollowing
                              ? 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                              : 'bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]'
                          }`}
                        >
                          {isFollowing ? 'Following' : 'Follow'}
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E4DA] pt-5">
                <Button
                  type="button"
                  variant="outline"
                  disabled={finishing}
                  onClick={() => setStep(1)}
                  className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Back
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  disabled={finishing}
                  onClick={handleCompleteAndExit}
                  className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                >
                  {finishing ? 'Finishing...' : 'Finish & explore feed'}
                </Button>
              </div>
            </section>
          )}
        </div>
      </div>
    </main>
  )
}
