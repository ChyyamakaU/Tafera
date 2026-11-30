import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import {
  fetchAdminIdentityVerifications,
  verifyAdminIdentity,
} from '../../services/admin'
import { getErrorMessage } from '../../services/errors'

const STATUS_TABS = [
  { id: 'pending', label: 'Pending' },
  { id: 'verified', label: 'Verified' },
  { id: 'rejected', label: 'Rejected' },
  { id: '', label: 'All' },
]

const badgeClass = (status) => {
  if (status === 'verified') return 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
  if (status === 'rejected') return 'bg-red-500/15 text-red-700 dark:text-red-300'
  return 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
}

export default function AdminIdentityVerifications() {
  const [verifications, setVerifications] = useState([])
  const [statusFilter, setStatusFilter] = useState('pending')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busyUserId, setBusyUserId] = useState(null)

  const [rejectingUserId, setRejectingUserId] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')

  const loadVerifications = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchAdminIdentityVerifications({
        page: 1,
        limit: 30,
        status: statusFilter,
        search,
      })
      setVerifications(result.verifications || [])
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [statusFilter, search])

  useEffect(() => {
    loadVerifications()
  }, [loadVerifications])

  const handleApprove = async (item) => {
    setBusyUserId(item.userId)
    setError(null)
    setNotice(null)
    try {
      await verifyAdminIdentity(item.userId, { status: 'verified' })
      setNotice(`Approved ${item.fullName || 'member'} as a Verified Member.`)
      await loadVerifications()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyUserId(null)
    }
  }

  const handleConfirmReject = async (item) => {
    setBusyUserId(item.userId)
    setError(null)
    setNotice(null)
    try {
      await verifyAdminIdentity(item.userId, {
        status: 'rejected',
        rejectionReason: rejectionReason.trim() || null,
      })
      setRejectingUserId(null)
      setRejectionReason('')
      setNotice(`Rejected ${item.fullName || 'member'}'s identity verification.`)
      await loadVerifications()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-heading text-2xl font-bold text-tafera-text">
          Identity Verifications
        </h1>
        <p className="mt-1 text-sm text-tafera-text-muted">
          Review member NIN (last 4 digits) and selfie submissions before awarding the Verified
          Member badge and unlocking Group Trip organizing.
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
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter identity verifications by status"
        >
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.id || 'all'}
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
            placeholder="Search member name or email..."
            aria-label="Search identity verifications"
            className="rounded-lg border border-tafera-border bg-tafera-card px-3 py-1.5 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none"
          />
          <Button size="sm" type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-2xl border border-tafera-border bg-tafera-surface" />
      ) : verifications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-14 text-center text-sm text-tafera-text-muted">
          No member identity verifications found for this filter.
        </div>
      ) : (
        <ul className="space-y-4">
          {verifications.map((item) => {
            const isRejecting = rejectingUserId === item.userId
            return (
              <li
                key={item.userId}
                className="rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft"
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    {item.selfieImageUrl && (
                      <a
                        href={item.selfieImageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0"
                        title="Open verification selfie"
                      >
                        <img
                          src={item.selfieImageUrl}
                          alt={`${item.fullName || 'Member'} identity selfie`}
                          className="h-24 w-24 rounded-xl border border-tafera-border object-cover"
                        />
                      </a>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-heading text-lg font-bold text-tafera-text">
                          {item.fullName || 'Tafera Member'}
                        </h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${badgeClass(item.status)}`}
                        >
                          {item.status}
                        </span>
                      </div>

                      <p className="text-xs text-tafera-text-muted">
                        {item.email || 'No email'}
                        {item.username ? ` · @${item.username}` : ''}
                      </p>

                      <p className="text-xs font-semibold text-tafera-text">
                        NIN (masked):{' '}
                        <span className="font-mono text-tafera-primary">
                          {item.maskedNin || 'Unavailable'}
                        </span>
                      </p>

                      {item.rejectionReason && (
                        <p className="pt-1 text-xs text-red-600 dark:text-red-400">
                          Rejection reason: {item.rejectionReason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {item.status !== 'verified' && (
                      <Button
                        size="sm"
                        disabled={busyUserId === item.userId}
                        onClick={() => handleApprove(item)}
                      >
                        Approve
                      </Button>
                    )}
                    {item.status !== 'rejected' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyUserId === item.userId}
                        onClick={() => {
                          setRejectingUserId(isRejecting ? null : item.userId)
                          setRejectionReason(item.rejectionReason || '')
                        }}
                      >
                        {isRejecting ? 'Cancel' : 'Reject'}
                      </Button>
                    )}
                  </div>
                </div>

                {isRejecting && (
                  <div className="mt-4 rounded-xl border border-tafera-border bg-tafera-bg p-4">
                    <label
                      htmlFor={`id-reject-reason-${item.userId}`}
                      className="mb-1 block text-xs font-semibold text-tafera-text"
                    >
                      Rejection reason (shown to member)
                    </label>
                    <textarea
                      id={`id-reject-reason-${item.userId}`}
                      rows="2"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="e.g., Selfie photo is blurry or face is not clearly visible."
                      className="w-full rounded-lg border border-tafera-border bg-tafera-card px-3 py-2 text-sm text-tafera-text focus:border-tafera-primary focus:outline-none"
                    />
                    <div className="mt-2.5 flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setRejectingUserId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        disabled={busyUserId === item.userId}
                        onClick={() => handleConfirmReject(item)}
                      >
                        Confirm Reject
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
