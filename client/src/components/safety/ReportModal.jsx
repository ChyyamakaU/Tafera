import { useEffect, useState } from 'react'
import { Button } from '../common/Button'
import { blockUser, submitReport } from '../../services/safety'
import { getErrorMessage } from '../../services/errors'

const REPORT_REASON_OPTIONS = [
  { value: 'spam', label: 'Spam or unsolicited promotion' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate_speech', label: 'Hate speech or discrimination' },
  { value: 'scam_fraud', label: 'Scam, fraud, or deceptive travel offer' },
  { value: 'inappropriate_content', label: 'Inappropriate or unsafe content' },
  { value: 'impersonation', label: 'Impersonation or fake account' },
  { value: 'other', label: 'Other safety concern' },
]

const MAX_DETAILS_LENGTH = 500

export default function ReportModal({
  isOpen,
  targetType = 'post',
  targetId,
  targetLabel = '',
  targetUserId = null,
  targetUserName = '',
  onClose,
  onReported,
  onUserBlocked,
}) {
  const [reason, setReason] = useState('spam')
  const [details, setDetails] = useState('')
  const [alsoBlock, setAlsoBlock] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!isOpen) return undefined
    setReason('spam')
    setDetails('')
    setAlsoBlock(false)
    setSubmitting(false)
    setError(null)
    setSubmitted(false)

    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen, targetType, targetId, onClose])

  if (!isOpen || !targetId) return null

  const title =
    targetType === 'user'
      ? `Report ${targetLabel || targetUserName || 'user'}`
      : targetType === 'comment'
        ? 'Report comment'
        : 'Report post'

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const report = await submitReport({
        targetType,
        targetId,
        reason,
        details: details.trim(),
      })
      if (alsoBlock && targetUserId) {
        try {
          await blockUser(targetUserId)
          onUserBlocked?.(targetUserId)
        } catch {
          // Report already succeeded; block error shouldn't hide confirmation.
        }
      }
      onReported?.(report)
      setSubmitted(true)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        className="w-full max-w-md rounded-2xl border border-tafera-border bg-tafera-card p-5 shadow-card sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="report-modal-title"
              className="font-heading text-lg font-bold text-tafera-text"
            >
              {title}
            </h2>
            <p className="mt-1 text-xs text-tafera-text-muted">
              Reports are confidential and reviewed by the Tafera safety team.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-tafera-text-muted transition-colors hover:bg-tafera-surface hover:text-tafera-text"
          >
            ✕
          </button>
        </div>

        {submitted ? (
          <div className="mt-5 space-y-4">
            <div
              role="status"
              className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-tafera-text"
            >
              <p className="font-semibold">Report submitted</p>
              <p className="mt-1 text-xs text-tafera-text-muted">
                Thank you for helping keep the Tafera travel community safe.
                {alsoBlock && targetUserId
                  ? ` ${targetUserName || 'This user'} has also been blocked.`
                  : ''}
              </p>
            </div>
            <div className="flex justify-end">
              <Button type="button" onClick={onClose}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-tafera-text"
              >
                {error}
              </div>
            )}

            <fieldset className="space-y-1.5">
              <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-tafera-text-muted">
                Select a reason
              </legend>
              {REPORT_REASON_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm transition-colors ${
                    reason === option.value
                      ? 'border-tafera-primary bg-tafera-primary/5 text-tafera-text'
                      : 'border-tafera-border bg-tafera-surface text-tafera-text hover:border-tafera-primary/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={option.value}
                    checked={reason === option.value}
                    onChange={(event) => setReason(event.target.value)}
                    className="h-4 w-4 accent-tafera-primary"
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </fieldset>

            <div>
              <label
                htmlFor="report-details"
                className="mb-1 block text-xs font-semibold text-tafera-text"
              >
                Additional details (optional)
              </label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={MAX_DETAILS_LENGTH}
                value={details}
                onChange={(event) => setDetails(event.target.value)}
                placeholder="Share any context that helps our moderation team review this report..."
                className="w-full rounded-lg border border-tafera-border bg-tafera-bg px-3 py-2 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary"
              />
              <p className="mt-1 text-right text-[11px] text-tafera-text-muted">
                {details.length}/{MAX_DETAILS_LENGTH}
              </p>
            </div>

            {targetUserId && (
              <label className="flex items-start gap-2.5 rounded-lg border border-tafera-border bg-tafera-surface px-3 py-2.5 text-xs text-tafera-text">
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(event) => setAlsoBlock(event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-tafera-primary"
                />
                <span>
                  <span className="font-semibold">
                    Also block {targetUserName || 'this user'}
                  </span>
                  <span className="block text-tafera-text-muted">
                    Hides posts, profiles, and messages in both directions.
                  </span>
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="ghost" onClick={onClose} disabled={submitting}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit report'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
