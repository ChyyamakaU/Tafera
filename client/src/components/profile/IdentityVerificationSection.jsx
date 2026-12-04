import { useEffect, useRef, useState } from 'react'
import { Button } from '../common/Button'
import { VerifiedUserBadge } from '../common/VerifiedBadge'
import { getErrorMessage } from '../../services/errors'
import {
  fetchMyIdentityVerification,
  submitIdentityVerification,
} from '../../services/identityVerification'

const inputClass =
  'w-full rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-2 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary'

export default function IdentityVerificationSection({
  onStatusChange,
  embedded = false,
  initialVerification = null,
}) {
  const [verification, setVerification] = useState(initialVerification)
  const [loading, setLoading] = useState(!initialVerification)
  const initialVerificationRef = useRef(initialVerification)
  const onStatusChangeRef = useRef(onStatusChange)
  onStatusChangeRef.current = onStatusChange
  const [nin, setNin] = useState('')
  const [selfieFile, setSelfieFile] = useState(null)
  const [selfiePreview, setSelfiePreview] = useState(null)
  const [showResubmit, setShowResubmit] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let active = true
    fetchMyIdentityVerification()
      .then((data) => {
        if (!active) return
        setVerification(data)
        if (onStatusChangeRef.current) onStatusChangeRef.current(data)
      })
      .catch(() => {
        if (active && !initialVerificationRef.current) {
          setVerification({ status: 'unverified', isIdentityVerified: false })
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!selfieFile) {
      setSelfiePreview(null)
      return undefined
    }
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return undefined
    }
    const url = URL.createObjectURL(selfieFile)
    setSelfiePreview(url)
    return () => {
      if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
    }
  }, [selfieFile])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError(null)
    setNotice(null)

    if (!/^\d{11}$/.test(nin.trim())) {
      setError('Please enter a valid 11-digit National Identification Number (NIN).')
      return
    }
    if (!selfieFile) {
      setError('Please upload or capture a clear selfie verification photo.')
      return
    }

    setSubmitting(true)
    try {
      const updated = await submitIdentityVerification({
        nin: nin.trim(),
        selfie: selfieFile,
      })
      setVerification(updated)
      if (onStatusChange) onStatusChange(updated)
      setNin('')
      setSelfieFile(null)
      setShowResubmit(false)
      setNotice(
        'Your NIN and selfie verification has been submitted for admin review. Once approved, you will earn your Verified Member badge and unlock Group Trip organizing.',
      )
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const status =
    verification?.status ||
    verification?.identityVerificationStatus ||
    (verification?.isIdentityVerified ? 'verified' : 'unverified')
  const showForm =
    status === 'unverified' ||
    status === 'rejected' ||
    (status === 'pending' && showResubmit)

  return (
    <section
      id="identity-verification"
      aria-label="Identity Verification (NIN and Selfie)"
      className={
        embedded
          ? 'rounded-xl border border-tafera-border bg-tafera-card p-5'
          : 'mt-6 rounded-xl border border-tafera-border bg-tafera-surface p-5 shadow-soft sm:p-6'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-tafera-primary">
            Trust &amp; Safety
          </p>
          <h2 className="mt-1 font-heading text-xl font-bold text-tafera-text">
            Identity Verification (NIN &amp; Selfie)
          </h2>
          <p className="mt-1 text-sm text-tafera-text-muted">
            Verify your identity with your 11-digit Nigerian NIN and a selfie photo to unlock
            the <strong>Verified Member</strong> badge and organize community{' '}
            <strong>Group Trips</strong>. Personal trips remain open to all email-verified
            accounts.
          </p>
        </div>

        {!loading && status === 'verified' && <VerifiedUserBadge />}
        {!loading && status === 'pending' && (
          <span className="rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
            Pending Review
          </span>
        )}
        {!loading && status === 'rejected' && (
          <span className="rounded-full bg-red-500/15 px-3 py-1 text-xs font-semibold text-red-700 dark:text-red-300">
            Verification Rejected
          </span>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-sm text-tafera-text"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-sm text-tafera-text"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-16 animate-pulse rounded-lg bg-tafera-card" />
      ) : (
        <>
          {status === 'verified' && (
            <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm text-tafera-text">
              <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                Your identity is verified.
              </p>
              <p className="mt-1 text-tafera-text-muted">
                You have unlocked your <strong>Verified Member</strong> badge and can organize
                community group trips across Tafera.
                {verification?.maskedNin ? ` Verified NIN: ${verification.maskedNin}.` : ''}
              </p>
            </div>
          )}

          {status === 'pending' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
              <div>
                <p className="font-semibold text-tafera-text">
                  Your NIN ({verification?.maskedNin || 'submitted'}) and selfie are under review.
                </p>
                <p className="mt-1 text-tafera-text-muted">
                  An administrator will review your submission shortly. Your raw NIN and selfie
                  are never displayed publicly.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowResubmit((open) => !open)}
              >
                {showResubmit ? 'Cancel update' : 'Resubmit documents'}
              </Button>
            </div>
          )}

          {status === 'rejected' && (
            <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/5 p-4 text-sm">
              <p className="font-semibold text-red-600 dark:text-red-400">
                Action needed — previous verification was not approved:
              </p>
              <p className="mt-1 text-tafera-text-muted">
                {verification?.rejectionReason ||
                  'Please submit a clear selfie photo and valid 11-digit NIN.'}
              </p>
            </div>
          )}

          {showForm && (
            <form onSubmit={handleSubmit} className="mt-5 max-w-xl space-y-4">
              <div>
                <label
                  htmlFor="identity-nin"
                  className="mb-1 block text-sm font-medium text-tafera-text"
                >
                  National Identification Number (11-digit NIN)
                </label>
                <input
                  id="identity-nin"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{11}"
                  maxLength={11}
                  required
                  value={nin}
                  onChange={(e) => setNin(e.target.value.replace(/\D/g, '').slice(0, 11))}
                  placeholder="Enter 11-digit NIN"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-tafera-text-muted">
                  Hashed securely on submission; only the last 4 digits are visible to admins.
                </p>
              </div>

              <div>
                <label
                  htmlFor="identity-selfie"
                  className="mb-1 block text-sm font-medium text-tafera-text"
                >
                  Selfie Verification Photo
                </label>
                <input
                  id="identity-selfie"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="user"
                  onChange={(e) => setSelfieFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-tafera-text file:mr-3 file:rounded-md file:border file:border-tafera-border file:bg-tafera-card file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-tafera-text hover:file:bg-tafera-surface"
                />
                {selfiePreview && (
                  <img
                    src={selfiePreview}
                    alt="Identity verification selfie preview"
                    className="mt-3 h-28 w-28 rounded-xl border border-tafera-border object-cover"
                  />
                )}
              </div>

              <p className="rounded-lg border border-tafera-border bg-tafera-bg/60 px-3.5 py-2.5 text-xs leading-relaxed text-tafera-text-muted">
                Your NIN and selfie are used solely to verify your identity and are never
                displayed publicly or shared with advertisers. Read our{' '}
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-tafera-primary hover:underline"
                >
                  Privacy Policy
                </a>
                .
              </p>

              <Button type="submit" disabled={submitting}>
                {submitting ? 'Submitting verification...' : 'Submit NIN & Selfie for Verification'}
              </Button>
            </form>
          )}
        </>
      )}
    </section>
  )
}
