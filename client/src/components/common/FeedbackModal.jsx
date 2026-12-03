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
  'w-full rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-2 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary'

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="beta-feedback-modal-title"
        className="w-full max-w-lg rounded-2xl border border-tafera-border bg-tafera-surface p-6 shadow-card"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-tafera-primary">
              Public Beta
            </p>
            <h2
              id="beta-feedback-modal-title"
              className="mt-0.5 font-heading text-lg font-bold text-tafera-text"
            >
              Send feedback or report a bug
            </h2>
          </div>
          <button
            type="button"
            onClick={() => !submitting && onClose?.()}
            aria-label="Close feedback modal"
            className="rounded-md px-2 py-1 text-sm font-medium text-tafera-text-muted transition-colors hover:bg-tafera-card hover:text-tafera-text"
          >
            ✕
          </button>
        </div>

        {submitted ? (
          <div data-testid="feedback-confirmation" className="mt-5 space-y-4">
            <div className="rounded-xl border border-tafera-primary/30 bg-tafera-primary/10 p-4 text-sm text-tafera-text">
              <p className="font-semibold">Thank you for helping improve Tafera!</p>
              <p className="mt-1 text-xs text-tafera-text-muted">
                Our team reviews every beta report and suggestion carefully.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSubmitted(false)
                  setMessage('')
                  setError(null)
                }}
              >
                Send another
              </Button>
              <Button type="button" variant="primary" onClick={() => onClose?.()}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="feedback-category"
                className="mb-1 block text-sm font-medium text-tafera-text"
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
                    className="bg-tafera-card text-tafera-text"
                  >
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label
                  htmlFor="feedback-message"
                  className="block text-sm font-medium text-tafera-text"
                >
                  Details
                </label>
                <span
                  data-testid="feedback-char-count"
                  className="text-xs text-tafera-text-muted"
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
              <p className="mt-1 text-[11px] text-tafera-text-muted">
                Minimum {MIN_MESSAGE_LENGTH} characters.
                {capturedUrl ? ` Page attached: ${capturedUrl}` : ''}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-tafera-text"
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
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? 'Sending...' : 'Send feedback'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
