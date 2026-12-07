import { useEffect, useRef, useState } from 'react'
import { Button } from '../common/Button'
import { VerifiedUserBadge } from '../common/VerifiedBadge'
import { getErrorMessage } from '../../services/errors'
import {
  fetchMyIdentityVerification,
  submitIdentityVerification,
} from '../../services/identityVerification'

const inputClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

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
          ? 'rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-5 sm:p-6'
          : 'mt-6 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="inline-flex rounded-full bg-[#E1EFE6] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#14362B]">
            Trust &amp; Safety
          </p>
          <h2 className="mt-2 font-heading text-xl font-semibold text-[#14362B]">
            Identity Verification (NIN &amp; Selfie)
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#4A5550]">
            Verify your identity with your 11-digit Nigerian NIN and a selfie photo to unlock
            the <strong className="text-[#14362B]">Verified Member</strong> badge and organize community{' '}
            <strong className="text-[#14362B]">Group Trips</strong>. Personal trips remain open to all email-verified
            accounts.
          </p>
        </div>

        {!loading && status === 'verified' && <VerifiedUserBadge />}
        {!loading && status === 'pending' && (
          <span className="rounded-full bg-[#FDF3DC] px-3 py-1 text-xs font-semibold text-[#8A5A00]">
            Pending Review
          </span>
        )}
        {!loading && status === 'rejected' && (
          <span className="rounded-full bg-[#FDECE8] px-3 py-1 text-xs font-semibold text-[#B83B1D]">
            Verification Rejected
          </span>
        )}
      </div>

      {notice && (
        <div
          role="status"
          className="mt-4 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-3 text-sm text-[#14362B]"
        >
          {notice}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-4 h-16 animate-pulse rounded-2xl bg-[#ECE7DC]" />
      ) : (
        <>
          {status === 'verified' && (
            <div className="mt-4 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6]/70 p-4 text-sm text-[#14362B]">
              <p className="font-semibold text-[#14362B]">
                Your identity is verified.
              </p>
              <p className="mt-1 text-[#4A5550]">
                You have unlocked your <strong className="text-[#14362B]">Verified Member</strong> badge and can organize
                community group trips across Tafera.
                {verification?.maskedNin ? ` Verified NIN: ${verification.maskedNin}.` : ''}
              </p>
            </div>
          )}

          {status === 'pending' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8D5A3] bg-[#FDF3DC]/80 p-4 text-sm">
              <div>
                <p className="font-semibold text-[#8A5A00]">
                  Your NIN ({verification?.maskedNin || 'submitted'}) and selfie are under review.
                </p>
                <p className="mt-1 text-[#4A5550]">
                  An administrator will review your submission shortly. Your raw NIN and selfie
                  are never displayed publicly.
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowResubmit((open) => !open)}
                className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                {showResubmit ? 'Cancel update' : 'Resubmit documents'}
              </Button>
            </div>
          )}

          {status === 'rejected' && (
            <div className="mt-4 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] p-4 text-sm">
              <p className="font-semibold text-[#B83B1D]">
                Action needed — previous verification was not approved:
              </p>
              <p className="mt-1 text-[#4A5550]">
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
                  className="mb-1.5 block text-sm font-medium text-[#14362B]"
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
                <p className="mt-1.5 text-xs text-[#4A5550]">
                  Hashed securely on submission; only the last 4 digits are visible to admins.
                </p>
              </div>

              <div>
                <label
                  htmlFor="identity-selfie"
                  className="mb-1.5 block text-sm font-medium text-[#14362B]"
                >
                  Selfie Verification Photo
                </label>
                <input
                  id="identity-selfie"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="user"
                  onChange={(e) => setSelfieFile(e.target.files?.[0] || null)}
                  className="block w-full text-sm text-[#4A5550] file:mr-3 file:rounded-full file:border file:border-[#E8E4DA] file:bg-white file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-[#14362B] hover:file:bg-[#E1EFE6]"
                />
                {selfiePreview && (
                  <img
                    src={selfiePreview}
                    alt="Identity verification selfie preview"
                    className="mt-3 h-28 w-28 rounded-2xl border border-[#E8E4DA] object-cover shadow-sm"
                  />
                )}
              </div>

              <p className="rounded-2xl border border-[#E8E4DA] bg-white px-4 py-3 text-xs leading-relaxed text-[#4A5550]">
                Your NIN and selfie are used solely to verify your identity and are never
                displayed publicly or shared with advertisers. Read our{' '}
                <a
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                >
                  Privacy Policy
                </a>
                .
              </p>

              <Button
                type="submit"
                disabled={submitting}
                className="rounded-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
              >
                {submitting ? 'Submitting verification...' : 'Submit NIN & Selfie for Verification'}
              </Button>
            </form>
          )}
        </>
      )}
    </section>
  )
}
