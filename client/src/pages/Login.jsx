import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Button } from '../components/common/Button'
import { PasswordInput } from '../components/common/PasswordInput'
import GoogleAuthButton from '../components/auth/GoogleAuthButton'
import { useAuth } from '../contexts/AuthContext'
import { getPendingAction, clearPendingAction } from '../services/auth'
import { getErrorMessage, getFieldErrors } from '../services/errors'
import {
  buildAuthLinkWithRedirect,
  getSafeRedirectPath,
} from '../utils/safeRedirect'

export default function Login() {
  const [pendingAction, setPendingAction] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [password, setPassword] = useState('')
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { login: authLogin } = useAuth()
  const safeRedirect = getSafeRedirectPath(searchParams.get('redirect'))

  useEffect(() => {
    const action = getPendingAction()
    if (action) {
      setPendingAction(action)
      clearPendingAction()
    }
  }, [])

  const validate = () => {
    const email = document.getElementById('email')?.value

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return 'Enter a valid email address.'
    }
    if (!password || password.length < 1) {
      return 'Password is required.'
    }
    return null
  }

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setFieldErrors({})

    const validationError = validate()
    if (validationError) {
      setError(validationError)
      setLoading(false)
      return
    }

    const email = document.getElementById('email').value.trim().toLowerCase()

    try {
      const response = await authLogin({ email, password })

      const safePendingReturn = getSafeRedirectPath(pendingAction?.returnTo)
      const targetAfterAuth = safeRedirect || safePendingReturn

      if (
        response?.user?.emailVerified &&
        response?.user?.onboardingCompleted === false
      ) {
        navigate(buildAuthLinkWithRedirect('/onboarding', targetAfterAuth), {
          replace: true,
        })
      } else if (safeRedirect) {
        navigate(safeRedirect, { replace: true })
      } else if (safePendingReturn) {
        navigate(safePendingReturn)
      } else {
        navigate('/social')
      }
    } catch (err) {
      // Preserve the backend's response message for actionable login errors;
      // map only client-side/network failures to a friendly connection message.
      setError(err.status ? err.message : getErrorMessage(err))
      setFieldErrors(
        Object.fromEntries(
          getFieldErrors(err).map((fe) => [fe.field, fe.message])
        )
      )
      setLoading(false)
    }
  }

  const getFieldError = (field) => fieldErrors[field]

  return (
    <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full flex-col justify-center px-4 py-8 sm:px-6 sm:py-12 md:max-w-[460px] md:px-0 lg:py-16">
      <div className="mb-6 text-center sm:mb-8">
        <p className="inline-flex rounded-full bg-tafera-primary/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">Welcome back</p>
        <h1 className="mt-3 text-2xl font-heading font-bold text-tafera-text sm:mt-4 sm:text-4xl">
          Log in
        </h1>
        <p className="mx-auto mt-2.5 max-w-md text-sm text-tafera-text-muted sm:mt-3 sm:text-base">
          Sign in to your Tafera account to continue.
        </p>
      </div>

      {pendingAction && (
        <div className="mb-6 p-4 rounded-md border border-tafera-border bg-tafera-surface">
          <p className="text-sm text-tafera-text-muted">
            You were trying to{' '}
            <span className="font-semibold text-tafera-text">
              {pendingAction.actionLabel || pendingAction.action}
            </span>
            {pendingAction.entityName && (
              <span className="font-semibold text-tafera-text">
                for &quot;{pendingAction.entityName}&quot;
              </span>
            )}
            . Sign in to continue.
          </p>
        </div>
      )}

      {error && (
        <div className="mb-6 p-3 rounded-md bg-red-500/10 border border-red-500/30 text-tafera-text text-sm">
          {error}
        </div>
      )}

      <form
        className="space-y-6 rounded-2xl border border-tafera-border bg-tafera-surface p-5 shadow-soft sm:p-10 md:space-y-6 md:p-8 [&_label]:text-sm sm:[&_label]:text-base"
        onSubmit={handleLogin}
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
          <label htmlFor="email" className="mb-2 block font-medium text-tafera-text">
            Email address
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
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
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="h-14 text-base"
            required
            placeholder="••••••••"
            aria-invalid={Boolean(getFieldError('password'))}
            aria-describedby={getFieldError('password') ? 'password-error' : undefined}
          />
          {getFieldError('password') && (
            <p id="password-error" className="mt-1 text-sm text-red-500">
              {getFieldError('password')}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-tafera-text-muted sm:text-base">
            <input type="checkbox" className="rounded border-tafera-border text-tafera-primary focus:ring-tafera-primary" />
            Remember me
          </label>
          <Link to="/" className="text-sm text-tafera-primary hover:underline font-medium sm:text-base">
            Forgot password?
          </Link>
        </div>
        <Button
          type="submit"
          variant="primary"
          className="min-h-14 w-full text-base"
          disabled={loading}
        >
          {loading ? 'Signing in...' : 'Log in'}
        </Button>
        <p className="mt-4 text-center text-sm text-tafera-text-muted sm:text-base">
          Don&apos;t have an account?{' '}
          <Link
            to={buildAuthLinkWithRedirect('/register', safeRedirect)}
            className="font-medium text-tafera-primary hover:underline"
          >
            Create an account
          </Link>
        </p>
      </form>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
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
