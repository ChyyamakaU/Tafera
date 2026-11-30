import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import { useAuth } from '../contexts/AuthContext'
import { NIGERIAN_STATES } from '../constants/nigeriaStates'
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
  if (severity === 'high_alert') return 'bg-red-500/15 text-red-700 dark:text-red-300'
  if (severity === 'caution') return 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
  return 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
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
  'w-full rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-2 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary'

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
    setSubmitting(true)
    setError(null)
    setNotice(null)
    try {
      const created = await createSafetyAlert({
        city: form.city.trim(),
        state: form.state,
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
    <section className="bg-tafera-bg py-2 sm:py-4">
      <div className="app-container">
        <div
          role="note"
          aria-label="Emergency notice"
          className="mb-6 rounded-xl border border-red-500/35 bg-red-500/10 p-4 text-sm text-tafera-text"
        >
          <p className="font-semibold text-red-700 dark:text-red-300">
            Emergency Notice: Call 112 immediately for life-threatening emergencies.
          </p>
          <p className="mt-1 text-xs text-tafera-text-muted">
            Tafera Safety Alerts are community-shared situational updates (road closures, flooding,
            transit disruptions, and advisories) posted by NIN-verified members. Never share
            private addresses, phone numbers, or personal identifying information.
          </p>
        </div>

        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
              Community situational awareness
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-tafera-text sm:text-4xl">
              Safety Alerts
            </h1>
            <p className="mt-2 text-sm text-tafera-text-muted sm:text-base">
              Real-time city safety and travel corridor updates across Nigeria — corroborated by
              verified travellers and moderated by Tafera admins.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!authLoading &&
              (canPost ? (
                <Button onClick={() => setShowForm((open) => !open)}>
                  {showForm ? 'Close form' : '+ Post City Safety Update'}
                </Button>
              ) : isAuthenticated && isEmailVerified ? (
                <Link to="/profile#identity-verification">
                  <Button variant="outline">Verify Identity to Post Updates</Button>
                </Link>
              ) : !isAuthenticated ? (
                <Link to="/login">
                  <Button variant="outline">Sign in to corroborate or post</Button>
                </Link>
              ) : null)}
          </div>
        </header>

        {!authLoading && isAuthenticated && isEmailVerified && !canPost && (
          <section
            aria-label="Identity verification required to post safety updates"
            className="mb-6 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 text-sm shadow-soft sm:p-5"
          >
            <p className="font-semibold text-tafera-text">
              Complete NIN &amp; Selfie verification to publish City Safety Updates
            </p>
            <p className="mt-1 text-xs text-tafera-text-muted">
              Anyone can read alerts and email-verified members can confirm or flag active reports,
              but publishing new city safety alerts requires NIN + Selfie identity verification to
              prevent misinformation.
            </p>
            <Link to="/profile#identity-verification" className="mt-3 inline-block">
              <Button size="sm">Complete NIN &amp; Selfie Verification</Button>
            </Link>
          </section>
        )}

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

        {showForm && canPost && (
          <section
            aria-label="Post City Safety Update"
            className="mx-auto mb-10 max-w-2xl rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft sm:p-7"
          >
            <h2 className="font-heading text-xl font-bold text-tafera-text">
              Post City Safety Update
            </h2>
            <p className="mt-1 text-sm text-tafera-text-muted">
              Use a coarse corridor or public landmark (for example, &ldquo;Airport Road, Abuja&rdquo;
              or &ldquo;Lekki-Epe Expressway, Lagos&rdquo;). Alerts stay active for 48 hours unless
              extended by community confirmation.
            </p>

            <form onSubmit={handleCreateAlert} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="sa-state" className="mb-1 block text-sm font-medium text-tafera-text">
                    Nigerian State
                  </label>
                  <select
                    id="sa-state"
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
                <div>
                  <label htmlFor="sa-city" className="mb-1 block text-sm font-medium text-tafera-text">
                    City
                  </label>
                  <input
                    id="sa-city"
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="e.g., Lagos, Abuja, Calabar"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sa-corridor" className="mb-1 block text-sm font-medium text-tafera-text">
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
                  <label htmlFor="sa-category" className="mb-1 block text-sm font-medium text-tafera-text">
                    Category
                  </label>
                  <select
                    id="sa-category"
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className={inputClass}
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.id} value={cat.id} className="bg-tafera-card text-tafera-text">
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="sa-severity" className="mb-1 block text-sm font-medium text-tafera-text">
                    Severity
                  </label>
                  <select
                    id="sa-severity"
                    value={form.severity}
                    onChange={(e) => setForm((f) => ({ ...f, severity: e.target.value }))}
                    className={inputClass}
                  >
                    {SEVERITIES.map((sev) => (
                      <option key={sev.id} value={sev.id} className="bg-tafera-card text-tafera-text">
                        {sev.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="sa-title" className="mb-1 block text-sm font-medium text-tafera-text">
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
                <label htmlFor="sa-summary" className="mb-1 block text-sm font-medium text-tafera-text">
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

              <label className="flex items-start gap-2.5 rounded-lg border border-tafera-border bg-tafera-bg p-3 text-sm text-tafera-text">
                <input
                  type="checkbox"
                  checked={form.hideReporterIdentity}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, hideReporterIdentity: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-tafera-border accent-tafera-primary"
                />
                <span>
                  <span className="font-semibold">Post anonymously as Verified Member</span>
                  <span className="block text-xs text-tafera-text-muted">
                    Hides your name and profile avatar from the public board while showing a
                    Verified Member Report badge.
                  </span>
                </span>
              </label>

              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={submitting}>
                  {submitting ? 'Publishing...' : 'Publish Safety Update'}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </section>
        )}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter alerts by status">
            {[
              { id: 'active', label: 'Active Alerts' },
              { id: 'resolved', label: 'Resolved' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-tafera-primary text-tafera-on-primary'
                    : 'border border-tafera-border bg-tafera-card text-tafera-text-muted hover:text-tafera-text'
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
          className="mb-8 grid grid-cols-1 gap-3 rounded-2xl border border-tafera-border bg-tafera-surface p-4 shadow-soft sm:grid-cols-2 lg:grid-cols-4"
        >
          <div>
            <label htmlFor="filter-sa-state" className="mb-1 block text-xs font-semibold text-tafera-text">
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
                <option key={st} value={st} className="bg-tafera-card text-tafera-text">
                  {st}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-sa-city" className="mb-1 block text-xs font-semibold text-tafera-text">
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
            <label htmlFor="filter-sa-category" className="mb-1 block text-xs font-semibold text-tafera-text">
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
                <option key={cat.id} value={cat.id} className="bg-tafera-card text-tafera-text">
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <Button type="submit" className="flex-1">
              Apply Filters
            </Button>
            {hasActiveFilters && (
              <Button type="button" variant="outline" onClick={handleResetFilters}>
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
                className="h-40 animate-pulse rounded-2xl border border-tafera-border bg-tafera-surface"
              />
            ))}
          </div>
        ) : alerts.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-16 text-center">
            <h2 className="font-heading text-xl font-bold text-tafera-text">
              {statusFilter === 'resolved'
                ? 'No resolved safety alerts found'
                : 'No active safety alerts right now'}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-tafera-text-muted">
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
                  className="rounded-2xl border border-tafera-border bg-tafera-card p-5 shadow-soft sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${severityBadgeClass(alert.severity)}`}
                      >
                        {severityLabel(alert.severity)}
                      </span>
                      <span className="rounded-full border border-tafera-border bg-tafera-surface px-2.5 py-0.5 text-xs font-medium text-tafera-text">
                        {categoryLabel(alert.category)}
                      </span>
                      {alert.isAdminVerified && (
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                          Admin Verified
                        </span>
                      )}
                      <span className="rounded-full bg-tafera-primary/10 px-2.5 py-0.5 text-xs font-semibold text-tafera-primary">
                        {alert.reporterBadge || 'Verified Member Report'}
                      </span>
                    </div>

                    <span className="text-xs font-medium text-tafera-text-muted">
                      {formatExpiryCountdown(alert.expiresAt, alert.status)}
                    </span>
                  </div>

                  <h2 className="mt-3 font-heading text-lg font-bold text-tafera-text sm:text-xl">
                    {alert.title}
                  </h2>
                  <p className="mt-1 text-xs font-semibold text-tafera-primary">
                    {alert.corridorOrLandmark} · {alert.city}, {alert.state}
                  </p>
                  <p className="mt-2.5 text-sm leading-relaxed text-tafera-text">
                    {alert.summary}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-tafera-border/60 pt-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-tafera-text-muted">
                      <span>Reported by</span>
                      {alert.hideReporterIdentity || !alert.author ? (
                        <span className="font-semibold text-tafera-text">
                          {alert.reporterLabel || 'Verified Community Member'}
                        </span>
                      ) : (
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <Link
                            to={`/users/${alert.author.id}`}
                            className="font-semibold text-tafera-text hover:text-tafera-primary hover:underline"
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
