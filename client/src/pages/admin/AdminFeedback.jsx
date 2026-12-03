import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../../components/common/Button'
import { fetchAdminFeedback, updateAdminFeedback } from '../../services/feedback'
import { getErrorMessage } from '../../services/errors'

const STATUS_TABS = [
  { key: 'open', label: 'Open' },
  { key: 'reviewed', label: 'Reviewed' },
  { key: 'resolved', label: 'Resolved' },
  { key: '', label: 'All' },
]

const CATEGORY_LABELS = {
  bug: 'Bug report',
  feature_request: 'Feature request',
  ux_polish: 'Design / UX',
  other: 'Other',
}

const CATEGORY_TONES = {
  bug: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300',
  feature_request: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
  ux_polish: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  other: 'border-tafera-border bg-tafera-card text-tafera-text-muted',
}

const formatDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

export default function AdminFeedback() {
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('open')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const loadFeedback = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchAdminFeedback({
        page,
        limit: 20,
        status: statusFilter,
        category: categoryFilter,
      })
      setItems(result.feedback || [])
      setPagination(result.pagination || null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter, categoryFilter])

  useEffect(() => {
    loadFeedback()
  }, [loadFeedback])

  const handleStatusChange = async (item, nextStatus) => {
    if (!item?.id || busyId) return
    setBusyId(item.id)
    setError(null)
    setNotice(null)
    try {
      const updated = await updateAdminFeedback(item.id, { status: nextStatus })
      setItems((current) => {
        if (statusFilter && updated && updated.status !== statusFilter) {
          return current.filter((entry) => entry.id !== item.id)
        }
        return current.map((entry) =>
          entry.id === item.id ? { ...entry, ...updated } : entry,
        )
      })
      setNotice(`Feedback marked as ${nextStatus}.`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
            Public Beta
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold text-tafera-text sm:text-3xl">
            Beta Feedback &amp; Bug Reports
          </h1>
          <p className="mt-1 text-sm text-tafera-text-muted">
            Triage bug reports, feature suggestions, and UX notes submitted by Tafera beta testers.
          </p>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-tafera-border bg-tafera-surface p-3.5">
        <div role="tablist" aria-label="Feedback status filter" className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.key
            return (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusFilter(tab.key)
                  setPage(1)
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-tafera-primary text-tafera-on-primary'
                    : 'bg-tafera-card text-tafera-text hover:text-tafera-primary'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-tafera-text-muted">
          <span>Category</span>
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value)
              setPage(1)
            }}
            className="rounded-lg border border-tafera-border bg-tafera-card px-2.5 py-1.5 text-xs text-tafera-text focus:border-tafera-primary focus:outline-none"
          >
            <option value="">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-lg border border-tafera-primary/30 bg-tafera-primary/10 px-4 py-2.5 text-xs font-medium text-tafera-text"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-tafera-text"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3" aria-label="Loading beta feedback">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-tafera-border bg-tafera-surface"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-tafera-border bg-tafera-surface p-8 text-center text-sm text-tafera-text-muted">
          No feedback items match this filter.
        </div>
      ) : (
        <ul className="space-y-3">
          {items.map((item) => {
            const busy = busyId === item.id
            const badgeTone =
              CATEGORY_TONES[item.category] || CATEGORY_TONES.other
            return (
              <li
                key={item.id}
                className="rounded-xl border border-tafera-border bg-tafera-surface p-4 shadow-soft sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone}`}
                    >
                      {CATEGORY_LABELS[item.category] || item.category}
                    </span>
                    <span className="rounded-full border border-tafera-border bg-tafera-card px-2.5 py-0.5 text-[11px] font-medium capitalize text-tafera-text-muted">
                      {item.status}
                    </span>
                    {item.submitter?.id ? (
                      <Link
                        to={`/users/${item.submitter.id}`}
                        className="text-xs font-semibold text-tafera-text hover:text-tafera-primary hover:underline"
                      >
                        {item.submitter.fullName}
                        {item.submitter.username ? ` (@${item.submitter.username})` : ''}
                      </Link>
                    ) : (
                      <span className="text-xs text-tafera-text-muted">Deleted account</span>
                    )}
                    <span className="text-xs text-tafera-text-muted">
                      · {formatDate(item.createdAt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.status !== 'reviewed' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => handleStatusChange(item, 'reviewed')}
                      >
                        Mark Reviewed
                      </Button>
                    )}
                    {item.status !== 'resolved' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={busy}
                        onClick={() => handleStatusChange(item, 'resolved')}
                      >
                        Mark Resolved
                      </Button>
                    )}
                  </div>
                </div>

                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-tafera-text">
                  {item.message}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-tafera-text-muted">
                  {item.pageUrl && (
                    <span>
                      Page: <code className="rounded bg-tafera-card px-1.5 py-0.5 text-[11px]">{item.pageUrl}</code>
                    </span>
                  )}
                  {item.adminNote && <span>Note: {item.adminNote}</span>}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-between pt-2 text-xs text-tafera-text-muted">
          <span>
            Page {pagination.page} of {pagination.pages} ({pagination.total} total)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={page >= pagination.pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
