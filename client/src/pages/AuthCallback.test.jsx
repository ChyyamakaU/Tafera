import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { AuthProvider } from '../contexts/AuthContext'
import AuthCallback from './AuthCallback'
import {
  clearSupabaseSession,
  consumeOAuthRedirect,
  getOAuthAccessToken,
} from '../lib/supabase'
import {
  authenticateWithGoogle,
  checkAuth,
  clearPendingAction,
  getPendingAction,
} from '../services/auth'

vi.mock('../lib/supabase', () => ({
  getOAuthAccessToken: vi.fn(),
  clearSupabaseSession: vi.fn().mockResolvedValue(undefined),
  consumeOAuthRedirect: vi.fn().mockReturnValue(null),
  setOAuthRedirect: vi.fn(),
  signInWithGoogle: vi.fn(),
}))

vi.mock('../services/auth', () => ({
  checkAuth: vi.fn().mockResolvedValue({ isAuthenticated: false, user: null }),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  verifyEmail: vi.fn(),
  resendVerification: vi.fn(),
  authenticateWithGoogle: vi.fn(),
  getPendingAction: vi.fn().mockReturnValue(null),
  clearPendingAction: vi.fn(),
}))

const mockGetOAuthAccessToken = vi.mocked(getOAuthAccessToken)
const mockClearSupabaseSession = vi.mocked(clearSupabaseSession)
const mockConsumeOAuthRedirect = vi.mocked(consumeOAuthRedirect)
const mockAuthenticateWithGoogle = vi.mocked(authenticateWithGoogle)
const mockCheckAuth = vi.mocked(checkAuth)
const mockGetPendingAction = vi.mocked(getPendingAction)

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="current-route">{location.pathname + location.search}</span>
}

const renderCallback = (initialEntry = '/auth/callback') =>
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AuthCallback />
        <LocationProbe />
      </MemoryRouter>
    </AuthProvider>,
  )

beforeEach(() => {
  vi.resetAllMocks()
  mockCheckAuth.mockResolvedValue({ isAuthenticated: false, user: null })
  mockClearSupabaseSession.mockResolvedValue(undefined)
  mockConsumeOAuthRedirect.mockReturnValue(null)
  mockGetPendingAction.mockReturnValue(null)
})

afterEach(() => {
  cleanup()
  sessionStorage.clear()
})

describe('AuthCallback page (/auth/callback)', () => {
  it('authenticates returning Google users and redirects them to /feed', async () => {
    mockGetOAuthAccessToken.mockResolvedValue('supa-access-token')
    mockAuthenticateWithGoogle.mockResolvedValue({
      user: {
        id: 'user-1',
        email: 'ada@example.com',
        emailVerified: true,
        onboardingCompleted: true,
      },
      csrfToken: 'csrf-123',
      isNewUser: false,
    })

    renderCallback()

    await waitFor(() => {
      expect(mockAuthenticateWithGoogle).toHaveBeenCalledWith({
        accessToken: 'supa-access-token',
      })
    })
    await waitFor(() => {
      expect(screen.getByTestId('current-route')).toHaveTextContent('/feed')
    })
    expect(mockClearSupabaseSession).toHaveBeenCalled()
  })

  it('collects explicit Terms and Privacy consent for brand-new Google users and redirects to /onboarding', async () => {
    mockGetOAuthAccessToken.mockResolvedValue('supa-new-token')
    mockAuthenticateWithGoogle
      .mockResolvedValueOnce({
        needsConsent: true,
        profile: {
          email: 'newbie@example.com',
          name: 'Chidi New',
          avatarUrl: null,
        },
      })
      .mockResolvedValueOnce({
        user: {
          id: 'user-new-1',
          email: 'newbie@example.com',
          emailVerified: true,
          onboardingCompleted: false,
        },
        csrfToken: 'csrf-new',
        isNewUser: true,
      })

    renderCallback()

    expect(
      await screen.findByRole('heading', { name: /Complete your Tafera account/i }),
    ).toBeInTheDocument()
    expect(screen.getByText('Chidi New')).toBeInTheDocument()
    expect(screen.getByText('newbie@example.com')).toBeInTheDocument()

    const termsLink = screen.getByRole('link', { name: 'Terms of Service' })
    const privacyLink = screen.getByRole('link', { name: 'Privacy Policy' })
    expect(termsLink).toHaveAttribute('href', '/terms')
    expect(termsLink).toHaveAttribute('target', '_blank')
    expect(privacyLink).toHaveAttribute('href', '/privacy')
    expect(privacyLink).toHaveAttribute('target', '_blank')

    // Submitting without checking consent shows validation error and does not call backend
    fireEvent.click(screen.getByRole('button', { name: /Create account & continue/i }))
    expect(
      await screen.findByText(
        'You must agree to the Terms of Service and Privacy Policy to create an account.',
      ),
    ).toBeInTheDocument()
    expect(mockAuthenticateWithGoogle).toHaveBeenCalledTimes(1)

    // Check consent and submit
    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /I agree to the Terms of Service and Privacy Policy/i,
      }),
    )
    fireEvent.click(screen.getByRole('button', { name: /Create account & continue/i }))

    await waitFor(() => {
      expect(mockAuthenticateWithGoogle).toHaveBeenNthCalledWith(2, {
        accessToken: 'supa-new-token',
        acceptedTerms: true,
        acceptedPrivacy: true,
      })
    })
    await waitFor(() => {
      expect(screen.getByTestId('current-route')).toHaveTextContent('/onboarding')
    })
  })

  it('shows a clear error message and link back to /login when OAuth is cancelled', async () => {
    renderCallback('/auth/callback?error=access_denied&error_description=User+denied+access')

    expect(await screen.findByRole('heading', { name: /Google sign-in failed/i })).toBeInTheDocument()
    expect(screen.getByText(/Google sign-in was cancelled/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to login/i })).toHaveAttribute('href', '/login')
    expect(mockGetOAuthAccessToken).not.toHaveBeenCalled()
  })

  it('shows a clear error message and link back to /login when token verification fails', async () => {
    mockGetOAuthAccessToken.mockResolvedValue('expired-token')
    const err = new Error('Invalid token')
    err.code = 'INVALID_OAUTH_TOKEN'
    err.status = 401
    mockAuthenticateWithGoogle.mockRejectedValue(err)

    renderCallback()

    expect(await screen.findByRole('heading', { name: /Google sign-in failed/i })).toBeInTheDocument()
    expect(
      screen.getByText(/Your Google sign-in session expired or is invalid/i),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to login/i })).toHaveAttribute('href', '/login')
  })
})
