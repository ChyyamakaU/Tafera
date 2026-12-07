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
  bug: 'border-[#F26744]/25 bg-[#FDECE8] text-[#B83B1D]',
  feature_request: 'border-[#14362B]/15 bg-[#E1EFE6] text-[#14362B]',
  ux_polish: 'border-[#8A5A00]/20 bg-[#FDF3DC] text-[#8A5A00]',
  other: 'border-[#E8E4DA] bg-[#FAF8F3] text-[#4A5550]',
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
          <p className="inline-flex rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#14362B]">
            Public Beta
          </p>
          <h1 className="mt-2 font-heading text-2xl font-bold text-[#14362B] sm:text-3xl">
            Beta Feedback &amp; Bug Reports
          </h1>
          <p className="mt-1 text-sm text-[#4A5550]">
            Triage bug reports, feature suggestions, and UX notes submitted by Tafera beta testers.
          </p>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-white p-4 shadow-sm">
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
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#E1EFE6] text-[#14362B]'
                    : 'border border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#14362B] hover:text-[#14362B]'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <label className="flex items-center gap-2 text-xs font-medium text-[#4A5550]">
          <span>Category</span>
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value)
              setPage(1)
            }}
            className="rounded-xl border border-[#E8E4DA] bg-white px-3 py-1.5 text-xs text-[#14362B] focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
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
          className="rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm font-medium text-[#14362B]"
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

      {loading ? (
        <div className="space-y-3" aria-label="Loading beta feedback">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-3xl border border-[#E8E4DA] bg-white"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#E8E4DA] bg-white p-10 text-center text-sm text-[#4A5550] shadow-sm">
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
                className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badgeTone}`}
                    >
                      {CATEGORY_LABELS[item.category] || item.category}
                    </span>
                    <span className="rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-2.5 py-0.5 text-[11px] font-medium capitalize text-[#4A5550]">
                      {item.status}
                    </span>
                    {item.submitter?.id ? (
                      <Link
                        to={`/users/${item.submitter.id}`}
                        className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                      >
                        {item.submitter.fullName}
                        {item.submitter.username ? ` (@${item.submitter.username})` : ''}
                      </Link>
                    ) : (
                      <span className="text-xs text-[#4A5550]">Deleted account</span>
                    )}
                    <span className="text-xs text-[#4A5550]">
                      · {formatDate(item.createdAt)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.status !== 'reviewed' && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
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
                        variant="accent"
                        className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                        disabled={busy}
                        onClick={() => handleStatusChange(item, 'resolved')}
                      >
                        Mark Resolved
                      </Button>
                    )}
                  </div>
                </div>

                <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#14362B]">
                  {item.message}
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4A5550]">
                  {item.pageUrl && (
                    <span>
                      Page: <code className="rounded-lg bg-[#FAF8F3] px-2 py-0.5 text-[11px] text-[#14362B]">{item.pageUrl}</code>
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
        <div className="flex items-center justify-between pt-2 text-xs text-[#4A5550]">
          <span>
            Page {pagination.page} of {pagination.pages} ({pagination.total} total)
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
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
