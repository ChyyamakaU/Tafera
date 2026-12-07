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
        <p className="inline-flex rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#14362B]">
          Community safety
        </p>
        <h1 className="mt-2 font-heading text-2xl font-bold text-[#14362B] sm:text-3xl">
          Safety Alerts Moderation
        </h1>
        <p className="mt-1 text-sm text-[#4A5550]">
          Verify legitimate community safety alerts, resolve cleared incidents, or remove flagged
          misinformation.
        </p>
      </header>

      {notice && (
        <div
          role="status"
          className="rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm text-[#14362B]"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
        >
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter safety alerts">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                tab === item.id
                  ? 'bg-[#E1EFE6] text-[#14362B]'
                  : 'border border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#14362B] hover:text-[#14362B]'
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
            className="rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
          />
          <Button
            size="sm"
            type="submit"
            variant="outline"
            className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
          >
            Search
          </Button>
        </form>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-3xl border border-[#E8E4DA] bg-white" />
      ) : alerts.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#E8E4DA] bg-white px-6 py-14 text-center text-sm text-[#4A5550] shadow-sm">
          No safety alerts match this filter.
        </div>
      ) : (
        <ul className="space-y-4">
          {alerts.map((alert) => (
            <li
              key={alert.id}
              className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm"
            >
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-heading text-lg font-bold text-[#14362B]">
                      {alert.title}
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                        alert.status === 'active'
                          ? 'bg-[#FDF3DC] text-[#8A5A00]'
                          : alert.status === 'resolved'
                            ? 'bg-[#E1EFE6] text-[#14362B]'
                            : 'bg-[#FDECE8] text-[#B83B1D]'
                      }`}
                    >
                      {alert.status}
                    </span>
                    {alert.isAdminVerified && (
                      <span className="rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-xs font-semibold text-[#14362B]">
                        Admin Verified
                      </span>
                    )}
                    {alert.flagCount > 0 && (
                      <span className="rounded-full bg-[#FDECE8] px-2.5 py-0.5 text-xs font-semibold text-[#B83B1D]">
                        {alert.flagCount} {alert.flagCount === 1 ? 'flag' : 'flags'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#14362B]">
                    {alert.corridorOrLandmark} · {alert.city}, {alert.state} ({alert.severity})
                  </p>
                  <p className="text-sm text-[#4A5550]">{alert.summary}</p>
                  <p className="text-xs text-[#4A5550]">
                    Author: {alert.author?.fullName || 'Unknown'} ({alert.author?.email || 'n/a'}) ·
                    Confirmations: {alert.confirmCount} · Resolved votes: {alert.resolvedVoteCount}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={alert.isAdminVerified ? 'outline' : 'accent'}
                    className={
                      alert.isAdminVerified
                        ? 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                        : 'bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]'
                    }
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
                      className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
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
                      className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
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
