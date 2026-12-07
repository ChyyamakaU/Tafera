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
  if (status === 'verified') return 'bg-[#E1EFE6] text-[#14362B]'
  if (status === 'rejected') return 'bg-[#FDECE8] text-[#B83B1D]'
  return 'bg-[#FDF3DC] text-[#8A5A00]'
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
        <p className="inline-flex rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#14362B]">
          Trust &amp; Verification
        </p>
        <h1 className="mt-2 font-heading text-2xl font-bold text-[#14362B] sm:text-3xl">
          Identity Verifications
        </h1>
        <p className="mt-1 text-sm text-[#4A5550]">
          Review member NIN (last 4 digits) and selfie submissions before awarding the Verified
          Member badge and unlocking Group Trip organizing.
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
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[#E1EFE6] text-[#14362B]'
                  : 'border border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#14362B] hover:text-[#14362B]'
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
      ) : verifications.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-[#E8E4DA] bg-white px-6 py-14 text-center text-sm text-[#4A5550] shadow-sm">
          No member identity verifications found for this filter.
        </div>
      ) : (
        <ul className="space-y-4">
          {verifications.map((item) => {
            const isRejecting = rejectingUserId === item.userId
            return (
              <li
                key={item.userId}
                className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm"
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
                          className="h-24 w-24 rounded-2xl border border-[#E8E4DA] object-cover"
                        />
                      </a>
                    )}

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-heading text-lg font-bold text-[#14362B]">
                          {item.fullName || 'Tafera Member'}
                        </h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${badgeClass(item.status)}`}
                        >
                          {item.status}
                        </span>
                      </div>

                      <p className="text-xs text-[#4A5550]">
                        {item.email || 'No email'}
                        {item.username ? ` · @${item.username}` : ''}
                      </p>

                      <p className="text-xs font-semibold text-[#14362B]">
                        NIN (masked):{' '}
                        <span className="font-mono text-[#14362B]">
                          {item.maskedNin || 'Unavailable'}
                        </span>
                      </p>

                      {item.rejectionReason && (
                        <p className="pt-1 text-xs font-medium text-[#B83B1D]">
                          Rejection reason: {item.rejectionReason}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {item.status !== 'verified' && (
                      <Button
                        size="sm"
                        variant="accent"
                        className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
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
                        className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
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
                  <div className="mt-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4">
                    <label
                      htmlFor={`id-reject-reason-${item.userId}`}
                      className="mb-1.5 block text-xs font-semibold text-[#14362B]"
                    >
                      Rejection reason (shown to member)
                    </label>
                    <textarea
                      id={`id-reject-reason-${item.userId}`}
                      rows="2"
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                      placeholder="e.g., Selfie photo is blurry or face is not clearly visible."
                      className="w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
                    />
                    <div className="mt-2.5 flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                        onClick={() => setRejectingUserId(null)}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        variant="accent"
                        className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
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
