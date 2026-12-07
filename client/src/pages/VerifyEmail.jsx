import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { Button } from '../components/common/Button'
import { getErrorMessage } from '../services/errors'
import { buildAuthLinkWithRedirect, getSafeRedirectPath } from '../utils/safeRedirect'

export default function VerifyEmail() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [verified, setVerified] = useState(false)
  const [resendLoading, setResendLoading] = useState(false)
  const [redirecting, setRedirecting] = useState(false)
  const [resendMessage, setResendMessage] = useState(null)
  const verificationAttempted = useRef(null)
  const {
    verifyEmail: authVerifyEmail,
    resendVerification: authResendVerification,
    isAuthenticated,
    isEmailVerified,
    isLoading: authIsLoading,
  } = useAuth()
  const navigate = useNavigate()

  const searchParams = new URLSearchParams(window.location.search)
  const token = searchParams.get('token')
  const safeRedirect = getSafeRedirectPath(searchParams.get('redirect'))

  useEffect(() => {
    if (!token) {
      setError('No verification token provided.')
      setLoading(false)
      return
    }

    if (verificationAttempted.current === token) return
    verificationAttempted.current = token
    setLoading(true)
    setError(null)

    authVerifyEmail({ token })
      .then((response) => {
        setVerified(true)
        setLoading(false)
        if (response?.user?.onboardingCompleted === false) {
          navigate(buildAuthLinkWithRedirect('/onboarding', safeRedirect), {
            replace: true,
          })
        }
      })
      .catch((err) => {
        setError(getErrorMessage(err))
        setLoading(false)
      })
    // The token defines the request. AuthProvider recreates its wrapper methods
    // on render, so including authVerifyEmail here would resubmit the token.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  // An already-verified account has nothing to verify. Send it home instead of
  // leaving it on the verification page. This only applies when there is no
  // pending token to verify, so the normal email-link verification flow still
  // shows its success screen. The redirect runs in an effect (not during
  // render) so the rules of hooks are never violated.
  useEffect(() => {
    if (!authIsLoading && isAuthenticated && isEmailVerified && !token) {
      setRedirecting(true)
    }
  }, [authIsLoading, isAuthenticated, isEmailVerified, token])

  useEffect(() => {
    if (redirecting) {
      navigate('/')
    }
  }, [redirecting, navigate])

  if (redirecting) {
    return null
  }

  const handleResend = async () => {
    setResendLoading(true)
    setResendMessage(null)
    try {
      const result = await authResendVerification()
      setResendMessage({
        type: 'success',
        text: result.sent
          ? 'Verification email sent. Check your inbox.'
          : 'Your email address is already verified.',
      })
    } catch (err) {
      setResendMessage({ type: 'error', text: getErrorMessage(err) })
    } finally {
      setResendLoading(false)
    }
  }

  if (loading) {
    return (
      <section className="w-full bg-[#FAF8F3]">
        <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full flex-col justify-center px-4 py-16 sm:px-6 md:max-w-[468px] md:px-0">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-8 text-center shadow-sm sm:p-10">
            <div
              aria-hidden="true"
              className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#E8E4DA] border-t-[#14362B]"
            />
            <h2 className="mt-5 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              Verifying email...
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5550]">
              Please wait while we verify your email address.
            </p>
          </div>
        </div>
      </section>
    )
  }

  if (verified) {
    return (
      <section className="w-full bg-[#FAF8F3]">
        <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full flex-col justify-center px-4 py-16 sm:px-6 md:max-w-[468px] md:px-0">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-8 text-center shadow-sm sm:p-10">
            <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Confirmed
            </span>
            <h2 className="mt-4 font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
              Email verified!
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Your email address has been verified. You can now access all features.
            </p>
            <div className="mt-7 flex justify-center">
              <Link to="/">
                <Button
                  variant="accent"
                  className="bg-[#F26744] px-7 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Go to home
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="w-full bg-[#FAF8F3]">
      <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full flex-col justify-center px-4 py-16 sm:px-6 md:max-w-[468px] md:px-0">
        <div className="rounded-3xl border border-[#E8E4DA] bg-white p-8 text-center shadow-sm sm:p-10">
          <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
            Email verification
          </span>
          <h2 className="mt-4 font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
            Verify email
          </h2>

          {error && (
            <div className="mt-5 rounded-2xl border border-[#F26744]/30 bg-[#FEF2EE] px-4 py-3 text-sm text-[#9A2F16]">
              {error}
            </div>
          )}

          {resendMessage && (
            <div
              role={resendMessage.type === 'success' ? 'status' : 'alert'}
              className={`mt-5 rounded-2xl border px-4 py-3 text-sm ${
                resendMessage.type === 'success'
                  ? 'border-[#14362B]/15 bg-[#E1EFE6] text-[#14362B]'
                  : 'border-[#F26744]/30 bg-[#FEF2EE] text-[#9A2F16]'
              }`}
            >
              {resendMessage.text}
            </div>
          )}

          {!error && (
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550]">
              Couldn&apos;t verify your email address. The link may be invalid or
              expired.
            </p>
          )}

          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            {isAuthenticated ? (
              <Button
                onClick={handleResend}
                disabled={resendLoading}
                variant="accent"
                className="w-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633] sm:w-auto"
              >
                {resendLoading ? 'Sending...' : 'Resend verification email'}
              </Button>
            ) : (
              <Link to="/login" className="w-full sm:w-auto">
                <Button
                  variant="accent"
                  className="w-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633] sm:w-auto"
                >
                  Sign in
                </Button>
              </Link>
            )}
            <Link to="/" className="w-full sm:w-auto">
              <Button
                variant="outline"
                className="w-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white sm:w-auto"
              >
                Back to home
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
