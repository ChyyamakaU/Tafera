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
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#14362B]/55 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        className="w-full max-w-md rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-xl sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="report-modal-title"
              className="font-heading text-xl font-semibold tracking-tight text-[#14362B]"
            >
              {title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4A5550]">
              Reports are confidential and reviewed by the Tafera safety team.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#4A5550] transition-colors hover:bg-[#FAF8F3] hover:text-[#14362B]"
          >
            ✕
          </button>
        </div>

        {submitted ? (
          <div className="mt-5 space-y-4">
            <div
              role="status"
              className="rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] p-4 text-sm text-[#14362B]"
            >
              <p className="font-semibold">Report submitted</p>
              <p className="mt-1 text-xs leading-relaxed text-[#4A5550]">
                Thank you for helping keep the Tafera travel community safe.
                {alsoBlock && targetUserId
                  ? ` ${targetUserName || 'This user'} has also been blocked.`
                  : ''}
              </p>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="accent"
                onClick={onClose}
                className="bg-[#F26744] px-6 py-2 text-white shadow-sm hover:bg-[#DF5633]"
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
              >
                {error}
              </div>
            )}

            <fieldset className="space-y-2">
              <legend className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-[#4A5550]">
                Select a reason
              </legend>
              {REPORT_REASON_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                    reason === option.value
                      ? 'border-[#14362B] bg-[#E1EFE6]/50 font-medium text-[#14362B]'
                      : 'border-[#E8E4DA] bg-[#FAF8F3] text-[#14362B] hover:border-[#14362B]/35'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={option.value}
                    checked={reason === option.value}
                    onChange={(event) => setReason(event.target.value)}
                    className="h-4 w-4 accent-[#14362B]"
                  />
                  <span>{option.label}</span>
                </label>
              ))}
            </fieldset>

            <div>
              <label
                htmlFor="report-details"
                className="mb-1.5 block text-xs font-semibold text-[#14362B]"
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
                className="w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
              />
              <p className="mt-1 text-right text-[11px] text-[#4A5550]">
                {details.length}/{MAX_DETAILS_LENGTH}
              </p>
            </div>

            {targetUserId && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-3 text-xs text-[#14362B]">
                <input
                  type="checkbox"
                  checked={alsoBlock}
                  onChange={(event) => setAlsoBlock(event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#14362B]"
                />
                <span>
                  <span className="font-semibold">
                    Also block {targetUserName || 'this user'}
                  </span>
                  <span className="mt-0.5 block text-[#4A5550]">
                    Hides posts, profiles, and messages in both directions.
                  </span>
                </span>
              </label>
            )}

            <div className="flex justify-end gap-2.5 pt-1">
              <Button
                type="button"
                variant="ghost"
                onClick={onClose}
                disabled={submitting}
                className="text-[#4A5550] hover:bg-[#FAF8F3] hover:text-[#14362B]"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="accent"
                disabled={submitting}
                className="bg-[#F26744] px-6 py-2 text-white shadow-sm hover:bg-[#DF5633]"
              >
                {submitting ? 'Submitting...' : 'Submit report'}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
