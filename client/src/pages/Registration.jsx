import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { PasswordInput } from '../components/common/PasswordInput'
import GoogleAuthButton from '../components/auth/GoogleAuthButton'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchCsrfToken,
  getPendingAction,
  clearPendingAction,
} from '../services/auth'
import { getErrorMessage, getFieldErrors } from '../services/errors'
import {
  buildAuthLinkWithRedirect,
  getSafeRedirectPath,
} from '../utils/safeRedirect'

export default function Registration() {
  const [form, setForm] = useState({ fullName: '', email: '', password: '' })
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [csrfToken, setCsrfToken] = useState(null)
  const [pendingAction, setPendingAction] = useState(null)
  const [registrationComplete, setRegistrationComplete] = useState(false)
  const [emailVerificationSent, setEmailVerificationSent] = useState(null)
  const [resendMessage, setResendMessage] = useState(null)
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { register: authRegister, resendVerification: authResendVerification } = useAuth()
  const safeRedirect = getSafeRedirectPath(searchParams.get('redirect'))

  useEffect(() => {
    const action = getPendingAction()
    if (action) {
      setPendingAction(action)
    }
    fetchCsrfToken()
      .then((token) => setCsrfToken(token))
      .catch(() => {
        // CSRF fetch failure is non-fatal; registration will still attempt
      })
  }, [])

  const refreshCsrf = async () => {
    try {
      const token = await fetchCsrfToken()
      setCsrfToken(token)
    } catch {
      // Non-fatal
    }
  }

  const validate = () => {
    const { fullName, email, password } = form
    if (!fullName || fullName.trim().length < 2) {
      return 'Full name must be at least 2 characters long.'
    }
    if (
      !email ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      return 'Enter a valid email address.'
    }
    if (!password || password.length < 12) {
      return 'Password must be at least 12 characters long.'
    }
    if (!acceptedTerms) {
      return {
        field: 'acceptedTerms',
        message: 'You must agree to the Terms of Service and Privacy Policy to create an account.',
      }
    }
    return null
  }

  const handleChange = (field) => (e) => {
    setForm({ ...form, [field]: e.target.value })
    setError(null)
    setFieldErrors({})
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setFieldErrors({})

    const validationError = validate()
    if (validationError) {
      if (typeof validationError === 'string') {
        setError(validationError)
      } else if (validationError.field) {
        setFieldErrors({ [validationError.field]: validationError.message })
      } else {
        setError(validationError.message)
      }
      setLoading(false)
      return
    }

    try {
      if (!csrfToken) {
        await refreshCsrf()
      }
      const response = await authRegister({
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        acceptedTerms: true,
      })

      // Registration creates an authenticated session and attempts to send a
      // verification email. The backend confirms whether delivery succeeded.
      setEmailVerificationSent(response.emailVerificationSent === true)
      setRegistrationComplete(true)
      setLoading(false)
    } catch (err) {
      setError(getErrorMessage(err))
      setFieldErrors(
        Object.fromEntries(
          getFieldErrors(err).map((fe) => [fe.field, fe.message])
        )
      )
      setLoading(false)
      await refreshCsrf()
    }
  }

  const getFieldError = (field) => fieldErrors[field]

  if (registrationComplete) {
    return (
      <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full flex-col justify-center px-4 py-12 sm:px-6 sm:py-16 md:max-w-[460px] md:px-0">
        <div className="text-center">
          <h2 className="text-2xl font-heading font-bold text-tafera-text">
            Account created!
          </h2>
          <p className="mt-2 text-tafera-text-muted">
            Your account has been created. Please verify your email address to
            access all features.
          </p>
          <p className="mt-2 text-sm text-tafera-text-muted">
            {emailVerificationSent ? (
              <>
                Verification email sent to{' '}
                <span className="font-semibold text-tafera-text">
                  {form.email.trim().toLowerCase()}
                </span>.
              </>
            ) : (
              'Your account was created, but we could not send the verification email.'
            )}
            </p>
          {!emailVerificationSent && (
            <div className="mt-4 p-3 rounded-md bg-red-500/10 border border-red-500/30 text-tafera-text text-sm">
              You can request another verification email below.
            </div>
          )}
          {error && (
            <div className="mt-4 p-3 rounded-md bg-red-500/10 border border-red-500/30 text-tafera-text text-sm">
              {error}
            </div>
          )}
          {resendMessage && (
            <div
              role={resendMessage.type === 'success' ? 'status' : 'alert'}
              className={`mt-4 p-3 rounded-md border text-sm text-tafera-text ${resendMessage.type === 'success' ? 'bg-tafera-primary/10 border-tafera-primary/30' : 'bg-red-500/10 border-red-500/30'}`}
            >
              {resendMessage.text}
            </div>
          )}
          <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
            <Button
              onClick={async () => {
                setLoading(true)
                setError(null)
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
                  setResendMessage({
                    type: 'error',
                    text: getErrorMessage(err),
                  })
                }
                setLoading(false)
              }}
              disabled={loading}
              variant="outline"
              className="w-full sm:w-auto"
            >
              {loading ? 'Sending...' : 'Resend verification email'}
            </Button>
            <Button
              variant="ghost"
              className="w-full sm:w-auto"
              onClick={() => {
                if (pendingAction) clearPendingAction()
                navigate(
                  safeRedirect ||
                    getSafeRedirectPath(pendingAction?.returnTo) ||
                    '/',
                )
              }}
            >
              {safeRedirect || pendingAction ? 'Continue' : 'Continue to home'}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full flex-col justify-center px-4 py-8 sm:px-6 sm:py-12 md:max-w-[460px] md:px-0 lg:py-16">
      <div className="mb-6 text-center sm:mb-8">
        <p className="inline-flex rounded-full bg-tafera-primary/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">Join the community</p>
        <h1 className="mt-3 text-2xl font-heading font-bold text-tafera-text sm:mt-4 sm:text-4xl">
          Create an account
        </h1>
        <p className="mx-auto mt-2.5 max-w-md text-sm text-tafera-text-muted sm:mt-3 sm:text-base">
          Join Tafera and start planning your journeys.
        </p>
      </div>

      {error && (
        <div className="mb-6 p-3 rounded-md bg-red-500/10 border border-red-500/30 text-tafera-text text-sm">
          {error}
        </div>
      )}

      <form
        className="space-y-6 rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft sm:p-10 md:space-y-6 md:p-8 [&_label]:text-sm sm:[&_label]:text-base"
        onSubmit={handleSubmit}
      >
        <GoogleAuthButton
          disabled={loading}
          redirectTo={safeRedirect}
          onError={setError}
        />

        <div className="relative flex items-center" aria-hidden="true">
          <div className="w-full border-t border-tafera-border" />
          <span className="shrink-0 bg-tafera-surface px-3 text-xs font-medium uppercase tracking-wider text-tafera-text-muted">
            or
          </span>
          <div className="w-full border-t border-tafera-border" />
        </div>

        <div>
          <label htmlFor="fullName" className="mb-2 block font-medium text-tafera-text">
            Full name
          </label>
          <input
            id="fullName"
            type="text"
            autoComplete="name"
            required
            value={form.fullName}
            onChange={handleChange('fullName')}
            className={`h-14 w-full rounded-lg border border-tafera-border bg-tafera-card px-4 text-base text-tafera-text placeholder:text-tafera-text-muted focus:ring-2 focus:ring-tafera-primary focus:border-tafera-primary outline-none transition-colors ${
              getFieldError('fullName') ? 'border-red-500 focus:ring-red-500 focus:border-red-500' : ''
            }`}
            placeholder="Ada Lovelace"
            aria-invalid={Boolean(getFieldError('fullName'))}
            aria-describedby={getFieldError('fullName') ? 'fullName-error' : undefined}
          />
          {getFieldError('fullName') && (
            <p id="fullName-error" className="mt-1 text-sm text-red-500">
              {getFieldError('fullName')}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="email" className="mb-2 block font-medium text-tafera-text">
            Email address
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={handleChange('email')}
            className={`h-14 w-full rounded-lg border border-tafera-border bg-tafera-card px-4 text-base text-tafera-text placeholder:text-tafera-text-muted focus:ring-2 focus:ring-tafera-primary focus:border-tafera-primary outline-none transition-colors ${
              getFieldError('email') ? 'border-red-500 focus:ring-red-500 focus:border-red-500' : ''
            }`}
            placeholder="you@example.com"
            aria-invalid={Boolean(getFieldError('email'))}
            aria-describedby={getFieldError('email') ? 'email-error' : undefined}
          />
          {getFieldError('email') && (
            <p id="email-error" className="mt-1 text-sm text-red-500">
              {getFieldError('email')}
            </p>
          )}
        </div>
        <div>
          <PasswordInput
            id="password"
            value={form.password}
            onChange={handleChange('password')}
            autoComplete="new-password"
            className="h-14 text-base"
            required
            placeholder="••••••••"
            label="Password"
            aria-invalid={Boolean(getFieldError('password'))}
            aria-describedby={getFieldError('password') ? 'password-error' : undefined}
          />
          {getFieldError('password') && (
            <p id="password-error" className="mt-1 text-sm text-red-500">
              {getFieldError('password')}
            </p>
          )}
        </div>
        <div>
          <label
            htmlFor="acceptedTerms"
            className="flex cursor-pointer items-start gap-3 text-sm text-tafera-text-muted"
          >
            <input
              id="acceptedTerms"
              type="checkbox"
              required
              checked={acceptedTerms}
              onChange={(e) => {
                setAcceptedTerms(e.target.checked)
                setError(null)
                setFieldErrors((current) => {
                  if (!current.acceptedTerms) return current
                  const next = { ...current }
                  delete next.acceptedTerms
                  return next
                })
              }}
              aria-invalid={Boolean(getFieldError('acceptedTerms'))}
              aria-describedby={
                getFieldError('acceptedTerms') ? 'acceptedTerms-error' : undefined
              }
              className="mt-1 h-4 w-4 shrink-0 rounded border-tafera-border accent-tafera-primary focus:ring-2 focus:ring-tafera-primary"
            />
            <span className="text-sm leading-relaxed">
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
          {getFieldError('acceptedTerms') && (
            <p id="acceptedTerms-error" role="alert" className="mt-1.5 text-sm text-red-500">
              {getFieldError('acceptedTerms')}
            </p>
          )}
        </div>
        <Button
          type="submit"
          variant="primary"
          className="min-h-14 w-full text-base"
          disabled={loading}
        >
          {loading ? 'Creating account...' : 'Create account'}
        </Button>
        <p className="mt-4 text-sm text-center text-tafera-text-muted">
          Already have an account?{' '}
          <Link
            to={buildAuthLinkWithRedirect('/login', safeRedirect)}
            className="font-medium text-tafera-primary hover:underline"
          >
            Log in
          </Link>
        </p>
      </form>

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4 sm:mt-10">
        <div className="flex items-center gap-3 text-xs text-tafera-text-muted">
          <Link to="/privacy" className="transition-colors hover:text-tafera-primary hover:underline">
            Privacy Policy
          </Link>
          <span aria-hidden="true">·</span>
          <Link to="/terms" className="transition-colors hover:text-tafera-primary hover:underline">
            Terms of Service
          </Link>
        </div>
        <Link to="/">
          <Button variant="ghost">Back to home</Button>
        </Link>
      </div>
    </div>
  )
}
