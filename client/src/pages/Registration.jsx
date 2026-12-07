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
      <section className="w-full bg-[#FAF8F3]">
        <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full flex-col justify-center px-4 py-12 sm:px-6 sm:py-16 md:max-w-[480px] md:px-0">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-8 text-center shadow-sm sm:p-10">
            <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Welcome to Tafera
            </span>
            <h2 className="mt-4 font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
              Account created!
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Your account has been created. Please verify your email address to
              access all features.
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550]">
              {emailVerificationSent ? (
                <>
                  Verification email sent to{' '}
                  <span className="font-semibold text-[#14362B]">
                    {form.email.trim().toLowerCase()}
                  </span>.
                </>
              ) : (
                'Your account was created, but we could not send the verification email.'
              )}
            </p>
            {!emailVerificationSent && (
              <div className="mt-5 rounded-2xl border border-[#F26744]/30 bg-[#FEF2EE] px-4 py-3 text-sm text-[#9A2F16]">
                You can request another verification email below.
              </div>
            )}
            {error && (
              <div
                role="alert"
                className="mt-5 rounded-2xl border border-[#F26744]/30 bg-[#FEF2EE] px-4 py-3 text-sm text-[#9A2F16]"
              >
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
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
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
                className="w-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white sm:w-auto"
              >
                {loading ? 'Sending...' : 'Resend verification email'}
              </Button>
              <Button
                variant="accent"
                className="w-full bg-[#F26744] text-white hover:bg-[#DF5633] sm:w-auto"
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
      </section>
    )
  }

  return (
    <section className="w-full bg-[#FAF8F3]">
      <div className="mx-auto flex min-h-[calc(100svh-12rem)] w-full flex-col justify-center px-4 py-8 sm:px-6 sm:py-12 md:max-w-[468px] md:px-0 lg:py-16">
        <div className="mb-6 text-center sm:mb-8">
          <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-4 py-1.5 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
            Join the community
          </p>
          <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl">
            Create an account
          </h1>
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#4A5550] sm:mt-3 sm:text-base">
            Join Tafera and start planning your journeys.
          </p>
        </div>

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
          onSubmit={handleSubmit}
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
            <label htmlFor="fullName" className="mb-2 block font-medium text-[#14362B]">
              Full name
            </label>
            <input
              id="fullName"
              type="text"
              autoComplete="name"
              required
              value={form.fullName}
              onChange={handleChange('fullName')}
              className={`h-14 w-full rounded-xl border border-[#E8E4DA] bg-white px-4 text-base text-[#14362B] placeholder:text-[#4A5550]/60 outline-none transition-colors focus:border-[#14362B] focus:ring-2 focus:ring-[#14362B]/15 ${
                getFieldError('fullName') ? 'border-[#DF5633] focus:border-[#DF5633] focus:ring-[#F26744]/20' : ''
              }`}
              placeholder="Ada Lovelace"
              aria-invalid={Boolean(getFieldError('fullName'))}
              aria-describedby={getFieldError('fullName') ? 'fullName-error' : undefined}
            />
            {getFieldError('fullName') && (
              <p id="fullName-error" className="mt-1.5 text-sm text-[#C84A2A]">
                {getFieldError('fullName')}
              </p>
            )}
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
              value={form.email}
              onChange={handleChange('email')}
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
              value={form.password}
              onChange={handleChange('password')}
              autoComplete="new-password"
              className={`h-14 text-base ${
                getFieldError('password') ? 'border-[#DF5633] focus:border-[#DF5633] focus:ring-[#F26744]/20' : ''
              }`}
              required
              placeholder="••••••••"
              label="Password"
              aria-invalid={Boolean(getFieldError('password'))}
              aria-describedby={getFieldError('password') ? 'password-error' : undefined}
            />
            {getFieldError('password') && (
              <p id="password-error" className="mt-1.5 text-sm text-[#C84A2A]">
                {getFieldError('password')}
              </p>
            )}
          </div>
          <div className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/75 p-4">
            <label
              htmlFor="acceptedTerms"
              className="flex cursor-pointer items-start gap-3 text-sm text-[#4A5550]"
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
                className="mt-1 h-4 w-4 shrink-0 rounded border-[#E8E4DA] accent-[#14362B] focus:ring-2 focus:ring-[#14362B]"
              />
              <span className="text-sm leading-relaxed">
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
            {getFieldError('acceptedTerms') && (
              <p id="acceptedTerms-error" role="alert" className="mt-2 text-sm text-[#C84A2A]">
                {getFieldError('acceptedTerms')}
              </p>
            )}
          </div>
          <Button
            type="submit"
            variant="accent"
            className="min-h-14 w-full rounded-full bg-[#F26744] text-base font-semibold text-white shadow-sm hover:bg-[#DF5633]"
            disabled={loading}
          >
            {loading ? 'Creating account...' : 'Create account'}
          </Button>
          <p className="mt-4 text-center text-sm text-[#4A5550]">
            Already have an account?{' '}
            <Link
              to={buildAuthLinkWithRedirect('/login', safeRedirect)}
              className="font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
            >
              Log in
            </Link>
          </p>
        </form>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 sm:mt-10">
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
