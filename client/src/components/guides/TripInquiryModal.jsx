import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '../common/Button'
import { notifyMessagesUpdated, startConversation } from '../../services/messages'
import { getErrorMessage } from '../../services/errors'

const inputClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

export function formatTripInquiryMessage({
  destination,
  dates,
  groupSize,
  notes,
}) {
  const sizeNum = Number(groupSize) || 1
  const lines = [
    'Trip Inquiry',
    `Destination: ${String(destination || '').trim()}`,
    `Preferred dates / duration: ${String(dates || '').trim()}`,
    `Group size: ${sizeNum} ${sizeNum === 1 ? 'traveller' : 'travellers'}`,
  ]
  const trimmedNotes = String(notes || '').trim()
  if (trimmedNotes) {
    lines.push(`Notes: ${trimmedNotes}`)
  }
  return lines.join('\n')
}

export default function TripInquiryModal({
  isOpen,
  guide,
  onClose,
}) {
  const navigate = useNavigate()
  const defaultDestination = [guide?.city, guide?.state]
    .filter(Boolean)
    .join(', ')

  const [destination, setDestination] = useState(defaultDestination)
  const [dates, setDates] = useState('')
  const [groupSize, setGroupSize] = useState('1')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!isOpen) return
    setDestination([guide?.city, guide?.state].filter(Boolean).join(', '))
    setDates('')
    setGroupSize('1')
    setNotes('')
    setError(null)
  }, [isOpen, guide?.id, guide?.city, guide?.state])

  useEffect(() => {
    if (!isOpen) return undefined
    const handleEsc = (event) => {
      if (event.key === 'Escape' && !submitting) onClose?.()
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [isOpen, submitting, onClose])

  if (!isOpen || !guide) return null

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return

    const trimmedDestination = destination.trim()
    const trimmedDates = dates.trim()
    const parsedSize = Number(groupSize)

    if (!trimmedDestination) {
      setError('Please enter a destination.')
      return
    }
    if (!trimmedDates) {
      setError('Please enter your preferred dates or trip duration.')
      return
    }
    if (!Number.isInteger(parsedSize) || parsedSize < 1 || parsedSize > 50) {
      setError('Group size must be a whole number between 1 and 50.')
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      const body = formatTripInquiryMessage({
        destination: trimmedDestination,
        dates: trimmedDates,
        groupSize: parsedSize,
        notes,
      })
      const result = await startConversation({
        recipientId: guide.id,
        body,
      })
      notifyMessagesUpdated()
      onClose?.()
      const conversationId = result?.conversation?.id
      if (conversationId) {
        navigate(`/inbox?conversation=${encodeURIComponent(conversationId)}`)
      } else {
        navigate('/inbox')
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/55 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-inquiry-modal-title"
        className="w-full max-w-lg rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="trip-inquiry-modal-title"
              className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]"
            >
              Inquire about a trip
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4A5550]">
              Send a structured trip inquiry to {guide.fullName || 'this verified guide'} via Tafera Inbox.
            </p>
          </div>
          <button
            type="button"
            onClick={() => !submitting && onClose?.()}
            aria-label="Close trip inquiry modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium text-[#4A5550] transition-colors hover:bg-[#FAF8F3] hover:text-[#14362B]"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="inquiry-destination"
              className="mb-1.5 block text-sm font-semibold text-[#14362B]"
            >
              Destination
            </label>
            <input
              id="inquiry-destination"
              type="text"
              required
              maxLength={100}
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g., Obudu Mountain Resort, Cross River"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="inquiry-dates"
                className="mb-1.5 block text-sm font-semibold text-[#14362B]"
              >
                Preferred dates / duration
              </label>
              <input
                id="inquiry-dates"
                type="text"
                required
                maxLength={100}
                value={dates}
                onChange={(e) => setDates(e.target.value)}
                placeholder="e.g., Dec 18–21 (3 days)"
                className={inputClass}
              />
            </div>

            <div>
              <label
                htmlFor="inquiry-group-size"
                className="mb-1.5 block text-sm font-semibold text-[#14362B]"
              >
                Group size
              </label>
              <input
                id="inquiry-group-size"
                type="number"
                required
                min={1}
                max={50}
                value={groupSize}
                onChange={(e) => setGroupSize(e.target.value)}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="inquiry-notes"
              className="mb-1.5 block text-sm font-semibold text-[#14362B]"
            >
              Trip notes <span className="font-normal text-[#4A5550]">(optional)</span>
            </label>
            <textarea
              id="inquiry-notes"
              rows={3}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Interests, pace, transport preferences, or any questions..."
              className={inputClass}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
            >
              {error}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2.5 pt-2">
            <Button
              type="button"
              variant="ghost"
              disabled={submitting}
              onClick={() => onClose?.()}
              className="text-[#4A5550] hover:bg-[#FAF8F3] hover:text-[#14362B]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="accent"
              disabled={submitting}
              className="bg-[#F26744] px-6 py-2.5 text-white shadow-sm hover:bg-[#DF5633]"
            >
              {submitting ? 'Sending inquiry...' : 'Send trip inquiry'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
