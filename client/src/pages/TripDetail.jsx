import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import ShareButton from '../components/common/ShareButton'
import WishlistButton from '../components/common/WishlistButton'
import TripForm from '../components/trips/TripForm'
import { useAuth } from '../contexts/AuthContext'
import { useDocumentMeta } from '../hooks/useDocumentMeta'
import { setPendingAction } from '../services/auth'
import { fetchDestinations } from '../services/destinations'
import { NIGERIAN_STATES } from '../constants/nigeriaStates'
import { getErrorMessage } from '../services/errors'
import {
  buildTripShareSummary,
  buildTripShareText,
  resolveCanonicalShareUrl,
} from '../utils/shareLinks'
import {
  buildGoogleMapsUrl,
  buildMeetingPointMapsUrl,
} from '../utils/googleMaps'
import {
  formatTripBudget,
  getInclusionLabel,
} from '../utils/tripFormatting'
import {
  addTripActivity,
  addTripStop,
  confirmTripParticipant,
  deleteTrip,
  deleteTripActivity,
  deleteTripStop,
  fetchMyParticipation,
  fetchTrip,
  fetchTripParticipants,
  leaveTrip,
  moderateTripParticipant,
  reorderTripStops,
  requestToJoinTrip,
  updateTrip,
  updateTripActivity,
  updateTripStop,
} from '../services/trips'

const fieldClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

const participantStatusPillClass = (status) => {
  if (status === 'approved') return 'bg-[#E1EFE6] text-[#14362B]'
  if (status === 'pending') return 'bg-[#FDF3DC] text-[#8A5A00]'
  return 'bg-[#FDECE8] text-[#B83B1D]'
}

const tripStatusPillClass = (status) => {
  if (status === 'published' || status === 'completed') return 'bg-[#E1EFE6] text-[#14362B]'
  if (status === 'cancelled') return 'bg-[#FDECE8] text-[#B83B1D]'
  return 'bg-[#FDF3DC] text-[#8A5A00]'
}

function CalendarIcon({ className = 'h-4 w-4' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="18" height="18" rx="2.5" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  )
}

function LockIcon({ className = 'h-5 w-5' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 1 1 8 0v4" />
    </svg>
  )
}

function MapPinIcon({ className = 'h-4 w-4' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" />
      <circle cx="12" cy="11" r="2.2" />
    </svg>
  )
}

function ChatBubbleIcon({ className = 'h-4 w-4' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.5-5A8.5 8.5 0 1 1 21 11.5z" />
    </svg>
  )
}

const formatActivityDay = (dateStr, tripStartDate) => {
  if (!dateStr) return 'Unscheduled'
  const parsed = new Date(`${dateStr}T00:00:00Z`)
  const formatted = Number.isNaN(parsed.getTime())
    ? dateStr
    : new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(parsed)

  if (tripStartDate) {
    const start = new Date(`${tripStartDate}T00:00:00Z`)
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(parsed.getTime())) {
      const dayNumber = Math.round((parsed.getTime() - start.getTime()) / 86_400_000) + 1
      if (dayNumber >= 1) {
        return `Day ${dayNumber} · ${formatted}`
      }
    }
  }

  return formatted
}

const formatTimeRange = (startTime, endTime) => {
  if (startTime && endTime) return `${startTime} – ${endTime}`
  if (startTime) return startTime
  if (endTime) return `Until ${endTime}`
  return 'Anytime'
}

const validateActivityForm = (values, trip) => {
  if (!values.title.trim()) return 'Activity title is required.'
  if (!values.activityDate) return 'Activity date is required.'
  if (
    trip?.startDate &&
    trip?.endDate &&
    (values.activityDate < trip.startDate || values.activityDate > trip.endDate)
  ) {
    return `Activity date must be between ${trip.startDate} and ${trip.endDate}.`
  }
  if (values.startTime && values.endTime && values.endTime <= values.startTime) {
    return 'End time must be later than the start time.'
  }
  return null
}

function ActivityForm({
  trip,
  stops,
  initialValues,
  submitLabel,
  busy,
  onSubmit,
  onCancel,
}) {
  const [title, setTitle] = useState(initialValues?.title || '')
  const [activityDate, setActivityDate] = useState(
    initialValues?.activityDate || trip.startDate || '',
  )
  const [startTime, setStartTime] = useState(initialValues?.startTime || '')
  const [endTime, setEndTime] = useState(initialValues?.endTime || '')
  const [location, setLocation] = useState(initialValues?.location || '')
  const [tripDestinationId, setTripDestinationId] = useState(
    initialValues?.tripDestinationId || '',
  )
  const [description, setDescription] = useState(initialValues?.description || '')
  const [validationError, setValidationError] = useState(null)

  const handleSubmit = async (event) => {
    event.preventDefault()
    const payload = {
      title: title.trim(),
      activityDate,
      startTime: startTime || null,
      endTime: endTime || null,
      location: location.trim() || null,
      tripDestinationId: tripDestinationId || null,
      description: description.trim() || null,
    }
    const issue = validateActivityForm(payload, trip)
    if (issue) {
      setValidationError(issue)
      return
    }
    setValidationError(null)
    await onSubmit(payload)
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-1 gap-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5 sm:grid-cols-2"
    >
      {validationError && (
        <div
          role="alert"
          className="rounded-xl border border-[#F26744]/30 bg-[#FDECE8] p-3 text-xs text-[#B83B1D] sm:col-span-2"
        >
          {validationError}
        </div>
      )}

      <label className="text-sm font-semibold text-[#14362B] sm:col-span-2">
        Activity title
        <input
          className={`${fieldClass} mt-1.5 font-normal`}
          type="text"
          maxLength="150"
          placeholder="Sunrise boat ride, museum visit…"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          required
        />
      </label>

      <label className="text-sm font-semibold text-[#14362B]">
        Activity date
        <input
          className={`${fieldClass} mt-1.5 font-normal`}
          type="date"
          min={trip.startDate}
          max={trip.endDate}
          value={activityDate}
          onChange={(event) => setActivityDate(event.target.value)}
          required
        />
      </label>

      <label className="text-sm font-semibold text-[#14362B]">
        Linked stop (optional)
        <select
          aria-label="Linked stop"
          className={`${fieldClass} mt-1.5 font-normal`}
          value={tripDestinationId}
          onChange={(event) => setTripDestinationId(event.target.value)}
        >
          <option value="" className="bg-white text-[#14362B]">None</option>
          {stops.map((stop) => (
            <option key={stop.id} value={stop.id} className="bg-white text-[#14362B]">
              {stop.stopOrder}. {stop.destination?.name || 'Stop'}
            </option>
          ))}
        </select>
      </label>

      <label className="text-sm font-semibold text-[#14362B]">
        Start time (optional)
        <input
          className={`${fieldClass} mt-1.5 font-normal`}
          type="time"
          value={startTime}
          onChange={(event) => setStartTime(event.target.value)}
        />
      </label>

      <label className="text-sm font-semibold text-[#14362B]">
        End time (optional)
        <input
          className={`${fieldClass} mt-1.5 font-normal`}
          type="time"
          value={endTime}
          onChange={(event) => setEndTime(event.target.value)}
        />
      </label>

      <label className="text-sm font-semibold text-[#14362B] sm:col-span-2">
        Location (optional)
        <input
          className={`${fieldClass} mt-1.5 font-normal`}
          type="text"
          maxLength="200"
          placeholder="Meeting point, neighbourhood, or venue"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
        />
      </label>

      <label className="text-sm font-semibold text-[#14362B] sm:col-span-2">
        Notes (optional)
        <textarea
          className={`${fieldClass} mt-1.5 font-normal`}
          rows="2"
          maxLength="2000"
          placeholder="Booking details, packing reminders, or tips"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </label>

      <div className="flex flex-wrap gap-2.5 pt-1 sm:col-span-2">
        <Button
          type="submit"
          size="sm"
          variant="accent"
          className="bg-[#F26744] px-5 text-white shadow-sm hover:bg-[#DF5633]"
          disabled={busy}
        >
          {busy ? 'Saving...' : submitLabel}
        </Button>
        {onCancel && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            disabled={busy}
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}

function StopEditor({ tripId, stop, canManage, onUpdated, onError }) {
  const [editing, setEditing] = useState(false)
  const [arrivalDate, setArrivalDate] = useState(stop.arrivalDate || '')
  const [departureDate, setDepartureDate] = useState(stop.departureDate || '')
  const [busy, setBusy] = useState(false)

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      onUpdated(await updateTripStop(tripId, stop.id, { arrivalDate, departureDate }))
      setEditing(false)
    } catch (err) {
      onError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="relative pl-12">
      <span
        aria-hidden="true"
        className="absolute left-0 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[#14362B] font-heading text-sm font-semibold text-[#FAF8F3] shadow-sm ring-4 ring-white"
      >
        {stop.stopOrder}
      </span>
      <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-heading text-lg font-semibold text-[#14362B]">
              <span className="sr-only">{stop.stopOrder}. </span>
              {stop.destination?.name || 'Destination'}
            </p>
            {(stop.destination?.location || stop.destination?.country) && (
              <p className="mt-0.5 text-sm text-[#4A5550]">
                {stop.destination?.location || stop.destination?.country}
              </p>
            )}
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-[#4A5550] ring-1 ring-[#E8E4DA]">
              <CalendarIcon className="h-3.5 w-3.5 text-[#F26744]" />
              <span>{stop.arrivalDate || 'Arrival not set'} – {stop.departureDate || 'Departure not set'}</span>
            </p>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-1.5">
              <Button
                size="sm"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                disabled={busy || stop.stopOrder === 1}
                aria-label={`Move ${stop.destination?.name} earlier`}
                onClick={() => onUpdated({ reorder: stop.id, direction: -1 })}
              >
                ↑
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                disabled={busy}
                onClick={() => setEditing((value) => !value)}
              >
                {editing ? 'Cancel' : 'Edit dates'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                disabled={busy}
                onClick={() => onUpdated({ remove: stop.id })}
              >
                Remove
              </Button>
            </div>
          )}
        </div>
        {editing && (
          <form className="mt-4 grid grid-cols-1 gap-3 border-t border-[#E8E4DA] pt-4 sm:grid-cols-[1fr_1fr_auto]" onSubmit={save}>
            <label className="text-xs font-semibold text-[#14362B]">
              Arrival
              <input aria-label={`Arrival date in ${stop.destination?.name}`} className={`${fieldClass} mt-1 font-normal`} type="date" value={arrivalDate} onChange={(event) => setArrivalDate(event.target.value)} />
            </label>
            <label className="text-xs font-semibold text-[#14362B]">
              Departure
              <input aria-label={`Departure date in ${stop.destination?.name}`} className={`${fieldClass} mt-1 font-normal`} type="date" value={departureDate} onChange={(event) => setDepartureDate(event.target.value)} />
            </label>
            <Button
              className="self-end bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
              size="sm"
              variant="accent"
              type="submit"
              disabled={busy}
            >
              {busy ? 'Saving...' : 'Save dates'}
            </Button>
          </form>
        )}
      </div>
    </li>
  )
}

function TripDetailSkeleton() {
  return (
    <main className="min-h-svh bg-[#FAF8F3] py-12" aria-label="Loading trip" aria-busy="true">
      <div className="app-container space-y-6">
        <div className="rounded-3xl border border-[#E8E4DA] bg-white p-7 shadow-sm">
          <div className="h-5 w-32 animate-pulse rounded-full bg-[#E1EFE6]" />
          <div className="mt-4 h-8 w-1/2 animate-pulse rounded bg-[#E5DFD2]" />
          <div className="mt-3 h-4 w-44 animate-pulse rounded bg-[#ECE7DC]" />
        </div>
        <div className="space-y-4 rounded-3xl border border-[#E8E4DA] bg-white p-7 shadow-sm">
          <div className="h-6 w-32 animate-pulse rounded bg-[#E5DFD2]" />
          <div className="h-20 animate-pulse rounded-2xl bg-[#F4F0E8]" />
          <div className="h-20 animate-pulse rounded-2xl bg-[#F4F0E8]" />
        </div>
      </div>
    </main>
  )
}

export default function TripDetail() {
  const { tripId } = useParams()
  const navigate = useNavigate()
  const { isAuthenticated, isEmailVerified, isLoading: authLoading } = useAuth()
  const [trip, setTrip] = useState(null)
  const [participation, setParticipation] = useState(null)
  const [participants, setParticipants] = useState([])
  const [destinations, setDestinations] = useState([])
  const [selectedDestination, setSelectedDestination] = useState('')
  const [selectedState, setSelectedState] = useState('')
  const [arrivalDate, setArrivalDate] = useState('')
  const [departureDate, setDepartureDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(false)
  const [showAddStop, setShowAddStop] = useState(false)
  const [showAddActivity, setShowAddActivity] = useState(false)
  const [editingActivityId, setEditingActivityId] = useState(null)
  const [activityBusy, setActivityBusy] = useState(false)

  const loadTrip = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const currentTrip = await fetchTrip(tripId)
      setTrip(currentTrip)
      if (isAuthenticated && currentTrip.tripType === 'group') {
        if (currentTrip.isCreator) {
          const result = await fetchTripParticipants(tripId, { limit: 50 })
          setParticipants(result.participants || [])
        } else {
          setParticipation(await fetchMyParticipation(tripId))
        }
      } else {
        setParticipation(null)
        setParticipants([])
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [tripId, isAuthenticated])

  useEffect(() => {
    if (!authLoading && tripId) loadTrip()
  }, [authLoading, tripId, loadTrip])

  const applyTrip = (updated) => {
    if (updated?.stops || updated?.id) setTrip(updated)
  }

  const saveTrip = async (input) => {
    setBusy(true)
    setError(null)
    try {
      setTrip(await updateTrip(trip.id, input))
      setEditing(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const removeTrip = async () => {
    if (!window.confirm('Delete this trip and its itinerary?')) return
    setBusy(true)
    try {
      await deleteTrip(trip.id)
      navigate(trip.tripType === 'group' ? '/group-travel' : '/trips')
    } catch (err) {
      setError(getErrorMessage(err))
      setBusy(false)
    }
  }

  const loadDestinations = async (state) => {
    if (!state) {
      setSelectedState('')
      setDestinations([])
      setSelectedDestination('')
      setShowAddStop(true)
      return
    }
    if (state === selectedState && destinations.length) {
      setShowAddStop(true)
      return
    }
    setBusy(true)
    setError(null)
    setSelectedState(state)
    setDestinations([])
    setSelectedDestination('')
    try {
      const result = await fetchDestinations({ country: 'Nigeria', state, page: 1, limit: 50 })
      setDestinations(result.destinations || [])
      setShowAddStop(true)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const saveStop = async (event) => {
    event.preventDefault()
    if (!selectedDestination) return
    setBusy(true)
    setError(null)
    try {
      setTrip(await addTripStop(trip.id, {
        destinationId: selectedDestination,
        arrivalDate: arrivalDate || null,
        departureDate: departureDate || null,
      }))
      setSelectedDestination('')
      setArrivalDate('')
      setDepartureDate('')
      setShowAddStop(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const changeStop = async (operation) => {
    setBusy(true)
    setError(null)
    try {
      if (operation.remove) {
        setTrip(await deleteTripStop(trip.id, operation.remove))
      } else {
        const ordered = [...(trip.stops || [])].sort((a, b) => a.stopOrder - b.stopOrder)
        const index = ordered.findIndex((stop) => stop.id === operation.reorder)
        const target = index + operation.direction
        if (target < 0 || target >= ordered.length) return
        ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
        setTrip(await reorderTripStops(trip.id, ordered.map((stop) => stop.id)))
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const handleAddActivity = async (input) => {
    setActivityBusy(true)
    setError(null)
    try {
      const updated = await addTripActivity(trip.id, input)
      setTrip(updated)
      setShowAddActivity(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setActivityBusy(false)
    }
  }

  const handleUpdateActivity = async (activityId, input) => {
    setActivityBusy(true)
    setError(null)
    try {
      const updated = await updateTripActivity(trip.id, activityId, input)
      setTrip(updated)
      setEditingActivityId(null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setActivityBusy(false)
    }
  }

  const handleDeleteActivity = async (activity) => {
    const previousActivities = trip.activities || []
    setError(null)
    setTrip((current) => ({
      ...current,
      activities: (current.activities || []).filter((item) => item.id !== activity.id),
    }))
    try {
      const updated = await deleteTripActivity(trip.id, activity.id)
      if (updated?.id) setTrip(updated)
    } catch (err) {
      setTrip((current) => ({
        ...current,
        activities: previousActivities,
      }))
      setError(getErrorMessage(err))
    }
  }

  const joinOrLeave = async () => {
    if (!isAuthenticated) {
      setPendingAction({ action: 'join_trip', entityType: 'trip', entityName: trip.title }, `/trips/${trip.id}`)
      navigate('/login')
      return
    }
    if (!isEmailVerified) {
      setPendingAction({ action: 'join_trip', entityType: 'trip', entityName: trip.title }, `/trips/${trip.id}`)
      navigate('/verify-email')
      return
    }
    setBusy(true)
    try {
      const result = participation && ['pending', 'approved'].includes(participation.status)
        ? await leaveTrip(trip.id)
        : await requestToJoinTrip(trip.id)
      setParticipation(result)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const moderate = async (participantId, status) => {
    setBusy(true)
    try {
      const result = await moderateTripParticipant(trip.id, participantId, status)
      setParticipants((current) => current.map((participant) => participant.id === result.id ? result : participant))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const toggleSeatConfirmation = async (participant) => {
    setBusy(true)
    setError(null)
    try {
      const result = await confirmTripParticipant(
        trip.id,
        participant.id,
        !participant.isConfirmed,
      )
      setParticipants((current) =>
        current.map((item) => (item.id === result.id ? result : item)),
      )
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const stops = useMemo(
    () => [...(trip?.stops || [])].sort((a, b) => a.stopOrder - b.stopOrder),
    [trip?.stops],
  )

  const stopById = useMemo(
    () => new Map(stops.map((stop) => [stop.id, stop])),
    [stops],
  )

  const groupedActivities = useMemo(() => {
    const sorted = [...(trip?.activities || [])].sort((left, right) => {
      const dateDiff = String(left.activityDate || '').localeCompare(String(right.activityDate || ''))
      if (dateDiff !== 0) return dateDiff
      if (left.startTime && right.startTime) {
        const timeDiff = left.startTime.localeCompare(right.startTime)
        if (timeDiff !== 0) return timeDiff
      } else if (left.startTime && !right.startTime) {
        return -1
      } else if (!left.startTime && right.startTime) {
        return 1
      }
      return String(left.id).localeCompare(String(right.id))
    })

    const groups = []
    for (const activity of sorted) {
      const key = activity.activityDate || 'unscheduled'
      const last = groups[groups.length - 1]
      if (last && last.date === key) {
        last.items.push(activity)
      } else {
        groups.push({ date: key, items: [activity] })
      }
    }
    return groups
  }, [trip?.activities])

  const tripCoverImage = useMemo(
    () =>
      stops
        .map(
          (stop) =>
            stop?.destination?.coverImage?.imageUrl ||
            stop?.destination?.images?.[0]?.imageUrl ||
            '',
        )
        .find(Boolean) || '',
    [stops],
  )

  const canonicalTripUrl = trip?.id
    ? resolveCanonicalShareUrl(`/trips/${trip.id}`)
    : ''

  useDocumentMeta(
    trip
      ? {
          title:
            trip.tripType === 'group'
              ? `${trip.title} — Group Trip on Tafera`
              : `${trip.title} — Tafera`,
          description: buildTripShareSummary(trip),
          image: tripCoverImage,
          url: canonicalTripUrl,
        }
      : {},
  )

  if (authLoading || loading) return <TripDetailSkeleton />
  if (!trip) {
    return (
      <main className="min-h-svh bg-[#FAF8F3] py-16">
        <div className="app-container">
          <div className="mx-auto max-w-xl rounded-3xl border border-[#E8E4DA] bg-white px-8 py-14 text-center shadow-sm">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">Trip unavailable</h1>
            <p role="alert" className="mt-3 text-sm leading-relaxed text-[#4A5550]">
              {error || 'This trip does not exist or is not visible to you.'}
            </p>
            <Link
              to="/trips"
              className="mt-6 inline-flex rounded-full bg-[#F26744] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
            >
              Back to trips
            </Link>
          </div>
        </div>
      </main>
    )
  }

  const canManage = trip.isCreator && isAuthenticated && isEmailVerified
  const totalActivities = (trip.activities || []).length
  const activeParticipation = participation && ['pending', 'approved'].includes(participation.status)
  const formattedBudget = formatTripBudget(trip.estimatedBudget, trip.budgetCurrency)
  const inclusions = Array.isArray(trip.inclusions) ? trip.inclusions : []
  const hasBudgetOrInclusions = Boolean(formattedBudget) || inclusions.length > 0
  const hasUnlockedCoordination = Boolean(trip.whatsappGroupLink || trip.meetingPoint)
  const showLockedCoordination =
    trip.tripType === 'group' && !hasUnlockedCoordination && Boolean(trip.hasCoordinationDetails)
  const primaryStopDestination = stops.find((stop) => stop?.destination)?.destination || null
  const tripDestinationMapsUrl = primaryStopDestination
    ? buildGoogleMapsUrl({
        name: primaryStopDestination.name,
        location: primaryStopDestination.location,
        state: primaryStopDestination.state,
        country: primaryStopDestination.country,
        latitude: primaryStopDestination.latitude,
        longitude: primaryStopDestination.longitude,
      })
    : null
  const meetingPointMapsUrl =
    trip.tripType === 'group' && hasUnlockedCoordination && trip.meetingPoint
      ? buildMeetingPointMapsUrl(trip.meetingPoint, {
          state: primaryStopDestination?.state,
          country: primaryStopDestination?.country,
        })
      : null

  return (
    <main className="min-h-svh bg-[#FAF8F3] py-10 sm:py-14">
      <div className="app-container">
        <Link
          to={trip.tripType === 'group' ? '/group-travel' : '/trips'}
          className="mb-6 inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DA] bg-white px-4 py-2 text-sm font-medium text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
        >
          ← Back to {trip.tripType === 'group' ? 'group travel' : 'my trips'}
        </Link>

        {error && (
          <div role="alert" className="mb-6 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-5 py-3.5 text-sm text-[#B83B1D]">
            {error}
          </div>
        )}

        <header className="mb-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
                  {trip.tripType} trip · {trip.status}
                </span>
                <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold capitalize ${tripStatusPillClass(trip.status)}`}>
                  {trip.status}
                </span>
              </div>
              <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl">
                {trip.title}
              </h1>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <p className="inline-flex items-center gap-2 text-sm font-medium text-[#4A5550]">
                  <CalendarIcon className="h-4 w-4 text-[#F26744]" />
                  <span>{trip.startDate} – {trip.endDate}</span>
                </p>
                {tripDestinationMapsUrl && (
                  <a
                    href={tripDestinationMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DA] bg-white px-3 py-1 text-xs font-semibold text-[#14362B] transition-colors hover:border-[#14362B]/30 hover:bg-[#FAF8F3]"
                  >
                    <MapPinIcon className="h-3.5 w-3.5 text-[#F26744]" />
                    <span>Open in Google Maps</span>
                    <svg
                      className="h-3 w-3 shrink-0 text-[#4A5550]"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
                      />
                    </svg>
                  </a>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <WishlistButton
                itemType="trip"
                itemId={trip.id}
                itemName={trip.title}
                variant="pill"
              />
              {trip.tripType === 'group' && trip.status !== 'draft' && (
                <ShareButton
                  url={canonicalTripUrl}
                  title={`${trip.title} — Group Trip on Tafera`}
                  text={buildTripShareSummary(trip)}
                  whatsappText={buildTripShareText(trip, canonicalTripUrl)}
                  xText={buildTripShareSummary(trip)}
                  ariaLabel={`Share ${trip.title}`}
                  size="sm"
                />
              )}
              {canManage && (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                    onClick={() => setEditing((value) => !value)}
                  >
                    {editing ? 'Cancel edit' : 'Edit trip'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                    disabled={busy}
                    onClick={removeTrip}
                  >
                    Delete
                  </Button>
                </>
              )}
            </div>
          </div>
          {!editing && trip.description && (
            <p className="mt-5 whitespace-pre-wrap border-t border-[#E8E4DA] pt-5 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              {trip.description}
            </p>
          )}
          {editing && (
            <div className="mt-6 border-t border-[#E8E4DA] pt-6">
              <TripForm key={`${trip.id}-${trip.updatedAt}`} initialValues={trip} tripType={trip.tripType} submitLabel="Save trip" busy={busy} onSubmit={saveTrip} onCancel={() => setEditing(false)} />
            </div>
          )}
        </header>

        {trip.tripType === 'group' && (
          <section className="mb-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-xl font-semibold text-[#14362B]">Group participation</h2>
                <p className="mt-1.5 text-sm text-[#4A5550]">
                  Capacity: {trip.maxParticipants === null ? 'Unlimited' : `${trip.maxParticipants} participants maximum`}
                </p>
              </div>
              <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold text-[#14362B]">
                {trip.maxParticipants === null ? 'Open capacity' : `${trip.maxParticipants} max`}
              </span>
            </div>
            {!trip.isCreator && (
              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#E8E4DA] pt-5">
                  {participation && (
                  <span className={`rounded-full px-3.5 py-1 text-xs font-semibold ${participantStatusPillClass(participation.status)}`}>
                    {participation.status === 'pending'
                      ? 'Your request is pending.'
                      : participation.status === 'approved'
                        ? 'Your place is confirmed.'
                        : participation.status === 'rejected'
                          ? 'Your previous request was declined.'
                          : 'You previously left this trip.'}
                  </span>
                )}
                {participation?.status === 'approved' && (
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${
                      participation.isConfirmed
                        ? 'bg-[#E1EFE6] text-[#14362B]'
                        : 'bg-[#FDF3DC] text-[#8A5A00]'
                    }`}
                  >
                    {participation.isConfirmed ? 'Seat confirmed' : 'Awaiting confirmation'}
                  </span>
                )}
                <Button
                  size="sm"
                  variant={activeParticipation ? 'outline' : 'accent'}
                  className={
                    activeParticipation
                      ? 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                      : 'bg-[#F26744] px-5 text-white shadow-sm hover:bg-[#DF5633]'
                  }
                  disabled={busy || (trip.status !== 'published' && !activeParticipation)}
                  onClick={joinOrLeave}
                >
                  {busy ? 'Updating...' : activeParticipation ? 'Leave trip' : participation ? 'Request again' : 'Request to join'}
                </Button>
                {!isAuthenticated && (
                  <Link to="/login" className="text-sm font-semibold text-[#14362B] hover:text-[#F26744] hover:underline">
                    Sign in to join
                  </Link>
                )}
                {isAuthenticated && !isEmailVerified && (
                  <Link to="/verify-email" className="text-sm font-semibold text-[#14362B] hover:text-[#F26744] hover:underline">
                    Verify your email to join
                  </Link>
                )}
              </div>
            )}
          </section>
        )}

        {hasBudgetOrInclusions && (
          <section
            aria-label="Budget and inclusions"
            className="mb-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-7"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3 py-1 font-nav text-[11px] font-semibold uppercase tracking-widest text-[#14362B]">
                  Budget &amp; inclusions
                </span>
                <h2 className="mt-2.5 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
                  Estimated budget &amp; what’s included
                </h2>
              </div>
              {formattedBudget && (
                <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] px-5 py-3 text-right">
                  <p className="font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
                    ~{formattedBudget}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[#4A5550]">
                    per person (estimated)
                  </p>
                </div>
              )}
            </div>

            {inclusions.length > 0 && (
              <div className="mt-5 border-t border-[#E8E4DA] pt-5">
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-[#4A5550]">
                  Included in this trip
                </p>
                <ul className="flex flex-wrap gap-2">
                  {inclusions.map((item) => (
                    <li
                      key={item}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold text-[#14362B]"
                    >
                      <span aria-hidden="true">✓</span>
                      <span>{getInclusionLabel(item)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="mt-5 text-xs text-[#4A5550]">
              Costs are arranged directly with the organiser off-platform.
            </p>
          </section>
        )}

        {trip.tripType === 'group' && hasUnlockedCoordination && (
          <section
            aria-label="Group coordination"
            className="mb-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-7"
          >
            <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3 py-1 font-nav text-[11px] font-semibold uppercase tracking-widest text-[#14362B]">
              Approved travellers only
            </span>
            <h2 className="mt-2.5 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              Group coordination
            </h2>
            <p className="mt-1.5 text-sm text-[#4A5550]">
              Private details shared exclusively with the organiser and approved travellers.
            </p>

            <div className="mt-5 space-y-4">
              {trip.meetingPoint && (
                <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4">
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E1EFE6] text-[#14362B]"
                    >
                      <MapPinIcon className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#4A5550]">
                        Meeting point
                      </p>
                      <p className="mt-1 text-sm font-medium text-[#14362B]">
                        {trip.meetingPoint}
                      </p>
                    </div>
                  </div>
                  {meetingPointMapsUrl && (
                    <a
                      href={meetingPointMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open meeting point in Google Maps"
                      className="inline-flex items-center gap-1.5 self-center rounded-full border border-[#E8E4DA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#14362B] transition-colors hover:border-[#14362B]/30 hover:bg-[#FAF8F3]"
                    >
                      <MapPinIcon className="h-3.5 w-3.5 text-[#F26744]" />
                      <span>Open in Google Maps</span>
                      <svg
                        className="h-3 w-3 shrink-0 text-[#4A5550]"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25"
                        />
                      </svg>
                    </a>
                  )}
                </div>
              )}

              {trip.whatsappGroupLink && (
                <div>
                  <a
                    href={trip.whatsappGroupLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full bg-[#14362B] px-5 py-2.5 text-sm font-semibold text-[#FAF8F3] shadow-sm transition-colors hover:bg-[#1E4D3E] hover:text-[#FAF8F3]"
                  >
                    <ChatBubbleIcon className="h-4 w-4" />
                    <span>Join Trip WhatsApp Group</span>
                  </a>
                </div>
              )}
            </div>
          </section>
        )}

        {showLockedCoordination && (
          <section
            aria-label="Group coordination locked"
            className="mb-8 rounded-3xl border border-[#E8E4DA] bg-[#FAF8F3] p-6 shadow-sm sm:p-7"
          >
            <div className="flex items-start gap-4">
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E1EFE6] text-[#14362B]"
              >
                <LockIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-heading text-xl font-semibold tracking-tight text-[#14362B]">
                  Group coordination locked
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#4A5550]">
                  Private WhatsApp group link and meeting point unlock once your join request is approved.
                </p>
              </div>
            </div>
          </section>
        )}

        <section className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3 py-1 font-nav text-[11px] font-semibold uppercase tracking-widest text-[#14362B]">
                Route &amp; stops
              </span>
              <h2 className="mt-2.5 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">Itinerary</h2>
              <p className="mt-1 text-sm text-[#4A5550]">{stops.length} {stops.length === 1 ? 'stop' : 'stops'}</p>
            </div>
            {canManage && (
              <Button
                size="sm"
                variant={showAddStop ? 'outline' : 'accent'}
                className={
                  showAddStop
                    ? 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                    : 'bg-[#F26744] px-5 text-white shadow-sm hover:bg-[#DF5633]'
                }
                onClick={() => showAddStop ? setShowAddStop(false) : loadDestinations('')}
                disabled={busy}
              >
                {showAddStop ? 'Close stop form' : 'Add a stop'}
              </Button>
            )}
          </div>

          {showAddStop && (
            <form onSubmit={saveStop} className="mb-6 grid grid-cols-1 gap-4 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-5 sm:grid-cols-2">
              <label className="text-sm font-semibold text-[#14362B] sm:col-span-2">
                Nigerian state or territory
                <select aria-label="Nigerian state or territory" className={`${fieldClass} mt-1.5 font-normal`} value={selectedState} onChange={(event) => loadDestinations(event.target.value)} required>
                  <option value="" className="bg-white text-[#14362B]">Select a state or territory</option>
                  {NIGERIAN_STATES.map((state) => <option key={state} value={state} className="bg-white text-[#14362B]">{state}</option>)}
                </select>
              </label>
              {selectedState && (
                <label className="text-sm font-semibold text-[#14362B] sm:col-span-2">
                  Published destination in {selectedState}
                  <select aria-label={`Published destination in ${selectedState}`} className={`${fieldClass} mt-1.5 font-normal`} value={selectedDestination} onChange={(event) => setSelectedDestination(event.target.value)} required disabled={busy || destinations.length === 0}>
                    <option value="" className="bg-white text-[#14362B]">{busy ? 'Loading destinations...' : destinations.length === 0 ? 'No published destinations in this state yet' : 'Select a destination'}</option>
                    {destinations.map((destination) => <option key={destination.id} value={destination.id} className="bg-white text-[#14362B]">{destination.name}</option>)}
                  </select>
                  {!busy && destinations.length === 0 && (
                    <span className="mt-1.5 block text-xs font-normal text-[#4A5550]">
                      Only destinations already published in Tafera can be added as itinerary stops.
                    </span>
                  )}
                </label>
              )}
              <label className="text-sm font-semibold text-[#14362B]">
                Arrival date
                <input className={`${fieldClass} mt-1.5 font-normal`} type="date" min={trip.startDate} max={trip.endDate} value={arrivalDate} onChange={(event) => setArrivalDate(event.target.value)} />
              </label>
              <label className="text-sm font-semibold text-[#14362B]">
                Departure date
                <input className={`${fieldClass} mt-1.5 font-normal`} type="date" min={arrivalDate || trip.startDate} max={trip.endDate} value={departureDate} onChange={(event) => setDepartureDate(event.target.value)} />
              </label>
              <div className="sm:col-span-2">
                <Button
                  type="submit"
                  variant="accent"
                  className="bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
                  disabled={busy || !selectedDestination}
                >
                  {busy ? 'Adding...' : 'Add to itinerary'}
                </Button>
              </div>
            </form>
          )}

          {stops.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#D8D2C5] bg-[#FAF8F3] p-6 text-center text-sm text-[#4A5550]">
              No stops have been added yet.
            </p>
          ) : (
            <div className="relative">
              {stops.length > 1 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-6 left-[1.0625rem] top-6 border-l-2 border-dashed border-[#D8D2C5]"
                />
              )}
              <ol className="space-y-4">
                {stops.map((stop) => (
                  <StopEditor
                    key={stop.id}
                    tripId={trip.id}
                    stop={stop}
                    canManage={canManage && !busy}
                    onUpdated={(result) => result?.reorder || result?.remove ? changeStop(result) : applyTrip(result)}
                    onError={setError}
                  />
                ))}
              </ol>
            </div>
          )}
        </section>

        <section className="mt-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8" aria-label="Day-by-day activities">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3 py-1 font-nav text-[11px] font-semibold uppercase tracking-widest text-[#14362B]">
                Schedule
              </span>
              <h2 className="mt-2.5 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">Day-by-day activities</h2>
              <p className="mt-1 text-sm text-[#4A5550]">
                {totalActivities} {totalActivities === 1 ? 'activity' : 'activities'} planned
              </p>
            </div>
            {canManage && (
              <Button
                size="sm"
                variant={showAddActivity ? 'outline' : 'accent'}
                className={
                  showAddActivity
                    ? 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                    : 'bg-[#F26744] px-5 text-white shadow-sm hover:bg-[#DF5633]'
                }
                disabled={activityBusy}
                onClick={() => {
                  setEditingActivityId(null)
                  setShowAddActivity((value) => !value)
                }}
              >
                {showAddActivity ? 'Close activity form' : 'Add activity'}
              </Button>
            )}
          </div>

          {showAddActivity && canManage && (
            <div className="mb-6">
              <ActivityForm
                trip={trip}
                stops={stops}
                submitLabel="Save activity"
                busy={activityBusy}
                onSubmit={handleAddActivity}
                onCancel={() => setShowAddActivity(false)}
              />
            </div>
          )}

          {groupedActivities.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#D8D2C5] bg-[#FAF8F3] p-6 text-center text-sm text-[#4A5550]">
              No activities planned yet.{canManage ? ' Add day-by-day plans to organize your schedule.' : ''}
            </p>
          ) : (
            <div className="space-y-6">
              {groupedActivities.map((group) => (
                <div key={group.date} className="space-y-3">
                  <h3 className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#14362B]">
                    {formatActivityDay(group.date, trip.startDate)}
                  </h3>
                  <ul className="space-y-3">
                    {group.items.map((activity) => {
                      const linkedStop = activity.tripDestinationId
                        ? stopById.get(activity.tripDestinationId)
                        : null
                      const isEditingThis = editingActivityId === activity.id

                      return (
                        <li
                          key={activity.id}
                          className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4 sm:p-5"
                        >
                          {isEditingThis ? (
                            <ActivityForm
                              trip={trip}
                              stops={stops}
                              initialValues={activity}
                              submitLabel="Update activity"
                              busy={activityBusy}
                              onSubmit={(input) => handleUpdateActivity(activity.id, input)}
                              onCancel={() => setEditingActivityId(null)}
                            />
                          ) : (
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-full border border-[#E8E4DA] bg-white px-3 py-0.5 text-xs font-medium text-[#4A5550]">
                                    {formatTimeRange(activity.startTime, activity.endTime)}
                                  </span>
                                  {linkedStop && (
                                    <span className="rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold text-[#14362B]">
                                      {linkedStop.destination?.name || `Stop ${linkedStop.stopOrder}`}
                                    </span>
                                  )}
                                </div>
                                <p className="mt-2.5 font-heading text-base font-semibold text-[#14362B]">{activity.title}</p>
                                {activity.location && (
                                  <p className="mt-1 text-xs font-medium text-[#4A5550]">{activity.location}</p>
                                )}
                                {activity.description && (
                                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#4A5550]">
                                    {activity.description}
                                  </p>
                                )}
                              </div>
                              {canManage && (
                                <div className="flex shrink-0 gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                                    disabled={activityBusy}
                                    aria-label={`Edit ${activity.title}`}
                                    onClick={() => {
                                      setShowAddActivity(false)
                                      setEditingActivityId(activity.id)
                                    }}
                                  >
                                    Edit
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                                    disabled={activityBusy}
                                    aria-label={`Delete ${activity.title}`}
                                    onClick={() => handleDeleteActivity(activity)}
                                  >
                                    Delete
                                  </Button>
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>

        {trip.tripType === 'group' && trip.isCreator && (
          <section className="mt-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8">
            <h2 className="mb-5 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">Participants</h2>
            {participants.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-[#D8D2C5] bg-[#FAF8F3] p-6 text-center text-sm text-[#4A5550]">
                No one has requested to join yet.
              </p>
            ) : (
              <ul className="space-y-3">
                {participants.map((participant) => (
                  <li
                    key={participant.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4"
                  >
                    <div className="flex flex-wrap items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
                      >
                        {(participant.user?.fullName || 'T').slice(0, 1).toUpperCase()}
                      </span>
                      <div>
                        <p className="font-semibold text-[#14362B]">{participant.user?.fullName || 'Traveller'}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${participantStatusPillClass(participant.status)}`}>
                            {participant.status}
                          </span>
                          {participant.status === 'approved' && (
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                participant.isConfirmed
                                  ? 'bg-[#E1EFE6] text-[#14362B]'
                                  : 'bg-[#FDF3DC] text-[#8A5A00]'
                              }`}
                            >
                              {participant.isConfirmed ? 'Confirmed' : 'Awaiting confirmation'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    {canManage && participant.status === 'pending' && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          variant="accent"
                          className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                          disabled={busy}
                          onClick={() => moderate(participant.id, 'approved')}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                          disabled={busy}
                          onClick={() => moderate(participant.id, 'rejected')}
                        >
                          Decline
                        </Button>
                      </div>
                    )}
                    {canManage && participant.status === 'approved' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleSeatConfirmation(participant)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                          participant.isConfirmed
                            ? 'border border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                            : 'bg-[#14362B] text-[#FAF8F3] shadow-sm hover:bg-[#1E4D3E]'
                        }`}
                      >
                        {participant.isConfirmed ? 'Unconfirm' : 'Mark confirmed'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </main>
  )
}
