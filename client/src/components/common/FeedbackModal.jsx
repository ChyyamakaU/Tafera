import { useEffect, useState } from 'react'
import { Button } from './Button'
import { submitFeedback } from '../../services/feedback'
import { getErrorMessage } from '../../services/errors'

const CATEGORIES = [
  { value: 'bug', label: 'Report a bug' },
  { value: 'feature_request', label: 'Suggest a feature' },
  { value: 'ux_polish', label: 'Design / UX' },
  { value: 'other', label: 'Other' },
]

const MIN_MESSAGE_LENGTH = 10
const MAX_MESSAGE_LENGTH = 1500

const inputClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

const captureCurrentRoute = () => {
  if (typeof window === 'undefined' || !window.location) return ''
  return `${window.location.pathname || ''}${window.location.search || ''}`.slice(0, 300)
}

export default function FeedbackModal({
  isOpen,
  onClose,
  initialCategory = 'bug',
  pageUrl,
}) {
  const [category, setCategory] = useState(initialCategory)
  const [message, setMessage] = useState('')
  const [capturedUrl, setCapturedUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    setCategory(initialCategory)
    setMessage('')
    setError(null)
    setSubmitted(false)
    setCapturedUrl(pageUrl !== undefined ? pageUrl : captureCurrentRoute())
  }, [isOpen, initialCategory, pageUrl])

  useEffect(() => {
    if (!isOpen) return undefined
    const handleEsc = (event) => {
      if (event.key === 'Escape' && !submitting) onClose?.()
    }
    document.addEventListener('keydown', handleEsc)
    return () => document.removeEventListener('keydown', handleEsc)
  }, [isOpen, submitting, onClose])

  if (!isOpen) return null

  const trimmedLength = message.trim().length

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return

    if (trimmedLength < MIN_MESSAGE_LENGTH) {
      setError(`Please share at least ${MIN_MESSAGE_LENGTH} characters so we can help.`)
      return
    }
    if (trimmedLength > MAX_MESSAGE_LENGTH) {
      setError(`Feedback must be at most ${MAX_MESSAGE_LENGTH} characters.`)
      return
    }

    setSubmitting(true)
    setError(null)
    try {
      await submitFeedback({
        category,
        message: message.trim(),
        pageUrl: capturedUrl || null,
      })
      setSubmitted(true)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/40 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="beta-feedback-modal-title"
        className="w-full max-w-lg rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="inline-flex rounded-full bg-[#E1EFE6] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#14362B]">
              Public Beta
            </p>
            <h2
              id="beta-feedback-modal-title"
              className="mt-2 font-heading text-xl font-bold text-[#14362B]"
            >
              Send feedback or report a bug
            </h2>
          </div>
          <button
            type="button"
            onClick={() => !submitting && onClose?.()}
            aria-label="Close feedback modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium text-[#4A5550] transition-colors hover:bg-[#FAF8F3] hover:text-[#14362B]"
          >
            ✕
          </button>
        </div>

        {submitted ? (
          <div data-testid="feedback-confirmation" className="mt-5 space-y-4">
            <div className="rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3.5 text-sm text-[#14362B]">
              <p className="font-semibold">Thank you for helping improve Tafera!</p>
              <p className="mt-1 text-xs text-[#4A5550]">
                Our team reviews every beta report and suggestion carefully.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                onClick={() => {
                  setSubmitted(false)
                  setMessage('')
                  setError(null)
                }}
              >
                Send another
              </Button>
              <Button
                type="button"
                variant="accent"
                className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                onClick={() => onClose?.()}
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="feedback-category"
                className="mb-1.5 block text-sm font-medium text-[#14362B]"
              >
                Category
              </label>
              <select
                id="feedback-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className={inputClass}
              >
                {CATEGORIES.map((item) => (
                  <option
                    key={item.value}
                    value={item.value}
                    className="bg-white text-[#14362B]"
                  >
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="feedback-message"
                  className="block text-sm font-medium text-[#14362B]"
                >
                  Details
                </label>
                <span
                  data-testid="feedback-char-count"
                  className="text-xs text-[#4A5550]"
                >
                  {message.length} / {MAX_MESSAGE_LENGTH}
                </span>
              </div>
              <textarea
                id="feedback-message"
                rows={4}
                maxLength={MAX_MESSAGE_LENGTH}
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value)
                  if (error) setError(null)
                }}
                placeholder="Tell us what happened, what you expected, or what would make Tafera better..."
                className={inputClass}
              />
              <p className="mt-1.5 text-[11px] text-[#4A5550]">
                Minimum {MIN_MESSAGE_LENGTH} characters.
                {capturedUrl ? ` Page attached: ${capturedUrl}` : ''}
              </p>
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
                variant="outline"
                disabled={submitting}
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                onClick={() => onClose?.()}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="accent"
                disabled={submitting}
                className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
              >
                {submitting ? 'Sending...' : 'Send feedback'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
