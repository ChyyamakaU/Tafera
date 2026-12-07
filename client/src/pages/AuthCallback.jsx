import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { useAuth } from '../contexts/AuthContext'
import {
  clearSupabaseSession,
  consumeOAuthRedirect,
  getOAuthAccessToken,
} from '../lib/supabase'
import {
  clearPendingAction,
  getPendingAction,
} from '../services/auth'
import { getErrorMessage } from '../services/errors'
import {
  buildAuthLinkWithRedirect,
  getSafeRedirectPath,
} from '../utils/safeRedirect'

const extractOAuthErrorFromUrl = (search, hash) => {
  const searchParams = new URLSearchParams(search || '')
  const hashParams = new URLSearchParams((hash || '').replace(/^#/, ''))

  const code = searchParams.get('error') || hashParams.get('error')
  const description =
    searchParams.get('error_description') || hashParams.get('error_description')

  if (!code && !description) return null
  if (code === 'access_denied') {
    return 'Google sign-in was cancelled. You can try again or sign in with email and password.'
  }
  return description || 'Google sign-in could not be completed. Please try again.'
}

export default function AuthCallback() {
  const location = useLocation()
  const navigate = useNavigate()
  const { loginWithGoogle } = useAuth()

  const [status, setStatus] = useState('loading') // 'loading' | 'consent' | 'error'
  const [error, setError] = useState(null)
  const [accessToken, setAccessToken] = useState(null)
  const [profile, setProfile] = useState(null)
  const [acceptedConsent, setAcceptedConsent] = useState(false)
  const [consentError, setConsentError] = useState(null)
  const [submittingConsent, setSubmittingConsent] = useState(false)

  const startedRef = useRef(false)

  const finishAuthentication = async (response) => {
    await clearSupabaseSession()

    const safeOAuthRedirect = getSafeRedirectPath(consumeOAuthRedirect())
    const pendingAction = getPendingAction()
    if (pendingAction) clearPendingAction()
    const safePendingReturn = getSafeRedirectPath(pendingAction?.returnTo)
    const targetAfterAuth = safeOAuthRedirect || safePendingReturn

    if (response?.isNewUser || response?.user?.onboardingCompleted === false) {
      navigate(buildAuthLinkWithRedirect('/onboarding', targetAfterAuth), {
        replace: true,
      })
      return
    }

    if (targetAfterAuth) {
      navigate(targetAfterAuth, { replace: true })
      return
    }

    navigate('/feed', { replace: true })
  }

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    let active = true

    const completeOAuth = async () => {
      const urlError = extractOAuthErrorFromUrl(location.search, location.hash)
      if (urlError) {
        if (active) {
          setError(urlError)
          setStatus('error')
        }
        return
      }

      try {
        const token = await getOAuthAccessToken(location.search)
        if (!token) {
          if (active) {
            setError(
              'We could not find a Google sign-in session. Please try signing in again.',
            )
            setStatus('error')
          }
          return
        }

        const response = await loginWithGoogle({ accessToken: token })
        if (!active) return

        if (response?.needsConsent) {
          setAccessToken(token)
          setProfile(response.profile || null)
          setStatus('consent')
          return
        }

        if (response?.user) {
          await finishAuthentication(response)
          return
        }

        setError('Unable to complete Google sign-in. Please try again.')
        setStatus('error')
      } catch (err) {
        if (!active) return
        setError(getErrorMessage(err))
        setStatus('error')
      }
    }

    completeOAuth()

    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleConsentSubmit = async (event) => {
    event.preventDefault()
    setConsentError(null)
    setError(null)

    if (!acceptedConsent) {
      setConsentError(
        'You must agree to the Terms of Service and Privacy Policy to create an account.',
      )
      return
    }

    setSubmittingConsent(true)
    try {
      const response = await loginWithGoogle({
        accessToken,
        acceptedTerms: true,
        acceptedPrivacy: true,
      })
      if (response?.user) {
        await finishAuthentication(response)
        return
      }
      setError('Unable to complete your registration. Please try again.')
      setSubmittingConsent(false)
    } catch (err) {
      setError(getErrorMessage(err))
      setSubmittingConsent(false)
    }
  }

  if (status === 'loading') {
    return (
      <section className="w-full bg-[#FAF8F3]">
        <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full max-w-[468px] flex-col justify-center px-4 py-12 text-center">
          <div
            role="status"
            aria-live="polite"
            className="rounded-3xl border border-[#E8E4DA] bg-white p-8 shadow-sm sm:p-10"
          >
            <div
              aria-hidden="true"
              className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-[#E8E4DA] border-t-[#14362B]"
            />
            <h1 className="mt-5 font-heading text-xl font-semibold tracking-tight text-[#14362B] sm:text-2xl">
              Signing you in with Google...
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5550]">
              Please wait while we verify your account and set up your Tafera session.
            </p>
          </div>
        </div>
      </section>
    )
  }

  if (status === 'consent') {
    const displayName = profile?.name || 'Tafera Traveller'
    const initials = displayName.slice(0, 1).toUpperCase()

    return (
      <section className="w-full bg-[#FAF8F3]">
        <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full max-w-[468px] flex-col justify-center px-4 py-10">
          <div className="mb-6 text-center">
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              One last step
            </p>
            <h1 className="mt-4 font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
              Complete your Tafera account
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#4A5550]">
              Review and accept our legal terms to finish creating your account with Google.
            </p>
          </div>

          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8">
            {profile && (
              <div className="mb-6 flex items-center gap-3.5 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={displayName}
                    className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E1EFE6] text-base font-bold text-[#14362B]"
                  >
                    {initials}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#14362B]">
                    {displayName}
                  </p>
                  {profile.email && (
                    <p className="truncate text-xs text-[#4A5550]">
                      {profile.email}
                    </p>
                  )}
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-2xl border border-[#F26744]/30 bg-[#FEF2EE] px-4 py-3 text-sm text-[#9A2F16]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleConsentSubmit} className="space-y-5">
              <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/75 p-4">
                <label
                  htmlFor="oauth-accepted-terms"
                  className="flex cursor-pointer items-start gap-3 text-sm text-[#4A5550]"
                >
                  <input
                    id="oauth-accepted-terms"
                    type="checkbox"
                    checked={acceptedConsent}
                    onChange={(e) => {
                      setAcceptedConsent(e.target.checked)
                      setConsentError(null)
                    }}
                    aria-invalid={Boolean(consentError)}
                    aria-describedby={consentError ? 'oauth-consent-error' : undefined}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-[#E8E4DA] accent-[#14362B] focus:ring-2 focus:ring-[#14362B]"
                  />
                  <span className="leading-relaxed">
                    I agree to the{' '}
                    <Link
                      to="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                    >
                      Terms of Service
                    </Link>{' '}
                    and{' '}
                    <Link
                      to="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                    >
                      Privacy Policy
                    </Link>
                  </span>
                </label>
                {consentError && (
                  <p
                    id="oauth-consent-error"
                    role="alert"
                    className="mt-2 text-sm text-[#C84A2A]"
                  >
                    {consentError}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                variant="accent"
                className="min-h-12 w-full rounded-full bg-[#F26744] text-base font-semibold text-white shadow-sm hover:bg-[#DF5633]"
                disabled={submittingConsent}
              >
                {submittingConsent ? 'Creating your account...' : 'Create account & continue'}
              </Button>
            </form>

            <div className="mt-5 text-center">
              <Link
                to="/login"
                onClick={() => {
                  void clearSupabaseSession()
                }}
                className="text-sm font-medium text-[#4A5550] transition-colors hover:text-[#14362B] hover:underline"
              >
                Cancel and return to login
              </Link>
            </div>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="w-full bg-[#FAF8F3]">
      <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full max-w-[468px] flex-col justify-center px-4 py-12 text-center">
        <div
          role="alert"
          className="rounded-3xl border border-[#F26744]/30 bg-white p-8 shadow-sm sm:p-10"
        >
          <span className="inline-flex items-center rounded-full bg-[#FEF2EE] px-3.5 py-1 font-nav text-xs font-semibold uppercase tracking-widest text-[#9A2F16]">
            Sign-in interrupted
          </span>
          <h1 className="mt-4 font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
            Google sign-in failed
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#4A5550]">
            {error || 'We could not complete your Google sign-in. Please try again.'}
          </p>
          <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/login">
              <Button
                variant="accent"
                className="w-full bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633] sm:w-auto"
              >
                Back to login
              </Button>
            </Link>
            <Link to="/register">
              <Button
                variant="outline"
                className="w-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white sm:w-auto"
              >
                Create account with email
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
