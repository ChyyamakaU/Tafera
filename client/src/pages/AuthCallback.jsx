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
      <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full max-w-[460px] flex-col justify-center px-4 py-12 text-center">
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-tafera-border bg-tafera-surface p-8 shadow-soft"
        >
          <div
            aria-hidden="true"
            className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-tafera-border border-t-tafera-primary"
          />
          <h1 className="mt-5 font-heading text-xl font-bold text-tafera-text">
            Signing you in with Google...
          </h1>
          <p className="mt-2 text-sm text-tafera-text-muted">
            Please wait while we verify your account and set up your Tafera session.
          </p>
        </div>
      </div>
    )
  }

  if (status === 'consent') {
    const displayName = profile?.name || 'Tafera Traveller'
    const initials = displayName.slice(0, 1).toUpperCase()

    return (
      <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full max-w-[460px] flex-col justify-center px-4 py-10">
        <div className="mb-6 text-center">
          <p className="inline-flex rounded-full bg-tafera-primary/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
            One last step
          </p>
          <h1 className="mt-3 font-heading text-2xl font-bold text-tafera-text sm:text-3xl">
            Complete your Tafera account
          </h1>
          <p className="mt-2 text-sm text-tafera-text-muted">
            Review and accept our legal terms to finish creating your account with Google.
          </p>
        </div>

        <div className="rounded-2xl border border-tafera-border bg-tafera-surface p-6 shadow-soft sm:p-8">
          {profile && (
            <div className="mb-6 flex items-center gap-3.5 rounded-xl border border-tafera-border bg-tafera-card p-4">
              {profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={displayName}
                  className="h-11 w-11 shrink-0 rounded-full object-cover"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-tafera-primary/15 text-base font-bold text-tafera-primary"
                >
                  {initials}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-tafera-text">
                  {displayName}
                </p>
                {profile.email && (
                  <p className="truncate text-xs text-tafera-text-muted">
                    {profile.email}
                  </p>
                )}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-tafera-text"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleConsentSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="oauth-accepted-terms"
                className="flex cursor-pointer items-start gap-3 text-sm text-tafera-text-muted"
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
                  className="mt-1 h-4 w-4 shrink-0 rounded border-tafera-border accent-tafera-primary focus:ring-2 focus:ring-tafera-primary"
                />
                <span className="leading-relaxed">
                  I agree to the{' '}
                  <Link
                    to="/terms"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-tafera-primary hover:underline"
                  >
                    Terms of Service
                  </Link>{' '}
                  and{' '}
                  <Link
                    to="/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-tafera-primary hover:underline"
                  >
                    Privacy Policy
                  </Link>
                </span>
              </label>
              {consentError && (
                <p
                  id="oauth-consent-error"
                  role="alert"
                  className="mt-1.5 text-sm text-red-500"
                >
                  {consentError}
                </p>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              className="min-h-12 w-full text-base"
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
              className="text-sm font-medium text-tafera-text-muted transition-colors hover:text-tafera-primary hover:underline"
            >
              Cancel and return to login
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full max-w-[460px] flex-col justify-center px-4 py-12 text-center">
      <div
        role="alert"
        className="rounded-2xl border border-red-500/30 bg-tafera-surface p-8 shadow-soft"
      >
        <h1 className="font-heading text-2xl font-bold text-tafera-text">
          Google sign-in failed
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-tafera-text-muted">
          {error || 'We could not complete your Google sign-in. Please try again.'}
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link to="/login">
            <Button variant="primary" className="w-full sm:w-auto">
              Back to login
            </Button>
          </Link>
          <Link to="/register">
            <Button variant="outline" className="w-full sm:w-auto">
              Create account with email
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
