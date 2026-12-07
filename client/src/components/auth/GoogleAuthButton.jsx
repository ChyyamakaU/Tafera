import { useState } from 'react'
import { setOAuthRedirect, signInWithGoogle } from '../../lib/supabase'

export default function GoogleAuthButton({
  disabled = false,
  redirectTo = null,
  onError,
}) {
  const [submitting, setSubmitting] = useState(false)

  const handleClick = async () => {
    if (disabled || submitting) return
    setSubmitting(true)
    onError?.(null)

    try {
      setOAuthRedirect(redirectTo)
      await signInWithGoogle()
    } catch (err) {
      setSubmitting(false)
      onError?.(err?.message || 'Unable to start Google sign-in. Please try again.')
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || submitting}
      className="flex min-h-14 w-full items-center justify-center gap-3 rounded-full border border-[#E8E4DA] bg-white px-5 text-base font-medium text-[#14362B] shadow-sm transition-all hover:border-[#14362B]/30 hover:bg-[#FAF8F3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <svg
        className="h-5 w-5 shrink-0"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.38-2.29V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
        />
        <path
          fill="#EA4335"
          d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.94 1.19 15.23 0 12 0 7.31 0 3.25 2.69 1.28 6.61l4 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
        />
      </svg>
      <span>{submitting ? 'Redirecting to Google...' : 'Continue with Google'}</span>
    </button>
  )
}
