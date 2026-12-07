import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import TripForm from '../components/trips/TripForm'
import { useAuth } from '../contexts/AuthContext'
import { getErrorMessage } from '../services/errors'
import { formatTripBudget } from '../utils/tripFormatting'
import {
  confirmTripParticipant,
  createGroupTrip,
  deleteTrip,
  fetchMyGroupTrips,
  moderateTripParticipant,
  updateTrip,
} from '../services/trips'

const STATUS_TABS = [
  { id: 'all', label: 'All' },
  { id: 'published', label: 'Published' },
  { id: 'draft', label: 'Draft' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'completed', label: 'Completed' },
]

const statusBadgeClass = (status) => {
  if (status === 'published' || status === 'completed') return 'bg-[#E1EFE6] text-[#14362B]'
  if (status === 'cancelled') return 'bg-[#FDECE8] text-[#B83B1D]'
  return 'border border-[#E8E4DA] bg-[#FAF8F3] text-[#4A5550]'
}

const participantInitial = (user) =>
  (user?.fullName || user?.username || 'T').slice(0, 1).toUpperCase()

export default function MyGroupTrips() {
  const { user, isAuthenticated, isEmailVerified, isLoading: authLoading } = useAuth()
  const [trips, setTrips] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const [statusFilter, setStatusFilter] = useState('all')

  const [showCreate, setShowCreate] = useState(false)
  const [editingTripId, setEditingTripId] = useState(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState(null)

  const canOrganise = isAuthenticated && isEmailVerified
  const isIdentityVerified = Boolean(user?.isIdentityVerified)
  const canCreateGroupTrips = canOrganise && isIdentityVerified

  const loadMyGroupTrips = useCallback(async () => {
    if (!canOrganise) {
      setTrips([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const result = await fetchMyGroupTrips({ page: 1, limit: 50 })
      setTrips(result.trips || [])
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [canOrganise])

  useEffect(() => {
    if (!authLoading) loadMyGroupTrips()
  }, [authLoading, loadMyGroupTrips])

  const filteredTrips = useMemo(() => {
    if (statusFilter === 'all') return trips
    return trips.filter((trip) => trip.status === statusFilter)
  }, [trips, statusFilter])

  const totalPendingRequests = useMemo(
    () => trips.reduce((sum, trip) => sum + (trip.pendingRequestCount || 0), 0),
    [trips],
  )

  const handleCreate = async (input) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const created = await createGroupTrip(input)
      setShowCreate(false)
      setNotice({
        text: `"${created.title}" has been created${created.status === 'published' ? ' and published to Group Trips' : ''}.`,
        tripId: created.id,
      })
      await loadMyGroupTrips()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = async (tripId, input) => {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      await updateTrip(tripId, input)
      setEditingTripId(null)
      setNotice({ text: 'Group trip details updated.', tripId })
      await loadMyGroupTrips()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const handleCancelTrip = async (trip) => {
    if (!window.confirm(`Cancel "${trip.title}"? Members will no longer be able to join.`)) {
      return
    }
    setBusyId(trip.id)
    setError(null)
    setNotice(null)
    try {
      await updateTrip(trip.id, { status: 'cancelled' })
      setNotice({ text: `"${trip.title}" has been cancelled.` })
      await loadMyGroupTrips()
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteTrip = async (trip) => {
    if (!window.confirm(`Delete "${trip.title}" permanently?`)) return
    setBusyId(trip.id)
    setError(null)
    setNotice(null)
    try {
      await deleteTrip(trip.id)
      setTrips((current) => current.filter((item) => item.id !== trip.id))
      if (editingTripId === trip.id) setEditingTripId(null)
      setNotice({ text: `"${trip.title}" has been deleted.` })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const handleModerate = async (tripId, participantId, status) => {
    setBusyId(participantId)
    setError(null)
    setNotice(null)
    try {
      await moderateTripParticipant(tripId, participantId, status)
      await loadMyGroupTrips()
      setNotice({
        text:
          status === 'approved'
            ? 'Join request approved.'
            : status === 'rejected'
              ? 'Join request declined.'
              : 'Participant removed from trip.',
      })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  const handleToggleConfirm = async (tripId, participant) => {
    setBusyId(participant.id)
    setError(null)
    setNotice(null)
    try {
      const nextConfirmed = !participant.isConfirmed
      await confirmTripParticipant(tripId, participant.id, nextConfirmed)
      await loadMyGroupTrips()
      setNotice({
        text: nextConfirmed
          ? 'Participant seat marked as confirmed.'
          : 'Participant seat confirmation removed.',
      })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusyId(null)
    }
  }

  if (authLoading || loading) {
    return (
      <main className="min-h-svh bg-[#FAF8F3] py-12">
        <div className="app-container">
          <div
            className="h-44 animate-pulse rounded-3xl border border-[#E8E4DA] bg-white shadow-sm"
            aria-label="Loading your group trips"
          />
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-svh bg-[#FAF8F3] py-12 sm:py-16">
      <div className="app-container">
        <header className="mb-10 flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-2xl">
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Organizer dashboard
            </p>
            <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl lg:text-5xl">
              My Group Trips
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Organise group journeys across Nigeria, review member join requests, and
              manage your participants in one place.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/group-travel">
              <Button
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                Browse community Group Trips
              </Button>
            </Link>
            {canCreateGroupTrips ? (
              <Button
                variant={showCreate ? 'outline' : 'accent'}
                className={
                  showCreate
                    ? 'border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                    : 'bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]'
                }
                onClick={() => setShowCreate((open) => !open)}
              >
                {showCreate ? 'Close form' : '+ Organise a group trip'}
              </Button>
            ) : canOrganise ? (
              <Link to="/settings#verification">
                <Button
                  variant="accent"
                  className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Verify Identity to Organise
                </Button>
              </Link>
            ) : null}
          </div>
        </header>

        {canOrganise && !isIdentityVerified && (
          <section
            aria-label="Identity verification required for group trips"
            className="mb-8 rounded-3xl border border-[#E8C97A] bg-[#FDF3DC]/70 p-6 shadow-sm sm:p-7"
          >
            <p className="inline-flex items-center rounded-full bg-[#FDF3DC] px-3 py-1 font-nav text-xs font-semibold uppercase tracking-widest text-[#8A5A00]">
              NIN &amp; Selfie Verification Required
            </p>
            <h2 className="mt-3 font-heading text-xl font-semibold text-[#14362B]">
              Complete NIN + Selfie verification to organize Group Trips
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5550]">
              To keep community group trips safe for every traveller, only NIN and selfie
              verified members can publish and host multi-person group trips. Personal trips
              remain unlocked for all email-verified members.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link to="/settings#verification">
                <Button
                  size="sm"
                  variant="accent"
                  className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Complete NIN &amp; Selfie Verification
                </Button>
              </Link>
              <Link to="/trips">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Plan a Personal Trip
                </Button>
              </Link>
            </div>
          </section>
        )}

        {notice && (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] p-4 text-sm text-[#14362B]"
          >
            <span>{notice.text}</span>
            {notice.tripId && (
              <Link
                to={`/trips/${notice.tripId}`}
                className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
              >
                Open itinerary →
              </Link>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] p-4 text-sm text-[#B83B1D]"
          >
            <span>{error}</span>
            <button
              type="button"
              className="font-semibold text-[#14362B] underline hover:text-[#F26744]"
              onClick={loadMyGroupTrips}
            >
              Retry
            </button>
          </div>
        )}

        {showCreate && canCreateGroupTrips && (
          <section
            aria-label="Organise a group trip"
            className="mx-auto mb-10 max-w-2xl rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8"
          >
            <div className="mb-6 border-b border-[#E8E4DA] pb-4">
              <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 font-nav text-[11px] font-semibold uppercase tracking-widest text-[#14362B]">
                New group trip
              </span>
              <h2 className="mt-3 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
                Organise a group trip
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4A5550]">
                Plan a trip to places like Obudu Mountain Resort, Yankari Game Reserve, or
                Erin Ijesha Waterfalls. Published trips appear on the community Group Trips page.
              </p>
            </div>
            <TripForm
              tripType="group"
              submitLabel="Publish group trip"
              busyLabel="Creating..."
              busy={saving}
              onSubmit={handleCreate}
              onCancel={() => setShowCreate(false)}
            />
          </section>
        )}

        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-white p-3 shadow-sm">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter trips by status">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-[#14362B] text-white shadow-sm'
                    : 'bg-[#FAF8F3] text-[#4A5550] hover:bg-[#E1EFE6] hover:text-[#14362B]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {totalPendingRequests > 0 && (
            <span className="inline-flex items-center rounded-full bg-[#FDF3DC] px-3.5 py-1 text-xs font-semibold text-[#8A5A00]">
              {totalPendingRequests} pending join {totalPendingRequests === 1 ? 'request' : 'requests'}
            </span>
          )}
        </div>

        {filteredTrips.length === 0 ? (
          <section className="mx-auto max-w-2xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-16 text-center shadow-sm">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              {trips.length === 0
                ? 'You haven’t organised a group trip yet'
                : `No ${statusFilter} group trips`}
            </h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#4A5550]">
              {trips.length === 0
                ? 'Create your first community getaway — such as Obudu Mountain Resort, Yankari Game Reserve, or Erin Ijesha Waterfalls — and review join requests here.'
                : 'Switch filter tabs to view your other group trips.'}
            </p>
            {trips.length === 0 && canCreateGroupTrips && (
              <Button
                variant="accent"
                className="mt-6 bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
                onClick={() => setShowCreate(true)}
              >
                + Organise a group trip
              </Button>
            )}
          </section>
        ) : (
          <ul className="space-y-6">
            {filteredTrips.map((trip) => {
              const participants = trip.participants || []
              const pending = participants.filter((p) => p.status === 'pending')
              const approved = participants.filter((p) => p.status === 'approved')
              const isEditing = editingTripId === trip.id
              const compactBudget = formatTripBudget(
                trip.estimatedBudget,
                trip.budgetCurrency,
                { compact: true },
              )

              return (
                <li
                  key={trip.id}
                  className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-7"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-heading text-xl font-semibold tracking-tight text-[#14362B] sm:text-2xl">
                          <Link
                            to={`/trips/${trip.id}`}
                            className="text-[#14362B] transition-colors hover:text-[#F26744]"
                          >
                            {trip.title}
                          </Link>
                        </h2>
                        <span
                          className={`rounded-full px-3 py-0.5 text-xs font-semibold capitalize ${statusBadgeClass(trip.status)}`}
                        >
                          {trip.status}
                        </span>
                        {compactBudget && (
                          <span className="rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold text-[#14362B]">
                            {compactBudget}
                          </span>
                        )}
                        {pending.length > 0 && (
                          <span className="rounded-full bg-[#FDF3DC] px-3 py-0.5 text-xs font-semibold text-[#8A5A00]">
                            {pending.length} pending {pending.length === 1 ? 'request' : 'requests'}
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-sm text-[#4A5550]">
                        {trip.startDate} – {trip.endDate} ·{' '}
                        {trip.maxParticipants === null
                          ? `${approved.length} going · Unlimited spots`
                          : `${approved.length}/${trip.maxParticipants} spots filled (${trip.spotsRemaining ?? 0} remaining)`}
                      </p>

                      {trip.description && (
                        <p className="mt-3 text-sm leading-relaxed text-[#4A5550]">{trip.description}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/trips/${trip.id}`}>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                        >
                          Manage itinerary
                        </Button>
                      </Link>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                        onClick={() => setEditingTripId(isEditing ? null : trip.id)}
                      >
                        {isEditing ? 'Close edit' : 'Edit trip'}
                      </Button>
                      {(trip.status === 'published' || trip.status === 'draft') && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-[#8A5A00] hover:bg-[#FDF3DC] hover:text-[#8A5A00]"
                          disabled={busyId === trip.id}
                          onClick={() => handleCancelTrip(trip)}
                        >
                          Cancel trip
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                        disabled={busyId === trip.id}
                        onClick={() => handleDeleteTrip(trip)}
                      >
                        Delete trip
                      </Button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mx-auto mt-6 max-w-2xl rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5 sm:p-6">
                      <h3 className="mb-4 font-heading text-lg font-semibold text-[#14362B]">
                        Edit group trip
                      </h3>
                      <TripForm
                        initialValues={trip}
                        tripType="group"
                        submitLabel="Save changes"
                        busyLabel="Saving..."
                        busy={saving}
                        onSubmit={(values) => handleEdit(trip.id, values)}
                        onCancel={() => setEditingTripId(null)}
                      />
                    </div>
                  )}

                  <div className="mt-6 grid grid-cols-1 gap-5 border-t border-[#E8E4DA] pt-6 lg:grid-cols-2">
                    <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4 sm:p-5">
                      <h3 className="mb-3 text-sm font-semibold text-[#14362B]">
                        Pending join requests ({pending.length})
                      </h3>
                      {pending.length === 0 ? (
                        <p className="rounded-xl border border-[#E8E4DA] bg-white px-4 py-3 text-xs text-[#4A5550]">
                          No pending requests right now.
                        </p>
                      ) : (
                        <ul className="space-y-2.5">
                          {pending.map((item) => (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E4DA] bg-white px-4 py-3"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                {item.user?.profileImage ? (
                                  <img
                                    src={item.user.profileImage}
                                    alt={item.user.fullName || 'Traveller'}
                                    className="h-8 w-8 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                                  />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
                                  >
                                    {participantInitial(item.user)}
                                  </span>
                                )}
                                {item.user?.id ? (
                                  <Link
                                    to={`/users/${item.user.id}`}
                                    className="truncate text-sm font-semibold text-[#14362B] hover:text-[#F26744]"
                                  >
                                    {item.user.fullName || 'Tafera traveller'}
                                  </Link>
                                ) : (
                                  <span className="truncate text-sm font-semibold text-[#14362B]">
                                    {item.user?.fullName || 'Tafera traveller'}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="accent"
                                  className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                                  disabled={busyId === item.id}
                                  onClick={() => handleModerate(trip.id, item.id, 'approved')}
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                                  disabled={busyId === item.id}
                                  onClick={() => handleModerate(trip.id, item.id, 'rejected')}
                                >
                                  Decline
                                </Button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4 sm:p-5">
                      <h3 className="mb-3 text-sm font-semibold text-[#14362B]">
                        Confirmed participants ({approved.length})
                      </h3>
                      {approved.length === 0 ? (
                        <p className="rounded-xl border border-[#E8E4DA] bg-white px-4 py-3 text-xs text-[#4A5550]">
                          No confirmed participants yet.
                        </p>
                      ) : (
                        <ul className="space-y-2.5">
                          {approved.map((item) => (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8E4DA] bg-white px-4 py-3"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                {item.user?.profileImage ? (
                                  <img
                                    src={item.user.profileImage}
                                    alt={item.user.fullName || 'Participant'}
                                    className="h-8 w-8 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                                  />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
                                  >
                                    {participantInitial(item.user)}
                                  </span>
                                )}
                                <div className="min-w-0">
                                  <span className="block truncate text-sm font-semibold text-[#14362B]">
                                    {item.user?.fullName || 'Tafera traveller'}
                                  </span>
                                  <span
                                    className={`mt-1 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                      item.isConfirmed
                                        ? 'bg-[#E1EFE6] text-[#14362B]'
                                        : 'bg-[#FDF3DC] text-[#8A5A00]'
                                    }`}
                                  >
                                    {item.isConfirmed ? 'Confirmed' : 'Awaiting confirmation'}
                                  </span>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => handleToggleConfirm(trip.id, item)}
                                  className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
                                    item.isConfirmed
                                      ? 'border border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                                      : 'bg-[#14362B] text-[#FAF8F3] shadow-sm hover:bg-[#1E4D3E]'
                                  }`}
                                >
                                  {item.isConfirmed ? 'Unconfirm' : 'Mark confirmed'}
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => handleModerate(trip.id, item.id, 'cancelled')}
                                  className="rounded-full px-2.5 py-1 text-xs font-semibold text-[#B83B1D] transition-colors hover:bg-[#FDECE8] disabled:opacity-50"
                                >
                                  Remove
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </main>
  )
}
