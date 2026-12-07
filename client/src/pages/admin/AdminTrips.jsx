import { useCallback, useEffect, useState } from 'react'
import { Button } from '../../components/common/Button'
import {
  deleteAdminGroupTrip,
  fetchAdminGroupTripDetail,
  fetchAdminGroupTrips,
  updateAdminGroupTripStatus,
} from '../../services/admin'
import { getErrorMessage } from '../../services/errors'

const inputClass =
  'mt-1 w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

export default function AdminTrips() {
  const [trips, setTrips] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState('')
  const [filters, setFilters] = useState({ search: '', status: '' })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  const [selectedTrip, setSelectedTrip] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [actionReason, setActionReason] = useState('')
  const [busyId, setBusyId] = useState(null)

  const loadTrips = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchAdminGroupTrips({
        page,
        limit: 15,
        search: filters.search,
        status: filters.status,
      })
      setTrips(result.trips || [])
      setPagination(result.pagination || null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [page, filters])

  useEffect(() => {
    loadTrips()
  }, [loadTrips])

  const openDetail = async (tripRow) => {
    setSelectedTrip(tripRow)
    setActionReason('')
    setDetailLoading(true)
    try {
      const detail = await fetchAdminGroupTripDetail(tripRow.id)
      setSelectedTrip(detail)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setDetailLoading(false)
    }
  }

  const handleStatusChange = async (trip, nextStatus) => {
    setBusyId(trip.id)
    setError(null)
    setNotice(null)
    try {
      const updated = await updateAdminGroupTripStatus(trip.id, {
        status: nextStatus,
        reason: actionReason.trim() || null,
      })
      setTrips((current) =>
        current.map((item) => (item.id === updated.id ? { ...item, status: updated.status } : item)),
      )
      setSelectedTrip((current) =>
        current?.id === updated.id ? { ...current, status: updated.status } : current,
      )
      setActionReason('')
      setNotice(`Updated “${trip.title}” status to ${nextStatus}.`)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteTrip = async (trip) => {
    if (!window.confirm(`Permanently remove group trip “${trip.title}”?`)) return
    setBusyId(trip.id)
    setError(null)
    setNotice(null)
    try {
      await deleteAdminGroupTrip(trip.id, actionReason.trim() || null)
      setTrips((current) => current.filter((item) => item.id !== trip.id))
      setSelectedTrip(null)
      setActionReason('')
      setNotice(`Deleted group trip “${trip.title}”.`)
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
          Group trip management
        </p>
        <h1 className="mt-2 font-heading text-2xl font-bold text-[#14362B] sm:text-3xl">
          Group Trips
        </h1>
        <p className="mt-1 text-sm text-[#4A5550]">
          Inspect group trips, organisers, participant rosters, and moderate reported itineraries.
        </p>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          setPage(1)
          setFilters((c) => ({ ...c, search: searchInput.trim() }))
        }}
        className="grid grid-cols-1 gap-3 rounded-2xl border border-[#E8E4DA] bg-white p-4 shadow-sm sm:grid-cols-[1.5fr_0.8fr_auto] sm:items-end"
      >
        <label className="text-xs font-semibold text-[#14362B]">
          Search group trips
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Trip title or description"
            className={inputClass}
          />
        </label>
        <label className="text-xs font-semibold text-[#14362B]">
          Status
          <select
            aria-label="Filter group trips by status"
            value={filters.status}
            onChange={(e) => {
              setPage(1)
              setFilters((c) => ({ ...c, status: e.target.value }))
            }}
            className={inputClass}
          >
            <option value="" className="bg-white text-[#14362B]">All statuses</option>
            <option value="published" className="bg-white text-[#14362B]">Published</option>
            <option value="draft" className="bg-white text-[#14362B]">Draft</option>
            <option value="cancelled" className="bg-white text-[#14362B]">Cancelled</option>
            <option value="completed" className="bg-white text-[#14362B]">Completed</option>
          </select>
        </label>
        <Button
          type="submit"
          variant="accent"
          className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
        >
          Search
        </Button>
      </form>

      {error && (
        <div role="alert" className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm text-[#14362B]">
          {notice}
        </div>
      )}

      <div className="overflow-x-auto rounded-3xl border border-[#E8E4DA] bg-white shadow-sm">
        {loading ? (
          <div className="space-y-2 p-5" aria-label="Loading group trips">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-14 animate-pulse rounded-xl bg-[#FAF8F3]" />
            ))}
          </div>
        ) : trips.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-[#4A5550]">
            No group trips match the current filters.
          </p>
        ) : (
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-[#E8E4DA] bg-[#FAF8F3] text-xs uppercase tracking-wider text-[#4A5550]">
              <tr>
                <th className="px-4 py-3 font-semibold">Trip</th>
                <th className="px-4 py-3 font-semibold">Organiser</th>
                <th className="px-4 py-3 font-semibold">Participants</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E4DA]">
              {trips.map((trip) => (
                <tr key={trip.id} className="hover:bg-[#FAF8F3]/70">
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#14362B]">{trip.title}</span>
                      {trip.openReportsCount > 0 && (
                        <span className="rounded-full bg-[#FDECE8] px-2.5 py-0.5 text-[10px] font-bold text-[#B83B1D]">
                          {trip.openReportsCount} report{trip.openReportsCount === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#4A5550]">
                      {trip.startDate} – {trip.endDate}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <p className="font-medium text-[#14362B]">
                      {trip.creator?.fullName || 'Unknown'}
                    </p>
                    <p className="text-[#4A5550]">{trip.creator?.email || ''}</p>
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#4A5550]">
                    {trip.participantCount ?? 0}
                    {trip.maxParticipants ? ` / ${trip.maxParticipants}` : ''} approved
                    {trip.pendingParticipantCount > 0
                      ? ` · ${trip.pendingParticipantCount} pending`
                      : ''}
                  </td>
                  <td className="px-4 py-3.5 text-xs">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 font-semibold capitalize ${
                        trip.status === 'published' || trip.status === 'completed'
                          ? 'bg-[#E1EFE6] text-[#14362B]'
                          : trip.status === 'cancelled'
                            ? 'bg-[#FDECE8] text-[#B83B1D]'
                            : 'bg-[#FDF3DC] text-[#8A5A00]'
                      }`}
                    >
                      {trip.status}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                      onClick={() => openDetail(trip)}
                    >
                      Inspect
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {pagination && pagination.totalPages > 1 && (
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            disabled={!pagination.hasPreviousPage}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs text-[#4A5550]">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            disabled={!pagination.hasNextPage}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* Group Trip Detail & Moderation Modal */}
      {selectedTrip && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/40 p-4 backdrop-blur-[2px]"
          onClick={() => setSelectedTrip(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-trip-modal-title"
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[#E8E4DA] bg-[#FAF8F3] px-6 py-4">
              <div>
                <h2 id="admin-trip-modal-title" className="font-heading text-lg font-bold text-[#14362B]">
                  {selectedTrip.title}
                </h2>
                <p className="text-xs text-[#4A5550]">
                  {selectedTrip.startDate} – {selectedTrip.endDate} · Status:{' '}
                  <span className="font-semibold capitalize text-[#14362B]">{selectedTrip.status}</span>
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                onClick={() => setSelectedTrip(null)}
              >
                Close
              </Button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {selectedTrip.description && (
                <p className="text-sm text-[#4A5550]">{selectedTrip.description}</p>
              )}

              <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4 text-xs">
                <p className="font-semibold text-[#14362B]">Organiser</p>
                <p className="mt-1 text-[#4A5550]">
                  {selectedTrip.creator?.fullName || 'Unknown'} · {selectedTrip.creator?.email || 'No email'} · Account:{' '}
                  <span className="capitalize">{selectedTrip.creator?.status || 'active'}</span>
                </p>
              </div>

              {detailLoading ? (
                <div className="h-24 animate-pulse rounded-2xl bg-[#FAF8F3]" />
              ) : (
                <>
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#4A5550]">
                      Participants ({selectedTrip.participants?.length || 0})
                    </h3>
                    {!selectedTrip.participants?.length ? (
                      <p className="rounded-2xl border border-dashed border-[#E8E4DA] bg-[#FAF8F3] p-3.5 text-xs text-[#4A5550]">
                        No participants registered for this trip.
                      </p>
                    ) : (
                      <ul className="divide-y divide-[#E8E4DA] rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]">
                        {selectedTrip.participants.map((p) => (
                          <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                            <div>
                              <p className="font-semibold text-[#14362B]">{p.user?.fullName || 'Traveller'}</p>
                              <p className="text-[#4A5550]">{p.user?.email || ''}</p>
                            </div>
                            <span className="rounded-full bg-[#E1EFE6] px-2.5 py-0.5 font-semibold capitalize text-[#14362B]">
                              {p.status}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {selectedTrip.reports?.length > 0 && (
                    <div>
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#4A5550]">
                        Associated Reports ({selectedTrip.reports.length})
                      </h3>
                      <ul className="space-y-2">
                        {selectedTrip.reports.map((rep) => (
                          <li
                            key={rep.id}
                            className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-xs text-[#B83B1D]"
                          >
                            <span className="font-semibold capitalize">{rep.reason}</span> ·{' '}
                            <span className="capitalize">{rep.status.replace('_', ' ')}</span>
                            {rep.description ? ` — “${rep.description}”` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}

              <label className="block text-xs font-semibold text-[#14362B]">
                Moderation reason (optional, saved to audit log)
                <input
                  type="text"
                  maxLength="500"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Reason for unpublishing, cancelling, or removing this trip"
                  className={inputClass}
                />
              </label>

              <div className="flex flex-wrap gap-2 pt-1">
                {selectedTrip.status !== 'published' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="accent"
                    className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                    disabled={busyId === selectedTrip.id}
                    onClick={() => handleStatusChange(selectedTrip, 'published')}
                  >
                    Publish trip
                  </Button>
                )}
                {selectedTrip.status === 'published' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                    disabled={busyId === selectedTrip.id}
                    onClick={() => handleStatusChange(selectedTrip, 'draft')}
                  >
                    Unpublish to draft
                  </Button>
                )}
                {selectedTrip.status !== 'cancelled' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                    disabled={busyId === selectedTrip.id}
                    onClick={() => handleStatusChange(selectedTrip, 'cancelled')}
                  >
                    Cancel trip
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                  disabled={busyId === selectedTrip.id}
                  onClick={() => handleDeleteTrip(selectedTrip)}
                >
                  Delete trip
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
