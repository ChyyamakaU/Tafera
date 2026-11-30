import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import {
  fetchAdminSafetyAlerts,
  moderateAdminSafetyAlert,
} from '../../services/admin'
import { getErrorMessage } from '../../services/errors'

const TABS = [
  { id: 'active', label: 'Active' },
  { id: 'flagged', label: 'Flagged' },
  { id: 'resolved', label: 'Resolved' },
  { id: 'removed', label: 'Removed' },
  { id: 'all', label: 'All' },
]

export default function AdminSafetyAlerts() {
  const [alerts, setAlerts] = useState([])
  const [tab, setTab] = useState('active')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const loadAlerts = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = { page: 1, limit: 30, search }
      if (tab === 'flagged') {
        params.flaggedOnly = true
      } else if (tab !== 'all') {
        params.status = tab
      }
      const result = await fetchAdminSafetyAlerts(params)
      setAlerts(result.alerts || [])
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [tab, search])

  useEffect(() => {
    loadAlerts()
  }, [loadAlerts])

  const handleModerate = async (alert, payload, successText) => {
    setBusyId(alert.id)
    setError(null)
    setNotice(null)
    try {
      await moderateAdminSafetyAlert(alert.id, payload)
      setNotice(successText)
      await loadAlerts()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-heading text-2xl font-bold text-tafera-text">
          Safety Alerts Moderation
        </h1>
        <p className="mt-1 text-sm text-tafera-text-muted">
          Verify legitimate community safety alerts, resolve cleared incidents, or remove flagged
          misinformation.
        </p>
      </header>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-tafera-text"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-tafera-text"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter safety alerts">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? 'bg-tafera-primary text-tafera-on-primary'
                  : 'border border-tafera-border bg-tafera-card text-tafera-text-muted hover:text-tafera-text'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            setSearch(searchInput.trim())
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search city, state, or title..."
            aria-label="Search safety alerts"
            className="rounded-lg border border-tafera-border bg-tafera-card px-3 py-1.5 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none"
          />
          <Button size="sm" type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-2xl border border-tafera-border bg-tafera-surface" />
      ) : alerts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-14 text-center text-sm text-tafera-text-muted">
          No safety alerts match this filter.
        </div>
      ) : (
        <ul className="space-y-4">
          {alerts.map((alert) => (
            <li
              key={alert.id}
              className="rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-heading text-lg font-bold text-tafera-text">
                      {alert.title}
                    </h2>
                    <span className="rounded-full border border-tafera-border bg-tafera-card px-2.5 py-0.5 text-xs font-semibold capitalize text-tafera-text">
                      {alert.status}
                    </span>
                    {alert.isAdminVerified && (
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        Admin Verified
                      </span>
                    )}
                    {alert.flagCount > 0 && (
                      <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:text-red-300">
                        {alert.flagCount} {alert.flagCount === 1 ? 'flag' : 'flags'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-tafera-primary">
                    {alert.corridorOrLandmark} · {alert.city}, {alert.state} ({alert.severity})
                  </p>
                  <p className="text-sm text-tafera-text-muted">{alert.summary}</p>
                  <p className="text-xs text-tafera-text-muted">
                    Author: {alert.author?.fullName || 'Unknown'} ({alert.author?.email || 'n/a'}) ·
                    Confirmations: {alert.confirmCount} · Resolved votes: {alert.resolvedVoteCount}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={alert.isAdminVerified ? 'outline' : 'primary'}
                    disabled={busyId === alert.id}
                    onClick={() =>
                      handleModerate(
                        alert,
                        { isAdminVerified: !alert.isAdminVerified },
                        alert.isAdminVerified
                          ? 'Removed Admin Verified badge.'
                          : 'Alert marked as Admin Verified.',
                      )
                    }
                  >
                    {alert.isAdminVerified ? 'Unverify' : 'Verify Alert'}
                  </Button>
                  {alert.status !== 'resolved' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId === alert.id}
                      onClick={() =>
                        handleModerate(
                          alert,
                          { status: 'resolved' },
                          'Safety alert marked as resolved.',
                        )
                      }
                    >
                      Mark Resolved
                    </Button>
                  )}
                  {alert.status !== 'removed' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === alert.id}
                      onClick={() =>
                        handleModerate(
                          alert,
                          { status: 'removed' },
                          'Safety alert removed from public feed.',
                        )
                      }
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
