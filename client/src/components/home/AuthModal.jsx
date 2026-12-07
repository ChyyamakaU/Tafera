import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { setPendingAction } from '../../services/auth'

export default function SignInModal({
  isOpen,
  onClose,
  action,
  actionLabel,
  entityType,
  entityName,
}) {
  const [isMounted, setIsMounted] = useState(false)
  const navigate = useNavigate()

  // Animate in after mount so the modal doesn't flash open
  useState(() => {
    setIsMounted(true)
  })

  const handleClose = () => {
    onClose()
  }

  const handleSignIn = () => {
    if (isMounted) {
      setPendingAction(
        { action, entityType, entityName },
        window.location.pathname,
      )
      navigate('/login')
    }
  }

  const handleRegister = () => {
    if (isMounted) {
      setPendingAction(
        { action, entityType, entityName },
        window.location.pathname,
      )
      navigate('/register')
    }
  }

  return (
    <>
      {isOpen && (
        <>
          <div
            className="fixed inset-0 bg-[#14362B]/45 backdrop-blur-sm z-50"
            onClick={handleClose}
            aria-hidden="true"
          />
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="signin-modal-title"
          >
            <div
              className="relative w-full max-w-md"
            >
              <div className="rounded-3xl border border-[#E8E4DA] bg-white p-7 shadow-xl sm:p-8">
                <div className="mb-4 flex items-start justify-between gap-4">
                  <div>
                    <span className="mb-2.5 inline-flex items-center rounded-full bg-[#E1EFE6] px-3 py-1 font-nav text-[11px] font-semibold uppercase tracking-widest text-[#14362B]">
                      Tafera community
                    </span>
                    <h2 id="signin-modal-title" className="font-heading text-xl font-semibold tracking-tight text-[#14362B] sm:text-2xl">
                      Sign in to {actionLabel}
                    </h2>
                  </div>
                  <button
                    onClick={handleClose}
                    className="rounded-full p-1.5 text-[#4A5550] transition-colors hover:bg-[#FAF8F3] hover:text-[#14362B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20"
                    aria-label="Close"
                  >
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      viewBox="0 0 24 24"
                      strokeWidth="1.5"
                      stroke="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                </div>
                <p className="mb-6 text-sm leading-relaxed text-[#4A5550]">
                  {action === 'join' &&
                    `Sign in to request to join this trip. The organiser reviews every request.`}
                  {action === 'create_trip' &&
                    `Sign in to create a trip. You will need Verified Organiser status before the trip can be published.`}
                  {action === 'create_story' &&
                    `Sign in to share your story with the Tafera community.`}
                  {action === 'interact' &&
                    `Sign in to like, comment, save or follow.`}
                </p>
                <div className="flex flex-col gap-3">
                  <button
                    onClick={handleSignIn}
                    className="w-full flex items-center justify-center gap-2 rounded-full bg-[#F26744] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F26744]"
                  >
                    Sign in
                  </button>
                  <button
                    onClick={handleRegister}
                    className="w-full flex items-center justify-center gap-2 rounded-full border border-[#E8E4DA] bg-white px-5 py-3 text-sm font-medium text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20"
                  >
                    Create an account
                  </button>
                </div>
                <p className="mt-6 text-center text-xs text-[#4A5550]">
                  Already have an account?{' '}
                  <button
                    onClick={handleSignIn}
                    className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                  >
                    Sign in here
                  </button>
                </p>
                <p className="mx-auto mt-4 max-w-md text-center text-xs leading-relaxed text-[#4A5550]/80">
                  Signing in requires a session cookie. After you sign in, you
                  will be returned to this page so you can complete your action.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </>
  )
}
