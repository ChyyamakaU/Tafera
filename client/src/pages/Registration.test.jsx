import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '../contexts/AuthContext'
import Registration from './Registration'
import Header from '../components/layout/Header'
import {
  register as registerService,
  fetchCsrfToken,
  getPendingAction,
  clearPendingAction,
  resendVerification as resendVerificationService,
} from '../services/auth'
import { signInWithGoogle } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  signInWithGoogle: vi.fn(),
  setOAuthRedirect: vi.fn(),
  consumeOAuthRedirect: vi.fn(),
  getOAuthAccessToken: vi.fn(),
  clearSupabaseSession: vi.fn(),
}))

vi.mock('../services/auth', () => ({
  checkAuth: vi.fn().mockResolvedValue({ isAuthenticated: false, user: null }),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  authenticateWithGoogle: vi.fn(),
  fetchCsrfToken: vi.fn().mockResolvedValue(undefined),
  getPendingAction: vi.fn(),
  clearPendingAction: vi.fn(),
  resendVerification: vi.fn(),
}))

const mockRegister = vi.mocked(registerService)
const mockFetchCsrfToken = vi.mocked(fetchCsrfToken)
const mockGetPendingAction = vi.mocked(getPendingAction)
const mockClearPendingAction = vi.mocked(clearPendingAction)
const mockResendVerification = vi.mocked(resendVerificationService)
const mockSignInWithGoogle = vi.mocked(signInWithGoogle)

const renderRegistration = () => {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/register']}>
        <Registration />
        <Header />
      </MemoryRouter>
    </AuthProvider>
  )
}

const fillAndSubmit = (
  fullName = 'Test User',
  email = 'test@example.com',
  password = 'password12345',
  acceptTerms = true,
) => {
  fireEvent.input(screen.getByLabelText('Full name'), { target: { value: fullName } })
  fireEvent.input(screen.getByLabelText('Email address'), { target: { value: email } })
  fireEvent.input(screen.getByLabelText('Password'), { target: { value: password } })
  const termsCheckbox = screen.getByRole('checkbox', {
    name: /I agree to the Terms of Service and Privacy Policy/i,
  })
  if (acceptTerms && !termsCheckbox.checked) {
    fireEvent.click(termsCheckbox)
  }
  fireEvent.submit(screen.getByRole('button', { name: 'Create account' }).closest('form'))
}

beforeEach(() => {
  vi.resetAllMocks()
  mockFetchCsrfToken.mockResolvedValue(undefined)
  mockResendVerification.mockResolvedValue({ sent: true, alreadyVerified: false })
  sessionStorage.clear()
})

afterEach(() => {
  sessionStorage.clear()
})

describe('Registration rendering', () => {
  it('renders registration form elements', () => {
    renderRegistration()
    const form = screen.getByRole('button', { name: 'Create account' }).closest('form')
    expect(form.className).toContain('rounded-2xl')
    expect(form.className).toContain('sm:p-10')
    expect(screen.getByLabelText('Full name').className).toContain('h-14')
    expect(screen.getByRole('button', { name: 'Create account' }).className).toContain('min-h-14')
    expect(screen.getByLabelText('Full name')).toBeInTheDocument()
    expect(screen.getByLabelText('Email address')).toBeInTheDocument()
    expect(screen.getByLabelText('Password')).toBeInTheDocument()
    expect(screen.getAllByText('Password')).toHaveLength(1)
    expect(
      screen.getByRole('checkbox', { name: /I agree to the Terms of Service and Privacy Policy/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument()

    const termsLinks = screen.getAllByRole('link', { name: 'Terms of Service' })
    const privacyLinks = screen.getAllByRole('link', { name: 'Privacy Policy' })
    expect(termsLinks.length).toBeGreaterThanOrEqual(2)
    expect(privacyLinks.length).toBeGreaterThanOrEqual(2)
    expect(termsLinks[0]).toHaveAttribute('href', '/terms')
    expect(termsLinks[0]).toHaveAttribute('target', '_blank')
    expect(termsLinks[0]).toHaveAttribute('rel', 'noopener noreferrer')
    expect(privacyLinks[0]).toHaveAttribute('href', '/privacy')
    expect(privacyLinks[0]).toHaveAttribute('target', '_blank')
    expect(privacyLinks[0]).toHaveAttribute('rel', 'noopener noreferrer')
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument()
  })

  it('starts Supabase Google OAuth when Continue with Google is clicked', async () => {
    mockSignInWithGoogle.mockResolvedValueOnce({ url: 'https://accounts.google.com' })
    renderRegistration()

    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }))
    await waitFor(() => {
      expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1)
    })
  })

  it('blocks submission when consent checkbox is unchecked and shows clear validation error', async () => {
    renderRegistration()
    fillAndSubmit('Test User', 'test@example.com', 'password12345', false)

    await waitFor(() => {
      expect(
        screen.getAllByText(
          'You must agree to the Terms of Service and Privacy Policy to create an account.',
        ).length,
      ).toBeGreaterThanOrEqual(1)
    })
    expect(mockRegister).not.toHaveBeenCalled()
  })

  it('shows error for empty full name', async () => {
    renderRegistration()
    const fullNameInput = screen.getByLabelText('Full name')
    const emailInput = screen.getByLabelText('Email address')
    const passwordInput = screen.getByLabelText('Password')
    fireEvent.input(fullNameInput, { target: { value: '' } })
    fireEvent.input(emailInput, { target: { value: 'test@example.com' } })
    fireEvent.input(passwordInput, { target: { value: 'password12345' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Create account' }).closest('form'))
    await waitFor(() => {
      expect(screen.getByText('Full name must be at least 2 characters long.')).toBeInTheDocument()
    })
  })

  it('shows error for invalid email', async () => {
    renderRegistration()
    const fullNameInput = screen.getByLabelText('Full name')
    const emailInput = screen.getByLabelText('Email address')
    const passwordInput = screen.getByLabelText('Password')
    fireEvent.input(fullNameInput, { target: { value: 'Test User' } })
    fireEvent.input(emailInput, { target: { value: 'not-an-email' } })
    fireEvent.input(passwordInput, { target: { value: 'password12345' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Create account' }).closest('form'))
    await waitFor(() => {
      expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    })
  })

  it('shows error for short password', async () => {
    renderRegistration()
    const fullNameInput = screen.getByLabelText('Full name')
    const emailInput = screen.getByLabelText('Email address')
    const passwordInput = screen.getByLabelText('Password')
    fireEvent.input(fullNameInput, { target: { value: 'Test User' } })
    fireEvent.input(emailInput, { target: { value: 'test@example.com' } })
    fireEvent.input(passwordInput, { target: { value: 'short' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Create account' }).closest('form'))
    await waitFor(() => {
      expect(screen.getByText('Password must be at least 12 characters long.')).toBeInTheDocument()
    })
  })

  it('displays the user-friendly message when email is already registered', async () => {
    const err = new Error('An account with this email already exists.')
    err.code = 'EMAIL_IN_USE'
    err.status = 409
    mockRegister.mockRejectedValue(err)
    renderRegistration()
    fillAndSubmit()
    await waitFor(() => {
      expect(screen.getByText(/An account with this email address already exists/)).toBeInTheDocument()
    })
  })
})

describe('Registration authentication-state sync', () => {
  it('calls AuthContext register method on successful submission', async () => {
    mockRegister.mockResolvedValue({ user: { id: '1', email: 'test@example.com' }, csrfToken: 'csrf-token-123' })
    renderRegistration()
    fillAndSubmit()
    await waitFor(() => {
      expect(mockRegister).toHaveBeenCalledWith({
        fullName: 'Test User',
        email: 'test@example.com',
        password: 'password12345',
        acceptedTerms: true,
      })
    })
  })

  it('reflects the authenticated user in shared state immediately', async () => {
    mockRegister.mockResolvedValue({ user: { id: '1', email: 'test@example.com' }, csrfToken: 'csrf-token-123' })
    renderRegistration()
    fillAndSubmit()
    await waitFor(() => {
      expect(screen.getByText('Profile')).toBeInTheDocument()
    })
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Join for Free' })).not.toBeInTheDocument()
  })

  it('displays authenticated navigation in Header without page refresh', async () => {
    mockRegister.mockResolvedValue({ user: { id: '1', email: 'test@example.com' }, csrfToken: 'csrf-token-123' })
    renderRegistration()
    fillAndSubmit()
    await waitFor(() => {
      expect(screen.getByText('Profile')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByText('Profile'))
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Log out' })[0]).toBeInTheDocument()
    })
  })
})

describe('Registration pending-action redirects', () => {
  it('preserves pending action until the user continues to its returnTo', async () => {
    mockRegister.mockResolvedValue({ user: { id: '1', email: 'test@example.com' }, csrfToken: 'csrf-token-123' })
    mockGetPendingAction.mockReturnValue({ action: 'create_trip', returnTo: '/trips/new' })
    renderRegistration()
    fillAndSubmit()
    await waitFor(() => {
      expect(screen.getByText('Profile')).toBeInTheDocument()
    })
    expect(mockClearPendingAction).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(mockClearPendingAction).toHaveBeenCalledTimes(1)
  })

  it('does not clear pending action when none exists (homepage fallback)', async () => {
    mockRegister.mockResolvedValue({ user: { id: '1', email: 'test@example.com' }, csrfToken: 'csrf-token-123' })
    mockGetPendingAction.mockReturnValue(null)
    renderRegistration()
    fillAndSubmit()
    await waitFor(() => {
      expect(mockClearPendingAction).not.toHaveBeenCalled()
    })
    await waitFor(() => {
      expect(screen.getByText('Profile')).toBeInTheDocument()
    })
  })
})

describe('Registration verification delivery feedback', () => {
  it('does not claim email was sent when registration delivery failed', async () => {
    mockRegister.mockResolvedValue({ user: { id: '1' }, emailVerificationSent: false })
    renderRegistration()
    fillAndSubmit()
    await waitFor(() => expect(screen.getByText(/could not send the verification email/i)).toBeInTheDocument())
    expect(screen.queryByText(/Verification email sent to/)).not.toBeInTheDocument()
  })

  it('confirms a successful resend and reports a failed resend', async () => {
    mockRegister.mockResolvedValue({ user: { id: '1' }, emailVerificationSent: true })
    renderRegistration()
    fillAndSubmit()
    await waitFor(() => screen.getByText(/Verification email sent to/))
    fireEvent.click(screen.getAllByRole('button', { name: 'Resend verification email' })[0])
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(/sent\. Check your inbox/))

    mockResendVerification.mockRejectedValueOnce(Object.assign(new Error('unavailable'), { code: 'EMAIL_DELIVERY_UNAVAILABLE', status: 503 }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Resend verification email' })[0])
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/Email delivery is not available/))
  })
})
