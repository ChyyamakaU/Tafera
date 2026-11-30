import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import { fetchAdminTourGuides, verifyAdminTourGuide } from '../../services/admin'
import { getErrorMessage } from '../../services/errors'

const STATUS_TABS = [
  { id: 'pending', label: 'Pending' },
  { id: 'verified', label: 'Verified' },
  { id: 'rejected', label: 'Rejected' },
  { id: '', label: 'All' },
]

const badgeClass = (status) => {
  if (status === 'verified') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  if (status === 'rejected') return 'bg-red-500/15 text-red-700 dark:text-red-300'
  return 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
}

export default function AdminTourGuides() {
  const [applications, setApplications] = useState([])
  const [statusFilter, setStatusFilter] = useState('pending')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const [rejectingId, setRejectingId] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')

  const loadApplications = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchAdminTourGuides({
        page: 1,
        limit: 30,
        status: statusFilter,
        search,
      })
      setApplications(result.applications || [])
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [statusFilter, search])

  useEffect(() => {
    loadApplications()
  }, [loadApplications])

  const handleApprove = async (application) => {
    setBusyId(application.id)
    setError(null)
    setNotice(null)
    try {
      await verifyAdminTourGuide(application.id, { status: 'verified' })
      setNotice(`Approved ${application.user?.fullName || 'applicant'} as a verified tour guide.`)
      await loadApplications()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const handleConfirmReject = async (application) => {
    setBusyId(application.id)
    setError(null)
    setNotice(null)
    try {
      await verifyAdminTourGuide(application.id, {
        status: 'rejected',
        rejectionReason: rejectionReason.trim() || null,
      })
      setRejectingId(null)
      setRejectionReason('')
      setNotice(`Rejected ${application.user?.fullName || 'applicant'}'s application.`)
      await loadApplications()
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
          <h1 className="font-heading text-2xl font-bold text-tafera-text">
            Tour Guide Verification
          </h1>
          <p className="mt-1 text-sm text-tafera-text-muted">
            Review applicant profiles, masked NIN confirmation, and selfie photos before approving
            tour guides.
          </p>
        </div>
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
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter applications by status">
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
            placeholder="Search applicant or state..."
            aria-label="Search applications"
            className="rounded-lg border border-tafera-border bg-tafera-card px-3 py-1.5 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none"
          />
          <Button size="sm" type="submit" variant="outline">
            Search
          </Button>
        </form>
      </div>

      {loading ? (
        <div className="h-44 animate-pulse rounded-2xl border border-tafera-border bg-tafera-surface" />
      ) : applications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-14 text-center text-sm text-tafera-text-muted">
          No tour guide applications found for this filter.
        </div>
      ) : (
        <ul className="space-y-4">
          {applications.map((app) => {
            const isRejecting = rejectingId === app.id
            return (
              <li
                key={app.id}
                className="rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft"
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    {app.selfieImageUrl && (
                      <a
                        href={app.selfieImageUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0"
                        title="Open verification selfie"
                      >
                        <img
                          src={app.selfieImageUrl}
                          alt={`${app.user?.fullName || 'Applicant'} verification selfie`}
                          className="h-28 w-28 rounded-xl border border-tafera-border object-cover"
                        />
                      </a>
                    )}

                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-heading text-lg font-bold text-tafera-text">
                          {app.user?.fullName || 'Applicant'}
                        </h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${badgeClass(app.verificationStatus)}`}
                        >
                          {app.verificationStatus}
                        </span>
                      </div>

                      <p className="text-xs text-tafera-text-muted">
                        {app.user?.email || 'No email'} · {app.city}, {app.state}
                      </p>

                      <p className="text-xs font-semibold text-tafera-text">
                        NIN (masked):{' '}
                        <span className="font-mono text-tafera-primary">
                          {app.maskedNin || 'Unavailable'}
                        </span>
                        {app.dailyRate ? ` · ₦${Number(app.dailyRate).toLocaleString('en-NG')}/day` : ''}
                      </p>

                      <p className="text-sm text-tafera-text-muted">{app.bio}</p>

                      {app.specialties?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {app.specialties.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-tafera-primary/10 px-2 py-0.5 text-xs font-medium text-tafera-primary"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {app.rejectionReason && (
                        <p className="pt-1 text-xs text-red-600 dark:text-red-400">
                          Rejection reason: {app.rejectionReason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {app.verificationStatus !== 'verified' && (
                      <Button
                        size="sm"
                        disabled={busyId === app.id}
                        onClick={() => handleApprove(app)}
                      >
                        Approve
                      </Button>
                    )}
                    {app.verificationStatus !== 'rejected' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busyId === app.id}
                        onClick={() => {
                          setRejectingId(isRejecting ? null : app.id)
                          setRejectionReason(app.rejectionReason || '')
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
                      htmlFor={`reject-reason-${app.id}`}
                      className="mb-1 block text-xs font-semibold text-tafera-text"
                    >
                      Rejection reason (shown to applicant)
                    </label>
                    <textarea
                      id={`reject-reason-${app.id}`}
                      rows="2"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="e.g., Selfie photo is blurry. Please upload a clear well-lit selfie."
                      className="w-full rounded-lg border border-tafera-border bg-tafera-card px-3 py-2 text-sm text-tafera-text focus:border-tafera-primary focus:outline-none"
                    />
                    <div className="mt-2.5 flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setRejectingId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        disabled={busyId === app.id}
                        onClick={() => handleConfirmReject(app)}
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
