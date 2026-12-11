import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import { useAuth } from '../contexts/AuthContext'
import {
  NIGERIAN_STATES,
  getCapitalForState,
  getStateCapitalMismatch,
  normalizeStateName,
  resolveCityOnStateChange,
} from '../constants/nigeriaStates'
import { getErrorMessage } from '../services/errors'
import {
  createSafetyAlert,
  fetchSafetyAlerts,
  resolveSafetyAlert,
  voteSafetyAlert,
} from '../services/safetyAlerts'

const CATEGORIES = [
  { id: 'road_closure', label: 'Road Closure' },
  { id: 'weather_flooding', label: 'Weather & Flooding' },
  { id: 'curfew_restriction', label: 'Curfew / Restriction' },
  { id: 'transit_issue', label: 'Transit Issue' },
  { id: 'scam_advisory', label: 'Scam Advisory' },
  { id: 'general_safety', label: 'General Safety' },
]

const SEVERITIES = [
  { id: 'advisory', label: 'Advisory' },
  { id: 'caution', label: 'Caution' },
  { id: 'high_alert', label: 'High Alert' },
]

const categoryLabel = (id) => CATEGORIES.find((c) => c.id === id)?.label || id
const severityLabel = (id) => SEVERITIES.find((s) => s.id === id)?.label || id

const severityBadgeClass = (severity) => {
  if (severity === 'high_alert') return 'bg-[#FDECE8] text-[#B83B1D]'
  if (severity === 'caution') return 'bg-[#FDF3DC] text-[#8A5A00]'
  return 'bg-[#E1EFE6] text-[#14362B]'
}

const formatExpiryCountdown = (expiresAt, status) => {
  if (status === 'resolved') return 'Resolved'
  if (status === 'expired') return 'Expired'
  if (!expiresAt) return ''
  const diffMs = new Date(expiresAt).getTime() - Date.now()
  if (Number.isNaN(diffMs) || diffMs <= 0) return 'Expired'
  const hours = Math.ceil(diffMs / (60 * 60 * 1000))
  if (hours < 24) return `Expires in ${hours}h`
  const days = Math.floor(hours / 24)
  const remHours = hours % 24
  return remHours > 0 ? `Expires in ${days}d ${remHours}h` : `Expires in ${days}d`
}

const inputClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

const initialForm = {
  city: '',
  state: 'Lagos',
  corridorOrLandmark: '',
  category: 'road_closure',
  severity: 'caution',
  title: '',
  summary: '',
  hideReporterIdentity: false,
}

export default function SafetyAlerts() {
  const { user, isAuthenticated, isEmailVerified, isLoading: authLoading } = useAuth()
  const [searchParams] = useSearchParams()

  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  const [statusFilter, setStatusFilter] = useState('active')
  const [stateFilter, setStateFilter] = useState(searchParams.get('state') || '')
  const [cityInput, setCityInput] = useState(searchParams.get('city') || '')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [appliedFilters, setAppliedFilters] = useState({
    state: searchParams.get('state') || '',
    city: searchParams.get('city') || '',
    category: '',
  })

  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(initialForm)
  const [submitting, setSubmitting] = useState(false)
  const [busyAlertId, setBusyAlertId] = useState(null)

  const canVote = isAuthenticated && isEmailVerified
  const canPost = isAuthenticated && isEmailVerified && user?.isIdentityVerified === true

  const loadAlerts = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchSafetyAlerts({
        page: 1,
        limit: 30,
        status: statusFilter,
        state: appliedFilters.state,
        city: appliedFilters.city,
        category: appliedFilters.category,
      })
      setAlerts(result.alerts || [])
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [statusFilter, appliedFilters])

  useEffect(() => {
    loadAlerts()
  }, [loadAlerts])

  const handleFilterSubmit = (event) => {
    event.preventDefault()
    setAppliedFilters({
      state: stateFilter,
      city: cityInput.trim(),
      category: categoryFilter,
    })
  }

  const handleResetFilters = () => {
    setStateFilter('')
    setCityInput('')
    setCategoryFilter('')
    setAppliedFilters({ state: '', city: '', category: '' })
  }

  const handleCreateAlert = async (event) => {
    event.preventDefault()
    setError(null)
    setNotice(null)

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

    setSubmitting(true)
    try {
      const created = await createSafetyAlert({
        city: form.city.trim(),
        state: canonicalState,
        corridorOrLandmark: form.corridorOrLandmark.trim(),
        category: form.category,
        severity: form.severity,
        title: form.title.trim(),
        summary: form.summary.trim(),
        hideReporterIdentity: form.hideReporterIdentity,
      })
      setForm(initialForm)
      setShowForm(false)
      setNotice(`Safety update "${created.title}" has been published to the community board.`)
      setStatusFilter('active')
      await loadAlerts()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const handleVote = async (alert, voteType) => {
    setBusyAlertId(alert.id)
    setError(null)
    setNotice(null)
    try {
      const updated = await voteSafetyAlert(alert.id, voteType)
      setAlerts((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      )
      const messages = {
        confirm: 'Confirmed alert is still active (+12h validity).',
        resolved:
          updated.status === 'resolved'
            ? 'Community consensus reached — alert marked as resolved.'
            : 'Marked your resolution vote on this alert.',
        flag: 'Alert flagged for admin moderation review.',
      }
      setNotice(messages[voteType] || 'Action recorded.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyAlertId(null)
    }
  }

  const handleAuthorResolve = async (alert) => {
    setBusyAlertId(alert.id)
    setError(null)
    setNotice(null)
    try {
      const updated = await resolveSafetyAlert(alert.id)
      setAlerts((current) =>
        statusFilter === 'active'
          ? current.filter((item) => item.id !== updated.id)
          : current.map((item) => (item.id === updated.id ? updated : item)),
      )
      setNotice(`"${alert.title}" has been marked as resolved.`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyAlertId(null)
    }
  }

  const hasActiveFilters = Boolean(
    appliedFilters.state || appliedFilters.city || appliedFilters.category,
  )

  return (
    <section className="min-h-screen bg-[#FAF8F3] py-10 sm:py-14">
      <div className="app-container">
        <div
          role="note"
          aria-label="Emergency notice"
          className="mb-8 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-5 py-4 text-sm text-[#14362B]"
        >
          <p className="font-semibold text-[#B83B1D]">
            Emergency Notice: Call 112 immediately for life-threatening emergencies.
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[#4A5550]">
            Tafera Safety Alerts are community-shared situational updates (road closures, flooding,
            transit disruptions, and advisories) posted by NIN-verified members. Never share
            private addresses, phone numbers, or personal identifying information.
          </p>
        </div>

        <header className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Community situational awareness
            </p>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl lg:text-5xl">
              Safety Alerts
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Real-time city safety and travel corridor updates across Nigeria — corroborated by
              verified travellers and moderated by Tafera admins.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {!authLoading &&
              (canPost ? (
                <Button
                  variant="accent"
                  onClick={() => setShowForm((open) => !open)}
                  className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  {showForm ? 'Close form' : '+ Post City Safety Update'}
                </Button>
              ) : isAuthenticated && isEmailVerified ? (
                <Link to="/settings#verification">
                  <Button
                    variant="outline"
                    className="border-[#E8E4DA] bg-white px-6 py-2.5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  >
                    Verify Identity to Post Updates
                  </Button>
                </Link>
              ) : !isAuthenticated ? (
                <Link to="/login">
                  <Button
                    variant="outline"
                    className="border-[#E8E4DA] bg-white px-6 py-2.5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  >
                    Sign in to corroborate or post
                  </Button>
                </Link>
              ) : null)}
          </div>
        </header>

        {!authLoading && isAuthenticated && isEmailVerified && !canPost && (
          <section
            aria-label="Identity verification required to post safety updates"
            className="mb-6 rounded-2xl border border-[#D99B16]/30 bg-[#FDF3DC] p-5 text-sm shadow-sm sm:p-6"
          >
            <p className="font-semibold text-[#8A5A00]">
              Complete NIN &amp; Selfie verification to publish City Safety Updates
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#4A5550]">
              Anyone can read alerts and email-verified members can confirm or flag active reports,
              but publishing new city safety alerts requires NIN + Selfie identity verification to
              prevent misinformation.
            </p>
            <Link to="/settings#verification" className="mt-3.5 inline-block">
              <Button
                size="sm"
                variant="accent"
                className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
              >
                Complete NIN &amp; Selfie Verification
              </Button>
            </Link>
          </section>
        )}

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

        {showForm && canPost && (
          <section
            aria-label="Post City Safety Update"
            className="mx-auto mb-10 max-w-2xl rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8"
          >
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              Post City Safety Update
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#4A5550]">
              Use a coarse corridor or public landmark (for example, &ldquo;Airport Road, Abuja&rdquo;
              or &ldquo;Lekki-Epe Expressway, Lagos&rdquo;). Alerts stay active for 48 hours unless
              extended by community confirmation.
            </p>

            <form onSubmit={handleCreateAlert} className="mt-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sa-state" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                    Nigerian State
                  </label>
                  <select
                    id="sa-state"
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
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st} className="bg-white text-[#14362B]">
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sa-capital" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                    State capital
                  </label>
                  <input
                    id="sa-capital"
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
                  <label htmlFor="sa-city" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                    City
                  </label>
                  <input
                    id="sa-city"
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => {
                      setError(null)
                      setForm((f) => ({ ...f, city: e.target.value }))
                    }}
                    placeholder="e.g., Lagos, Abuja, Calabar"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sa-corridor" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                  Corridor or Landmark (coarse area only)
                </label>
                <input
                  id="sa-corridor"
                  type="text"
                  required
                  value={form.corridorOrLandmark}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, corridorOrLandmark: e.target.value }))
                  }
                  placeholder="e.g., Lekki-Epe Expressway, Lagos or Airport Road, Abuja"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sa-category" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                    Category
                  </label>
                  <select
                    id="sa-category"
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className={inputClass}
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id} className="bg-white text-[#14362B]">
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sa-severity" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                    Severity
                  </label>
                  <select
                    id="sa-severity"
                    value={form.severity}
                    onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))}
                    className={inputClass}
                  >
                    {SEVERITIES.map((sev) => (
                      <option key={sev.id} value={sev.id} className="bg-white text-[#14362B]">
                        {sev.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="sa-title" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                  Headline
                </label>
                <input
                  id="sa-title"
                  type="text"
                  required
                  minLength="5"
                  maxLength="160"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g., Heavy flooding slowing traffic near Lekki Phase 1 gate"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="sa-summary" className="mb-1.5 block text-sm font-semibold text-[#14362B]">
                  Actionable Details
                </label>
                <textarea
                  id="sa-summary"
                  rows="3"
                  required
                  minLength="15"
                  maxLength="2000"
                  value={form.summary}
                  onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))}
                  placeholder="Describe what travellers should expect and any safer alternate routes or timing tips..."
                  className={inputClass}
                />
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4 text-sm text-[#14362B]">
                <input
                  type="checkbox"
                  checked={form.hideReporterIdentity}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, hideReporterIdentity: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-[#E8E4DA] accent-[#14362B]"
                />
                <span>
                  <span className="font-semibold">Post anonymously as Verified Member</span>
                  <span className="mt-0.5 block text-xs text-[#4A5550]">
                    Hides your name and profile avatar from the public board while showing a
                    Verified Member Report badge.
                  </span>
                </span>
              </label>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button
                  type="submit"
                  variant="accent"
                  disabled={submitting}
                  className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  {submitting ? 'Publishing...' : 'Publish Safety Update'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setShowForm(false)}
                  className="text-[#4A5550] hover:bg-[#FAF8F3] hover:text-[#14362B]"
                >
                  Cancel
                </Button>
              </div>
            </form>
          </section>
        )}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter alerts by status">
            {[
              { id: 'active', label: 'Active Alerts' },
              { id: 'resolved', label: 'Resolved' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-[#E1EFE6] text-[#14362B]'
                    : 'border border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#14362B]/35 hover:text-[#14362B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleFilterSubmit}
          aria-label="Filter safety alerts"
          className="mb-10 grid grid-cols-1 gap-3.5 rounded-2xl border border-[#E8E4DA] bg-white p-5 shadow-sm sm:grid-cols-2 sm:p-6 lg:grid-cols-4"
        >
          <div>
            <label htmlFor="filter-sa-state" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
              State
            </label>
            <select
              id="filter-sa-state"
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className={inputClass}
            >
              <option value="">All Nigerian states</option>
              {NIGERIAN_STATES.map((st) => (
                <option key={st} value={st} className="bg-white text-[#14362B]">
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-sa-city" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
              City
            </label>
            <input
              id="filter-sa-city"
              type="text"
              value={cityInput}
              onChange={(e) => setCityInput(e.target.value)}
              placeholder="e.g., Lagos, Abuja, Calabar"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="filter-sa-category" className="mb-1.5 block text-xs font-semibold text-[#14362B]">
              Category
            </label>
            <select
              id="filter-sa-category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={inputClass}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id} className="bg-white text-[#14362B]">
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button
              type="submit"
              variant="accent"
              className="flex-1 bg-[#F26744] py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
            >
              Apply Filters
            </Button>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="outline"
                onClick={handleResetFilters}
                className="border-[#E8E4DA] bg-white py-2.5 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                Reset
              </Button>
            )}
          </div>
        </form>

        {loading ? (
          <div
            className="space-y-4"
            aria-label="Loading safety alerts"
            aria-busy="true"
          >
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-44 animate-pulse rounded-3xl border border-[#E8E4DA] bg-[#ECE7DC]"
              />
            ))}
          </div>
        ) : alerts.length === 0 ? (
          <section className="mx-auto max-w-2xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-16 text-center shadow-sm">
            <span
              aria-hidden="true"
              className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] text-[#F5C761] shadow-sm"
            >
              <svg
                className="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"
                />
              </svg>
            </span>
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              {statusFilter === 'resolved'
                ? 'No resolved safety alerts found'
                : 'No active safety alerts right now'}
            </h2>
            <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#4A5550]">
              {hasActiveFilters
                ? 'Try clearing your state, city, or category filters to view alerts across Nigeria.'
                : 'Verified travellers can share road closures, flooding, transit issues, or local advisories here.'}
            </p>
          </section>
        ) : (
          <ul className="space-y-4">
            {alerts.map((alert) => {
              const myVotes = alert.myVotes || []
              const busy = busyAlertId === alert.id

              return (
                <li
                  key={alert.id}
                  className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-7"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-0.5 text-xs font-bold uppercase tracking-wide ${severityBadgeClass(alert.severity)}`}
                      >
                        {severityLabel(alert.severity)}
                      </span>
                      <span className="rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-3 py-0.5 text-xs font-medium text-[#14362B]">
                        {categoryLabel(alert.category)}
                      </span>
                      {alert.isAdminVerified && (
                        <span className="rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold text-[#14362B]">
                          Admin Verified
                        </span>
                      )}
                      <span className="rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold text-[#14362B]">
                        {alert.reporterBadge || 'Verified Member Report'}
                      </span>
                    </div>

                    <span className="text-xs font-medium text-[#4A5550]">
                      {formatExpiryCountdown(alert.expiresAt, alert.status)}
                    </span>
                  </div>

                  <h2 className="mt-3.5 font-heading text-xl font-semibold tracking-tight text-[#14362B] sm:text-2xl">
                    {alert.title}
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-[#F26744]">
                    {alert.corridorOrLandmark} · {alert.city}, {alert.state}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-[#4A5550]">
                    {alert.summary}
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E8E4DA] pt-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5550]">
                      <span>Reported by</span>
                      {alert.hideReporterIdentity || !alert.author ? (
                        <span className="font-semibold text-[#14362B]">
                          {alert.reporterLabel || 'Verified Community Member'}
                        </span>
                      ) : (
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <Link
                            to={`/users/${alert.author.id}`}
                            className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                          >
                            {alert.author.fullName}
                          </Link>
                          <VerifiedBadges user={alert.author} compact />
                        </span>
                      )}
                    </div>

                    {canVote && (
                      <div className="flex flex-wrap items-center gap-2">
                        {alert.status === 'active' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy || myVotes.includes('confirm')}
                            onClick={() => handleVote(alert, 'confirm')}
                            className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                          >
                            Still Active ({alert.confirmCount})
                          </Button>
                        )}
                        {alert.status === 'active' && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy || (!alert.canResolve && myVotes.includes('resolved'))}
                            onClick={() =>
                              alert.canResolve
                                ? handleAuthorResolve(alert)
                                : handleVote(alert, 'resolved')
                            }
                            className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                          >
                            {alert.canResolve
                              ? 'Mark Resolved'
                              : `Mark Resolved (${alert.resolvedVoteCount})`}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy || myVotes.includes('flag')}
                          onClick={() => handleVote(alert, 'flag')}
                          className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                        >
                          {myVotes.includes('flag') ? 'Flagged' : 'Flag'}
                        </Button>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}
