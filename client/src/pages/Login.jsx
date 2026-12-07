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
    <section className="w-full bg-[#FAF8F3]">
      <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full flex-col justify-center px-4 py-8 sm:px-6 sm:py-12 md:max-w-[468px] md:px-0 lg:py-16">
        <div className="mb-6 text-center sm:mb-8">
          <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
            Welcome back
          </p>
          <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl">
            Log in
          </h1>
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#4A5550] sm:mt-3 sm:text-base">
            Sign in to your Tafera account to continue.
          </p>
        </div>

        {pendingAction && (
          <div className="mb-6 rounded-2xl border border-[#E8E4DA] bg-white p-4 shadow-sm">
            <p className="text-sm leading-relaxed text-[#4A5550]">
              You were trying to{' '}
              <span className="font-semibold text-[#14362B]">
                {pendingAction.actionLabel || pendingAction.action}
              </span>
              {pendingAction.entityName && (
                <span className="font-semibold text-[#14362B]">
                  {' '}for &quot;{pendingAction.entityName}&quot;
                </span>
              )}
              . Sign in to continue.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-[#F26744]/30 bg-[#FEF2EE] px-4 py-3 text-sm text-[#9A2F16]"
          >
            {error}
          </div>
        )}

        <form
          className="space-y-6 rounded-2xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:rounded-3xl sm:p-10 md:space-y-6 [&_label]:text-sm sm:[&_label]:text-base"
          onSubmit={handleLogin}
        >
          <GoogleAuthButton
            disabled={loading}
            redirectTo={safeRedirect}
            onError={setError}
          />

          <div className="relative flex items-center" aria-hidden="true">
            <div className="w-full border-t border-[#E8E4DA]" />
            <span className="shrink-0 bg-white px-3 text-xs font-medium uppercase tracking-widest text-[#4A5550]/80">
              or
            </span>
            <div className="w-full border-t border-[#E8E4DA]" />
          </div>

          <div>
            <label htmlFor="email" className="mb-2 block font-medium text-[#14362B]">
              Email address
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              className={`h-14 w-full rounded-xl border border-[#E8E4DA] bg-white px-4 text-base text-[#14362B] placeholder:text-[#4A5550]/60 outline-none transition-colors focus:border-[#14362B] focus:ring-2 focus:ring-[#14362B]/15 ${
                getFieldError('email') ? 'border-[#DF5633] focus:border-[#DF5633] focus:ring-[#F26744]/20' : ''
              }`}
              placeholder="you@example.com"
              aria-invalid={Boolean(getFieldError('email'))}
              aria-describedby={getFieldError('email') ? 'email-error' : undefined}
            />
            {getFieldError('email') && (
              <p id="email-error" className="mt-1.5 text-sm text-[#C84A2A]">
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
              className={`h-14 text-base ${
                getFieldError('password') ? 'border-[#DF5633] focus:border-[#DF5633] focus:ring-[#F26744]/20' : ''
              }`}
              required
              placeholder="••••••••"
              aria-invalid={Boolean(getFieldError('password'))}
              aria-describedby={getFieldError('password') ? 'password-error' : undefined}
            />
            {getFieldError('password') && (
              <p id="password-error" className="mt-1.5 text-sm text-[#C84A2A]">
                {getFieldError('password')}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-[#4A5550] sm:text-base">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-[#E8E4DA] accent-[#14362B] focus:ring-[#14362B]"
              />
              Remember me
            </label>
            <Link to="/" className="text-sm font-medium text-[#14362B] transition-colors hover:text-[#F26744] hover:underline sm:text-base">
              Forgot password?
            </Link>
          </div>
          <Button
            type="submit"
            variant="accent"
            className="min-h-14 w-full rounded-full bg-[#F26744] text-base font-semibold text-white shadow-sm hover:bg-[#DF5633]"
            disabled={loading}
          >
            {loading ? 'Signing in...' : 'Log in'}
          </Button>
          <p className="mt-4 text-center text-sm text-[#4A5550] sm:text-base">
            Don&apos;t have an account?{' '}
            <Link
              to={buildAuthLinkWithRedirect('/register', safeRedirect)}
              className="font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
            >
              Create an account
            </Link>
          </p>
        </form>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-xs text-[#4A5550]">
            <Link to="/privacy" className="transition-colors hover:text-[#14362B] hover:underline">
              Privacy Policy
            </Link>
            <span aria-hidden="true">·</span>
            <Link to="/terms" className="transition-colors hover:text-[#14362B] hover:underline">
              Terms of Service
            </Link>
          </div>
          <Link to="/">
            <Button
              variant="outline"
              className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              Back to home
            </Button>
          </Link>
        </div>
      </div>
    </section>
  )
}
