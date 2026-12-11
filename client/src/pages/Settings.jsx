import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../components/common/Button'
import FeedbackModal from '../components/common/FeedbackModal'
import { VerifiedGuideBadge } from '../components/common/VerifiedBadge'
import IdentityVerificationSection from '../components/profile/IdentityVerificationSection'
import {
  NIGERIAN_STATES,
  getCapitalForState,
  getStateCapitalMismatch,
  normalizeStateName,
  resolveCityOnStateChange,
} from '../constants/nigeriaStates'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { getErrorMessage } from '../services/errors'
import {
  changePassword,
  deleteAccount,
  exportUserData,
  fetchSettings,
  updateSettings,
} from '../services/settings'
import { fetchBlockedUsers, unblockUser } from '../services/safety'

const SECTIONS = [
  { id: 'account', label: 'Account & Security' },
  { id: 'verification', label: 'Verification & Credentials' },
  { id: 'privacy', label: 'Privacy & Safety' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'travel', label: 'Travel & App Preferences' },
  { id: 'danger', label: 'Data & Account Deletion' },
]

const NOTIFICATION_ITEMS = [
  {
    key: 'groupTrips',
    label: 'Group Trips',
    description: 'Join request approvals, itinerary updates, and group trip announcements.',
  },
  {
    key: 'tourGuides',
    label: 'Tour Guides',
    description: 'Booking requests, guide responses, and verification updates.',
  },
  {
    key: 'social',
    label: 'Social Feed',
    description: 'Comments, likes, and new followers on your travel posts.',
  },
  {
    key: 'safetyAlerts',
    label: 'Local City Safety Alerts',
    description: 'High-priority travel corridor advisories and alerts in your home state.',
  },
  {
    key: 'emailDigest',
    label: 'Weekly Email Digest',
    description: 'Occasional highlights of Nigerian destinations and open group trips.',
  },
]

const inputClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

const SECTION_IDS = new Set(SECTIONS.map((s) => s.id))

const resolveSectionFromLocation = (location) => {
  const params = new URLSearchParams(location?.search || '')
  const tabParam = (params.get('tab') || '').trim().toLowerCase()
  if (SECTION_IDS.has(tabParam)) return tabParam
  const hashId = (location?.hash || '').replace(/^#/, '').trim().toLowerCase()
  if (hashId === 'identity-verification') return 'verification'
  if (SECTION_IDS.has(hashId)) return hashId
  return null
}

export default function Settings() {
  const { logout } = useAuth()
  const { themeMode, setTheme } = useTheme()
  const navigate = useNavigate()
  const location = useLocation()
  const verificationSectionRef = useRef(null)

  const [activeTab, setActiveTab] = useState(
    () => resolveSectionFromLocation(location) || 'account',
  )
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [blockedUsers, setBlockedUsers] = useState([])
  const [blockedLoading, setBlockedLoading] = useState(true)
  const [unblockingId, setUnblockingId] = useState(null)

  // Preferences form state
  const [privacyForm, setPrivacyForm] = useState({
    profileVisibility: 'public',
    defaultAnonymousSafetyAlerts: false,
    allowPrivateMessages: true,
    showOnlineStatus: true,
    allowRequestsFromVerifiedOnly: false,
  })
  const [notificationsForm, setNotificationsForm] = useState({
    groupTrips: true,
    tourGuides: true,
    social: true,
    safetyAlerts: true,
    emailDigest: true,
  })
  const [emailMessageAlerts, setEmailMessageAlerts] = useState(true)
  const [travelForm, setTravelForm] = useState({
    homeState: '',
    homeCity: '',
    currency: 'NGN',
  })

  // Password change state
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  })
  const [savingSection, setSavingSection] = useState(null)

  // Export & Delete modal state
  const [exporting, setExporting] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [deleteError, setDeleteError] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)

  const hydrateForms = (data) => {
    setSettings(data)
    const prefs = data?.preferences || {}
    setPrivacyForm({
      profileVisibility: prefs.profileVisibility || 'public',
      defaultAnonymousSafetyAlerts: Boolean(prefs.defaultAnonymousSafetyAlerts),
      allowPrivateMessages:
        typeof prefs.allowPrivateMessages === 'boolean' ? prefs.allowPrivateMessages : true,
      showOnlineStatus:
        typeof prefs.showOnlineStatus === 'boolean' ? prefs.showOnlineStatus : true,
      allowRequestsFromVerifiedOnly: Boolean(prefs.allowRequestsFromVerifiedOnly),
    })
    setNotificationsForm({
      groupTrips: prefs.notifications?.groupTrips ?? true,
      tourGuides: prefs.notifications?.tourGuides ?? true,
      social: prefs.notifications?.social ?? true,
      safetyAlerts: prefs.notifications?.safetyAlerts ?? true,
      emailDigest: prefs.notifications?.emailDigest ?? true,
    })
    setEmailMessageAlerts(
      typeof prefs.emailMessageAlerts === 'boolean' ? prefs.emailMessageAlerts : true,
    )
    setTravelForm({
      homeState: normalizeStateName(prefs.homeState) || prefs.homeState || '',
      homeCity: prefs.homeCity || '',
      currency: prefs.currency || 'NGN',
    })
  }

  const loadSettings = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchSettings()
      hydrateForms(data)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  const loadBlockedUsers = useCallback(async () => {
    setBlockedLoading(true)
    try {
      const users = await fetchBlockedUsers()
      setBlockedUsers(Array.isArray(users) ? users : [])
    } catch {
      // Non-fatal: keep privacy preferences usable even if blocked list fails to load.
    } finally {
      setBlockedLoading(false)
    }
  }, [])

  useEffect(() => {
    loadSettings()
    loadBlockedUsers()
  }, [loadSettings, loadBlockedUsers])

  const handleUnblockUser = async (target) => {
    if (!target?.id || unblockingId === target.id) return
    setUnblockingId(target.id)
    setError(null)
    setNotice(null)
    try {
      await unblockUser(target.id)
      setBlockedUsers((current) => current.filter((item) => item.id !== target.id))
      setNotice(`Unblocked ${target.fullName || 'user'}.`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setUnblockingId(null)
    }
  }

  useEffect(() => {
    const requestedSection = resolveSectionFromLocation(location)
    if (requestedSection) {
      setActiveTab(requestedSection)
    }
  }, [location])

  useEffect(() => {
    if (loading) return
    const requestedSection = resolveSectionFromLocation(location)
    if (
      requestedSection === 'verification' &&
      verificationSectionRef.current &&
      typeof verificationSectionRef.current.scrollIntoView === 'function'
    ) {
      verificationSectionRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    }
  }, [loading, location])

  const handleIdentityStatusChange = useCallback((updated) => {
    if (!updated) return
    setSettings((current) => {
      if (!current) return current
      return {
        ...current,
        verification: {
          ...(current.verification || {}),
          identityVerificationStatus:
            updated.status || current.verification?.identityVerificationStatus,
          isIdentityVerified: Boolean(updated.isIdentityVerified),
          maskedNin: updated.maskedNin ?? current.verification?.maskedNin ?? null,
          identityRejectionReason:
            updated.rejectionReason ?? current.verification?.identityRejectionReason ?? null,
        },
      }
    })
  }, [])

  const initialIdentityVerification = useMemo(() => {
    const v = settings?.verification
    if (!v) return null
    return {
      status: v.identityVerificationStatus || (v.isIdentityVerified ? 'verified' : 'unverified'),
      isIdentityVerified: Boolean(v.isIdentityVerified),
      maskedNin: v.maskedNin || null,
      rejectionReason: v.identityRejectionReason || null,
    }
  }, [settings?.verification])

  const handleSavePrivacy = async (event) => {
    event.preventDefault()
    setSavingSection('privacy')
    setError(null)
    setNotice(null)
    try {
      const updated = await updateSettings(privacyForm)
      hydrateForms(updated)
      setNotice('Privacy and safety preferences saved.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSavingSection(null)
    }
  }

  const handleSaveNotifications = async (event) => {
    event.preventDefault()
    setSavingSection('notifications')
    setError(null)
    setNotice(null)
    try {
      const updated = await updateSettings({
        notifications: notificationsForm,
        emailMessageAlerts,
      })
      hydrateForms(updated)
      setNotice('Notification preferences saved.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSavingSection(null)
    }
  }

  const handleSaveTravel = async (event) => {
    event.preventDefault()
    setError(null)
    setNotice(null)

    if (travelForm.homeState) {
      const canonicalState = normalizeStateName(travelForm.homeState)
      if (!canonicalState) {
        setError('Select a valid Nigerian state or Federal Capital Territory.')
        return
      }
      if (travelForm.homeCity.trim()) {
        const mismatch = getStateCapitalMismatch(canonicalState, travelForm.homeCity)
        if (mismatch) {
          setError(mismatch.message)
          return
        }
      }
    }

    setSavingSection('travel')
    try {
      const updated = await updateSettings({
        homeState: travelForm.homeState || null,
        homeCity: travelForm.homeCity.trim() || null,
        currency: travelForm.currency,
      })
      hydrateForms(updated)
      setNotice('Travel and app preferences saved.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSavingSection(null)
    }
  }

  const handleChangePassword = async (event) => {
    event.preventDefault()
    setError(null)
    setNotice(null)
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError('New password and confirmation do not match.')
      return
    }
    setSavingSection('password')
    try {
      await changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      })
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setNotice('Your password has been updated. Other older sessions have been invalidated.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSavingSection(null)
    }
  }

  const handleExportData = async () => {
    setExporting(true)
    setError(null)
    setNotice(null)
    try {
      const exported = await exportUserData()
      const json = JSON.stringify(exported, null, 2)
      if (
        typeof Blob !== 'undefined' &&
        typeof URL !== 'undefined' &&
        typeof URL.createObjectURL === 'function'
      ) {
        const blob = new Blob([json], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = 'tafera-data-export.json'
        document.body.appendChild(link)
        link.click()
        link.remove()
        if (typeof URL.revokeObjectURL === 'function') {
          URL.revokeObjectURL(url)
        }
      }
      setNotice('Your NDPA personal data export (JSON) has been downloaded.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await logout()
      navigate('/login')
    } finally {
      setSigningOut(false)
    }
  }

  const handleDeleteAccount = async (event) => {
    event.preventDefault()
    setDeleteError(null)
    if (deleteConfirmText.trim() !== 'DELETE') {
      setDeleteError('Please type DELETE in all caps to confirm account deletion.')
      return
    }
    setDeleting(true)
    try {
      await deleteAccount({
        currentPassword: deletePassword,
        confirmation: 'DELETE',
      })
      setDeleteModalOpen(false)
      try {
        await logout()
      } catch {
        // Session is already destroyed on the server.
      }
      navigate('/')
    } catch (err) {
      setDeleteError(getErrorMessage(err))
    } finally {
      setDeleting(false)
    }
  }

  const sectionVisibilityClass = (id) =>
    activeTab === id ? 'block' : 'block md:hidden'

  if (loading) {
    return (
      <section className="min-h-screen bg-[#FAF8F3] py-8 sm:py-10">
        <div className="app-container">
          <div
            className="h-64 animate-pulse rounded-3xl border border-[#E8E4DA] bg-[#ECE7DC]"
            aria-label="Loading settings"
          />
        </div>
      </section>
    )
  }

  const account = settings?.account
  const verification = settings?.verification

  return (
    <section className="min-h-screen bg-[#FAF8F3] py-8 sm:py-10">
      <div className="app-container">
        <header className="mb-8">
            <p className="inline-flex rounded-full bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#14362B]">
              Account &amp; NDPA Privacy Controls
            </p>
            <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl">
              Settings
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Manage your security, NIN &amp; Selfie credentials, privacy defaults, Nigerian travel
              preferences, and personal data exports.
            </p>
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
              className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={loadSettings}
                className="font-semibold text-[#14362B] underline transition-colors hover:text-[#F26744]"
              >
                Retry
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 md:grid-cols-[240px_minmax(0,1fr)]">
            {/* Desktop vertical tab rail */}
            <nav
              aria-label="Settings sections"
              role="tablist"
              className="hidden md:flex md:flex-col md:gap-1.5"
            >
              {SECTIONS.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === section.id}
                  onClick={() => setActiveTab(section.id)}
                  className={`rounded-full px-4 py-2.5 text-left text-sm transition-colors ${
                    activeTab === section.id
                      ? 'bg-[#14362B] font-semibold text-white shadow-sm'
                      : 'font-medium text-[#4A5550] hover:bg-white hover:text-[#14362B]'
                  }`}
                >
                  {section.label}
                </button>
              ))}
            </nav>

            {/* Stacked on mobile, tabbed on desktop */}
            <div className="space-y-6">
              {/* 1. Account & Security */}
              <section
                aria-label="Account & Security"
                className={`${sectionVisibilityClass('account')} rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8`}
              >
                <h2 className="font-heading text-xl font-semibold text-[#14362B]">
                  Account &amp; Security
                </h2>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5550]">
                      Account Email
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-[#14362B]">
                      {account?.email || 'Unavailable'}
                    </p>
                  </div>
                  {account?.emailVerified ? (
                    <span className="rounded-full bg-[#E1EFE6] px-3 py-1 text-xs font-semibold text-[#14362B]">
                      Email Verified
                    </span>
                  ) : (
                    <Link
                      to="/verify-email"
                      className="text-xs font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                    >
                      Verify email →
                    </Link>
                  )}
                </div>

                <form onSubmit={handleChangePassword} className="mt-6 space-y-4">
                  <h3 className="font-heading text-base font-semibold text-[#14362B]">
                    Change Password
                  </h3>
                  <div>
                    <label htmlFor="set-current-pw" className="mb-1.5 block text-sm font-medium text-[#14362B]">
                      Current password
                    </label>
                    <input
                      id="set-current-pw"
                      type="password"
                      required
                      autoComplete="current-password"
                      value={passwordForm.currentPassword}
                      onChange={(e) =>
                        setPasswordForm((f) => ({ ...f, currentPassword: e.target.value }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="set-new-pw" className="mb-1.5 block text-sm font-medium text-[#14362B]">
                        New password
                      </label>
                      <input
                        id="set-new-pw"
                        type="password"
                        required
                        minLength={12}
                        autoComplete="new-password"
                        value={passwordForm.newPassword}
                        onChange={(e) =>
                          setPasswordForm((f) => ({ ...f, newPassword: e.target.value }))
                        }
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label htmlFor="set-confirm-pw" className="mb-1.5 block text-sm font-medium text-[#14362B]">
                        Confirm new password
                      </label>
                      <input
                        id="set-confirm-pw"
                        type="password"
                        required
                        minLength={12}
                        autoComplete="new-password"
                        value={passwordForm.confirmPassword}
                        onChange={(e) =>
                          setPasswordForm((f) => ({ ...f, confirmPassword: e.target.value }))
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-[#4A5550]">
                    Use at least 12 characters with a mix of letters, numbers, and symbols.
                  </p>
                  <Button
                    type="submit"
                    disabled={savingSection === 'password'}
                    className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                  >
                    {savingSection === 'password' ? 'Updating password...' : 'Update Password'}
                  </Button>
                </form>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E4DA] pt-5">
                  <div>
                    <p className="text-sm font-semibold text-[#14362B]">Active Session</p>
                    <p className="text-xs text-[#4A5550]">
                      Sign out of your current Tafera session on this device.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  >
                    {signingOut ? 'Signing out...' : 'Sign out'}
                  </Button>
                </div>
              </section>

              {/* 2. Verification & Credentials */}
              <section
                id="verification"
                ref={verificationSectionRef}
                aria-label="Verification & Credentials"
                className={`${sectionVisibilityClass('verification')} rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8`}
              >
                <h2 className="font-heading text-xl font-semibold text-[#14362B]">
                  Verification &amp; Credentials
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4A5550]">
                  Email verification signs you in and enables personal trip planning. NIN + Selfie
                  verification unlocks your public badge, Group Trip organizing, and City Safety
                  Alert publishing.
                </p>

                <div className="mt-5 space-y-5">
                  <IdentityVerificationSection
                    embedded
                    initialVerification={initialIdentityVerification}
                    onStatusChange={handleIdentityStatusChange}
                  />

                  <div className="flex flex-col rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-heading text-base font-semibold text-[#14362B]">
                        Tour Guide Credential
                      </h3>
                      {verification?.isVerifiedTourGuide ? (
                        <VerifiedGuideBadge compact />
                      ) : verification?.tourGuideStatus === 'pending' ? (
                        <span className="rounded-full bg-[#FDF3DC] px-3 py-1 text-xs font-semibold text-[#8A5A00]">
                          Pending Review
                        </span>
                      ) : (
                        <span className="rounded-full border border-[#E8E4DA] bg-white px-3 py-1 text-xs font-semibold text-[#4A5550]">
                          Not Enrolled
                        </span>
                      )}
                    </div>
                    <p className="mt-2 text-sm text-[#4A5550]">
                      {verification?.isVerifiedTourGuide
                        ? 'You are listed in the public Tour Guides directory and can manage bookings in My Tour Guide.'
                        : 'Lead verified local experiences across Nigeria by applying as a Tafera Tour Guide.'}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-4 text-xs font-semibold">
                      <Link
                        to="/my-tour-guide"
                        className="text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                      >
                        {verification?.isVerifiedTourGuide
                          ? 'Open My Tour Guide →'
                          : 'Apply / Check Application →'}
                      </Link>
                      <Link
                        to="/tour-guides"
                        className="text-[#4A5550] transition-colors hover:text-[#14362B]"
                      >
                        Browse Guides
                      </Link>
                    </div>
                  </div>
                </div>
              </section>

              {/* 3. Privacy & Safety */}
              <section
                aria-label="Privacy & Safety"
                className={`${sectionVisibilityClass('privacy')} rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8`}
              >
                <h2 className="font-heading text-xl font-semibold text-[#14362B]">
                  Privacy &amp; Safety
                </h2>
                <form onSubmit={handleSavePrivacy} className="mt-5 space-y-4">
                  <div>
                    <label htmlFor="set-visibility" className="mb-1.5 block text-sm font-medium text-[#14362B]">
                      Profile Visibility
                    </label>
                    <select
                      id="set-visibility"
                      value={privacyForm.profileVisibility}
                      onChange={(e) =>
                        setPrivacyForm((f) => ({ ...f, profileVisibility: e.target.value }))
                      }
                      className={inputClass}
                    >
                      <option value="public" className="bg-white text-[#14362B]">
                        Public (anyone can view your public traveller profile)
                      </option>
                      <option value="members_only" className="bg-white text-[#14362B]">
                        Community Members Only (signed-in Tafera travellers)
                      </option>
                    </select>
                  </div>

                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-4 text-sm transition-colors hover:border-[#14362B]/25">
                    <input
                      type="checkbox"
                      checked={privacyForm.defaultAnonymousSafetyAlerts}
                      onChange={(e) =>
                        setPrivacyForm((f) => ({
                          ...f,
                          defaultAnonymousSafetyAlerts: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 accent-[#14362B]"
                    />
                    <span>
                      <span className="font-semibold text-[#14362B]">
                        Default to anonymous posting for City Safety Alerts
                      </span>
                      <span className="mt-0.5 block text-xs text-[#4A5550]">
                        Hide your name and avatar on new safety reports by default while keeping
                        your Verified Member Report badge.
                      </span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-4 text-sm transition-colors hover:border-[#14362B]/25">
                    <input
                      type="checkbox"
                      checked={privacyForm.allowPrivateMessages}
                      onChange={(e) =>
                        setPrivacyForm((f) => ({
                          ...f,
                          allowPrivateMessages: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 accent-[#14362B]"
                    />
                    <span>
                      <span className="font-semibold text-[#14362B]">
                        Allow private messages
                      </span>
                      <span className="mt-0.5 block text-xs text-[#4A5550]">
                        Turn off to pause all incoming private messages and new chat requests.
                        Existing chat history remains readable.
                      </span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-4 text-sm transition-colors hover:border-[#14362B]/25">
                    <input
                      type="checkbox"
                      checked={privacyForm.showOnlineStatus}
                      onChange={(e) =>
                        setPrivacyForm((f) => ({
                          ...f,
                          showOnlineStatus: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 accent-[#14362B]"
                    />
                    <span>
                      <span className="font-semibold text-[#14362B]">
                        Show when I&apos;m online
                      </span>
                      <span className="mt-0.5 block text-xs text-[#4A5550]">
                        Let other travellers see a green dot when you&apos;re active on Tafera.
                        Exact last-seen times are never shared.
                      </span>
                    </span>
                  </label>

                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-4 text-sm transition-colors hover:border-[#14362B]/25">
                    <input
                      type="checkbox"
                      checked={privacyForm.allowRequestsFromVerifiedOnly}
                      onChange={(e) =>
                        setPrivacyForm((f) => ({
                          ...f,
                          allowRequestsFromVerifiedOnly: e.target.checked,
                        }))
                      }
                      className="mt-0.5 h-4 w-4 accent-[#14362B]"
                    />
                    <span>
                      <span className="font-semibold text-[#14362B]">
                        Only allow requests from NIN-verified members
                      </span>
                      <span className="mt-0.5 block text-xs text-[#4A5550]">
                        Prefer incoming group trip and tour guide requests from identity-verified
                        Tafera members.
                      </span>
                    </span>
                  </label>

                  <div className="pt-1">
                    <Button
                      type="submit"
                      disabled={savingSection === 'privacy'}
                      className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                    >
                      {savingSection === 'privacy' ? 'Saving...' : 'Save Privacy Settings'}
                    </Button>
                  </div>
                </form>

                <div className="mt-8 border-t border-[#E8E4DA] pt-6">
                  <h3 className="font-heading text-base font-semibold text-[#14362B]">
                    Blocked accounts
                  </h3>
                  <p className="mt-1 text-xs text-[#4A5550]">
                    Blocked members cannot view your profile, posts, or message you, and their content is hidden from you.
                  </p>
                  {blockedLoading ? (
                    <div className="mt-3 h-14 animate-pulse rounded-2xl bg-[#ECE7DC]" />
                  ) : blockedUsers.length === 0 ? (
                    <p
                      data-testid="blocked-accounts-empty"
                      className="mt-3 rounded-2xl border border-dashed border-[#E8E4DA] bg-[#FAF8F3]/70 px-4 py-4 text-sm text-[#4A5550]"
                    >
                      You haven&apos;t blocked anyone.
                    </p>
                  ) : (
                    <ul
                      data-testid="blocked-accounts-list"
                      className="mt-3 divide-y divide-[#E8E4DA] rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/60"
                    >
                      {blockedUsers.map((person) => (
                        <li
                          key={person.id}
                          className="flex items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            {person.profileImage ? (
                              <img
                                src={person.profileImage}
                                alt=""
                                className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E1EFE6] font-heading text-xs font-semibold text-[#14362B] ring-1 ring-[#E8E4DA]"
                              >
                                {(person.fullName || 'T').slice(0, 1).toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[#14362B]">
                                {person.fullName}
                              </p>
                              {person.username && (
                                <p className="truncate text-xs text-[#4A5550]">
                                  @{person.username}
                                </p>
                              )}
                            </div>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={unblockingId === person.id}
                            onClick={() => handleUnblockUser(person)}
                            className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                          >
                            {unblockingId === person.id ? 'Unblocking...' : 'Unblock'}
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              {/* 4. Notifications */}
              <section
                id="notifications"
                aria-label="Notifications"
                className={`${sectionVisibilityClass('notifications')} rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8`}
              >
                <h2 className="font-heading text-xl font-semibold text-[#14362B]">
                  Notifications
                </h2>
                <form onSubmit={handleSaveNotifications} className="mt-5 space-y-3">
                  <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-4 text-sm transition-colors hover:border-[#14362B]/25">
                    <span>
                      <span className="font-semibold text-[#14362B]">
                        Email alerts for offline messages
                      </span>
                      <span className="mt-0.5 block text-xs text-[#4A5550]">
                        Get an email when someone sends you a message request or reply while
                        you&apos;re away from Tafera.
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      checked={Boolean(emailMessageAlerts)}
                      onChange={(e) => setEmailMessageAlerts(e.target.checked)}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#14362B]"
                    />
                  </label>
                  {NOTIFICATION_ITEMS.map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-4 text-sm transition-colors hover:border-[#14362B]/25"
                    >
                      <span>
                        <span className="font-semibold text-[#14362B]">{item.label}</span>
                        <span className="mt-0.5 block text-xs text-[#4A5550]">
                          {item.description}
                        </span>
                      </span>
                      <input
                        type="checkbox"
                        checked={Boolean(notificationsForm[item.key])}
                        onChange={(e) =>
                          setNotificationsForm((current) => ({
                            ...current,
                            [item.key]: e.target.checked,
                          }))
                        }
                        className="mt-1 h-4 w-4 shrink-0 accent-[#14362B]"
                      />
                    </label>
                  ))}
                  <div className="pt-2">
                    <Button
                      type="submit"
                      disabled={savingSection === 'notifications'}
                      className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                    >
                      {savingSection === 'notifications'
                        ? 'Saving...'
                        : 'Save Notification Preferences'}
                    </Button>
                  </div>
                </form>
              </section>

              {/* 5. Travel & App Preferences */}
              <section
                aria-label="Travel & App Preferences"
                className={`${sectionVisibilityClass('travel')} rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8`}
              >
                <h2 className="font-heading text-xl font-semibold text-[#14362B]">
                  Travel &amp; App Preferences
                </h2>

                <form onSubmit={handleSaveTravel} className="mt-5 space-y-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="set-home-state" className="mb-1.5 block text-sm font-medium text-[#14362B]">
                        Default Nigerian Home State
                      </label>
                      <select
                        id="set-home-state"
                        value={travelForm.homeState}
                        onChange={(e) => {
                          const nextState = e.target.value
                          setError(null)
                          setTravelForm((f) => ({
                            ...f,
                            homeState: nextState,
                            homeCity: resolveCityOnStateChange(f.homeState, nextState, f.homeCity),
                          }))
                        }}
                        className={inputClass}
                      >
                        <option value="" className="bg-white text-[#14362B]">
                          Select a Nigerian state
                        </option>
                        {travelForm.homeState && !normalizeStateName(travelForm.homeState) && (
                          <option value={travelForm.homeState} className="bg-white text-[#B83B1D]">
                            {travelForm.homeState} (legacy — select a valid Nigerian state)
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
                      <label htmlFor="set-home-capital" className="mb-1.5 block text-sm font-medium text-[#14362B]">
                        State capital
                      </label>
                      <input
                        id="set-home-capital"
                        type="text"
                        readOnly
                        value={getCapitalForState(travelForm.homeState) || ''}
                        placeholder="Select a state first"
                        className="w-full rounded-xl border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#4A5550] cursor-not-allowed focus:outline-none"
                      />
                      <p className="mt-1 text-xs text-[#4A5550]">
                        Automatically matched to the selected state
                      </p>
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="set-home-city" className="mb-1.5 block text-sm font-medium text-[#14362B]">
                        Home City
                      </label>
                      <input
                        id="set-home-city"
                        type="text"
                        value={travelForm.homeCity}
                        onChange={(e) => {
                          setError(null)
                          setTravelForm((f) => ({ ...f, homeCity: e.target.value }))
                        }}
                        placeholder="e.g., Lagos, Abuja, Calabar"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="set-currency" className="mb-1.5 block text-sm font-medium text-[#14362B]">
                      Preferred Currency
                    </label>
                    <select
                      id="set-currency"
                      value={travelForm.currency}
                      onChange={(e) =>
                        setTravelForm((f) => ({ ...f, currency: e.target.value }))
                      }
                      className={inputClass}
                    >
                      <option value="NGN" className="bg-white text-[#14362B]">
                        Nigerian Naira (NGN ₦)
                      </option>
                      <option value="USD" className="bg-white text-[#14362B]">
                        US Dollar (USD $)
                      </option>
                    </select>
                  </div>

                  <div>
                    <p className="mb-2 text-sm font-medium text-[#14362B]">Appearance</p>
                    <div className="flex flex-wrap gap-2" role="group" aria-label="Appearance theme">
                      {[
                        { id: 'light', label: 'Light' },
                        { id: 'dark', label: 'Dark' },
                        { id: 'system', label: 'System' },
                      ].map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          aria-pressed={themeMode === mode.id}
                          onClick={() => setTheme(mode.id)}
                          className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                            themeMode === mode.id
                              ? 'bg-[#14362B] text-white shadow-sm'
                              : 'border border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#FAF8F3]'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={savingSection === 'travel'}
                    className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                  >
                    {savingSection === 'travel' ? 'Saving...' : 'Save Travel Preferences'}
                  </Button>
                </form>
              </section>

              {/* 6. Data & Account Deletion (Danger Zone) */}
              <section
                aria-label="Data & Account Deletion"
                className={`${sectionVisibilityClass('danger')} rounded-3xl border border-[#F26744]/30 bg-white p-6 shadow-sm sm:p-8`}
              >
                <h2 className="font-heading text-xl font-semibold text-[#14362B]">
                  Data &amp; Account Deletion
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4A5550]">
                  Under the Nigeria Data Protection Act (NDPA), you can export a machine-readable
                  copy of your personal data or permanently delete your Tafera account.
                </p>

                <div className="mt-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-4">
                    <div>
                      <h3 className="text-sm font-semibold text-[#14362B]">
                        Download My Data (JSON)
                      </h3>
                      <p className="mt-0.5 text-xs text-[#4A5550]">
                        Includes your profile, preferences, trips, scrapbooks, destinations, and
                        safety alerts (password and NIN hashes are never exported).
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={exporting}
                      onClick={handleExportData}
                      className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                    >
                      {exporting ? 'Preparing export...' : 'Download My Data (JSON)'}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8]/70 p-4">
                    <div>
                      <h3 className="text-sm font-semibold text-[#B83B1D]">
                        Delete Account
                      </h3>
                      <p className="mt-0.5 text-xs text-[#4A5550]">
                        Permanently removes your account and personal trips. If you are hosting an
                        upcoming group trip with confirmed participants, cancel it first.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full border-[#F26744]/40 bg-white text-[#B83B1D] hover:border-[#B83B1D] hover:bg-[#B83B1D] hover:text-white"
                      onClick={() => {
                        setDeleteError(null)
                        setDeletePassword('')
                        setDeleteConfirmText('')
                        setDeleteModalOpen(true)
                      }}
                    >
                      Delete Account
                    </Button>
                  </div>
                </div>
              </section>

              {/* Beta Feedback, Support & Legal */}
              <section
                aria-label="Beta Feedback & Support"
                data-testid="settings-beta-feedback-card"
                className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="inline-flex rounded-full bg-[#E1EFE6] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#14362B]">
                      Public Beta
                    </p>
                    <h2 className="mt-2 font-heading text-lg font-semibold text-[#14362B]">
                      Beta Feedback &amp; Support
                    </h2>
                    <p className="mt-1 text-xs text-[#4A5550]">
                      Spot a bug or have an idea to make Tafera better? Send feedback directly to
                      our team.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setFeedbackOpen(true)}
                    className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  >
                    Send feedback / Report a bug
                  </Button>
                </div>

                <div
                  data-testid="settings-legal-links"
                  className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E4DA] pt-4"
                >
                  <div>
                    <h3 className="text-sm font-semibold text-[#14362B]">Legal &amp; About</h3>
                    <p className="mt-0.5 text-xs text-[#4A5550]">
                      Review our NDPA-aligned data practices, verification protections, and
                      community terms.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                    <Link
                      to="/privacy"
                      className="text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                    >
                      Privacy Policy
                    </Link>
                    <Link
                      to="/terms"
                      className="text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                    >
                      Terms of Service
                    </Link>
                  </div>
                </div>
              </section>
            </div>
          </div>

        <FeedbackModal
          isOpen={feedbackOpen}
          onClose={() => setFeedbackOpen(false)}
        />

        {/* Password-confirmed Delete Account Modal */}
        {deleteModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-modal-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/45 p-4 backdrop-blur-xs"
          >
            <div className="w-full max-w-md rounded-3xl border border-[#F26744]/30 bg-white p-6 shadow-xl sm:p-7">
              <h2
                id="delete-account-modal-title"
                className="font-heading text-xl font-semibold text-[#B83B1D]"
              >
                Confirm Account Deletion
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4A5550]">
                This action permanently deletes your Tafera account and cannot be undone. Enter
                your current password and type <strong>DELETE</strong> to confirm.
              </p>

              {deleteError && (
                <div
                  role="alert"
                  className="mt-4 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
                >
                  {deleteError}
                </div>
              )}

              <form onSubmit={handleDeleteAccount} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="del-password" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
                    Current password
                  </label>
                  <input
                    id="del-password"
                    type="password"
                    required
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="del-confirm" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
                    Type DELETE to confirm
                  </label>
                  <input
                    id="del-confirm"
                    type="text"
                    required
                    placeholder="DELETE"
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    className={inputClass}
                  />
                </div>
                <div className="flex justify-end gap-2.5 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDeleteModalOpen(false)}
                    className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={deleting}
                    className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                  >
                    {deleting ? 'Deleting...' : 'Permanently Delete Account'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
