import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../components/common/Button'
import TripForm from '../components/trips/TripForm'
import { useAuth } from '../contexts/AuthContext'
import { getErrorMessage } from '../services/errors'
import {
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
  if (status === 'published') return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
  if (status === 'cancelled') return 'bg-red-500/15 text-red-700 dark:text-red-300'
  if (status === 'completed') return 'bg-tafera-primary/15 text-tafera-primary'
  return 'border border-tafera-border bg-tafera-bg text-tafera-text-muted'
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

  if (authLoading || loading) {
    return (
      <main className="app-container py-10">
        <div
          className="h-40 animate-pulse rounded-xl border border-tafera-border bg-tafera-surface"
          aria-label="Loading your group trips"
        />
      </main>
    )
  }

  return (
    <main className="bg-tafera-bg py-8 sm:py-12">
      <div className="app-container">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
              Organizer dashboard
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-tafera-text sm:text-4xl">
              My Group Trips
            </h1>
            <p className="mt-2 text-sm text-tafera-text-muted sm:text-base">
              Organise group journeys across Nigeria, review member join requests, and
              manage your participants in one place.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to="/group-travel">
              <Button variant="outline">Browse community Group Trips</Button>
            </Link>
            {canCreateGroupTrips ? (
              <Button onClick={() => setShowCreate((open) => !open)}>
                {showCreate ? 'Close form' : '+ Organise a group trip'}
              </Button>
            ) : canOrganise ? (
              <Link to="/profile#identity-verification">
                <Button>Verify Identity to Organise</Button>
              </Link>
            ) : null}
          </div>
        </header>

        {canOrganise && !isIdentityVerified && (
          <section
            aria-label="Identity verification required for group trips"
            className="mb-8 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5 shadow-soft sm:p-6"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-amber-700 dark:text-amber-300">
              NIN &amp; Selfie Verification Required
            </p>
            <h2 className="mt-1 font-heading text-lg font-bold text-tafera-text">
              Complete NIN + Selfie verification to organize Group Trips
            </h2>
            <p className="mt-1.5 text-sm text-tafera-text-muted">
              To keep community group trips safe for every traveller, only NIN and selfie
              verified members can publish and host multi-person group trips. Personal trips
              remain unlocked for all email-verified members.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link to="/profile#identity-verification">
                <Button size="sm">Complete NIN &amp; Selfie Verification</Button>
              </Link>
              <Link to="/trips">
                <Button size="sm" variant="outline">
                  Plan a Personal Trip
                </Button>
              </Link>
            </div>
          </section>
        )}

        {notice && (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-tafera-text"
          >
            <span>{notice.text}</span>
            {notice.tripId && (
              <Link
                to={`/trips/${notice.tripId}`}
                className="font-semibold text-tafera-primary hover:underline"
              >
                Open itinerary →
              </Link>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-tafera-text"
          >
            <span>{error}</span>
            <button
              type="button"
              className="font-semibold text-tafera-primary underline"
              onClick={loadMyGroupTrips}
            >
              Retry
            </button>
          </div>
        )}

        {showCreate && canCreateGroupTrips && (
          <section
            aria-label="Organise a group trip"
            className="mx-auto mb-10 max-w-2xl rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft sm:p-7"
          >
            <h2 className="mb-1 font-heading text-xl font-bold text-tafera-text">
              Organise a group trip
            </h2>
            <p className="mb-5 text-sm text-tafera-text-muted">
              Plan a trip to places like Obudu Mountain Resort, Yankari Game Reserve, or
              Erin Ijesha Waterfalls. Published trips appear on the community Group Trips page.
            </p>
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

        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter trips by status">
            {STATUS_TABS.map((tab) => (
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
          {totalPendingRequests > 0 && (
            <span className="inline-flex items-center rounded-full bg-tafera-accent/15 px-3 py-1 text-xs font-semibold text-tafera-accent">
              {totalPendingRequests} pending join {totalPendingRequests === 1 ? 'request' : 'requests'}
            </span>
          )}
        </div>

        {filteredTrips.length === 0 ? (
          <section className="rounded-2xl border border-dashed border-tafera-border bg-tafera-surface px-6 py-16 text-center">
            <h2 className="font-heading text-xl font-bold text-tafera-text">
              {trips.length === 0
                ? 'You haven’t organised a group trip yet'
                : `No ${statusFilter} group trips`}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-tafera-text-muted">
              {trips.length === 0
                ? 'Create your first community getaway — such as Obudu Mountain Resort, Yankari Game Reserve, or Erin Ijesha Waterfalls — and review join requests here.'
                : 'Switch filter tabs to view your other group trips.'}
            </p>
            {trips.length === 0 && canCreateGroupTrips && (
              <Button className="mt-6" onClick={() => setShowCreate(true)}>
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

              return (
                <li
                  key={trip.id}
                  className="rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-heading text-xl font-bold text-tafera-text">
                          <Link
                            to={`/trips/${trip.id}`}
                            className="hover:text-tafera-primary hover:underline"
                          >
                            {trip.title}
                          </Link>
                        </h2>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusBadgeClass(trip.status)}`}
                        >
                          {trip.status}
                        </span>
                        {pending.length > 0 && (
                          <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                            {pending.length} pending {pending.length === 1 ? 'request' : 'requests'}
                          </span>
                        )}
                      </div>

                      <p className="mt-1.5 text-sm text-tafera-text-muted">
                        {trip.startDate} – {trip.endDate} ·{' '}
                        {trip.maxParticipants === null
                          ? `${approved.length} going · Unlimited spots`
                          : `${approved.length}/${trip.maxParticipants} spots filled (${trip.spotsRemaining ?? 0} remaining)`}
                      </p>

                      {trip.description && (
                        <p className="mt-2 text-sm text-tafera-text">{trip.description}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/trips/${trip.id}`}>
                        <Button size="sm" variant="outline">Manage itinerary</Button>
                      </Link>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingTripId(isEditing ? null : trip.id)}
                      >
                        {isEditing ? 'Close edit' : 'Edit trip'}
                      </Button>
                      {(trip.status === 'published' || trip.status === 'draft') && (
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busyId === trip.id}
                          onClick={() => handleCancelTrip(trip)}
                        >
                          Cancel trip
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busyId === trip.id}
                        onClick={() => handleDeleteTrip(trip)}
                      >
                        Delete trip
                      </Button>
                    </div>
                  </div>

                  {isEditing && (
                    <div className="mx-auto mt-5 max-w-2xl rounded-xl border border-tafera-border bg-tafera-bg p-4 sm:p-5">
                      <h3 className="mb-3 font-heading text-base font-bold text-tafera-text">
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

                  <div className="mt-5 grid grid-cols-1 gap-4 border-t border-tafera-border pt-5 lg:grid-cols-2">
                    <div>
                      <h3 className="mb-2.5 text-sm font-semibold text-tafera-text">
                        Pending join requests ({pending.length})
                      </h3>
                      {pending.length === 0 ? (
                        <p className="rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-3 text-xs text-tafera-text-muted">
                          No pending requests right now.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {pending.map((item) => (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                {item.user?.profileImage ? (
                                  <img
                                    src={item.user.profileImage}
                                    alt={item.user.fullName || 'Traveller'}
                                    className="h-7 w-7 rounded-full border border-tafera-border object-cover"
                                  />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="flex h-7 w-7 items-center justify-center rounded-full bg-tafera-primary/10 text-xs font-bold text-tafera-primary"
                                  >
                                    {participantInitial(item.user)}
                                  </span>
                                )}
                                {item.user?.id ? (
                                  <Link
                                    to={`/users/${item.user.id}`}
                                    className="truncate text-sm font-medium text-tafera-text hover:text-tafera-primary"
                                  >
                                    {item.user.fullName || 'Tafera traveller'}
                                  </Link>
                                ) : (
                                  <span className="truncate text-sm font-medium text-tafera-text">
                                    {item.user?.fullName || 'Tafera traveller'}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  disabled={busyId === item.id}
                                  onClick={() => handleModerate(trip.id, item.id, 'approved')}
                                >
                                  Approve
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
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

                    <div>
                      <h3 className="mb-2.5 text-sm font-semibold text-tafera-text">
                        Confirmed participants ({approved.length})
                      </h3>
                      {approved.length === 0 ? (
                        <p className="rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-3 text-xs text-tafera-text-muted">
                          No confirmed participants yet.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {approved.map((item) => (
                            <li
                              key={item.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                {item.user?.profileImage ? (
                                  <img
                                    src={item.user.profileImage}
                                    alt={item.user.fullName || 'Participant'}
                                    className="h-7 w-7 rounded-full border border-tafera-border object-cover"
                                  />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="flex h-7 w-7 items-center justify-center rounded-full bg-tafera-primary/10 text-xs font-bold text-tafera-primary"
                                  >
                                    {participantInitial(item.user)}
                                  </span>
                                )}
                                <span className="truncate text-sm font-medium text-tafera-text">
                                  {item.user?.fullName || 'Tafera traveller'}
                                </span>
                              </div>
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => handleModerate(trip.id, item.id, 'cancelled')}
                                className="text-xs font-semibold text-red-500 hover:underline disabled:opacity-50"
                              >
                                Remove
                              </button>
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
