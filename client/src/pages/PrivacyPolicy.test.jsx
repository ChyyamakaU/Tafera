import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import { ThemeProvider } from '../contexts/ThemeContext'
import App from '../App'
import PrivacyPolicy from './PrivacyPolicy'

vi.mock('../services/auth', () => ({
  checkAuth: vi.fn().mockResolvedValue({ isAuthenticated: false, user: null }),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  fetchCsrfToken: vi.fn().mockResolvedValue('csrf'),
  getPendingAction: vi.fn().mockReturnValue(null),
  clearPendingAction: vi.fn(),
}))

afterEach(() => {
  cleanup()
})

describe('PrivacyPolicy page', () => {
  it('renders cleanly for logged-out visitors on /privacy with Last updated header, jump links, and companion link', () => {
    render(
      <ThemeProvider>
        <AuthContext.Provider
          value={{
            isAuthenticated: false,
            isEmailVerified: false,
            isLoading: false,
            user: null,
            logout: vi.fn(),
          }}
        >
          <MemoryRouter initialEntries={['/privacy']}>
            <App />
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeInTheDocument()
    expect(screen.getByText(/Last updated: December 4, 2026/i)).toBeInTheDocument()
    expect(screen.getAllByText(/Nigeria Data Protection Act \(NDPA\)/i).length).toBeGreaterThanOrEqual(1)

    const toc = screen.getByRole('navigation', { name: 'Privacy Policy sections' })
    expect(toc).toHaveTextContent('1. Information We Collect')
    expect(toc).toHaveTextContent('2. Identity & Tour Guide Verification')
    expect(toc).toHaveTextContent('3. Public vs. Private Visibility')
    expect(toc).toHaveTextContent('4. Email & Notifications')
    expect(toc).toHaveTextContent('5. Your Rights & Data Controls')

    const termsLinks = screen.getAllByRole('link', { name: /Terms of Service/i })
    expect(termsLinks.some((link) => link.getAttribute('href') === '/terms')).toBe(true)
  })

  it('explains NIN and selfie privacy protections, public vs private visibility, notifications, and NDPA rights', () => {
    render(
      <MemoryRouter initialEntries={['/privacy']}>
        <PrivacyPolicy />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('heading', { name: /Identity & Tour Guide Verification \(NIN & Selfie Data\)/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/strictly restricted from public profiles and search results/i),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/never sold or shared with third-party advertisers/i),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Public vs\. Private Visibility/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Email & Notifications/i })).toBeInTheDocument()
    expect(screen.getByText(/throttled email notification/i)).toBeInTheDocument()

    const privacyEmails = screen.getAllByRole('link', { name: 'privacy@tafera.app' })
    expect(privacyEmails[0]).toHaveAttribute('href', 'mailto:privacy@tafera.app')
  })
})
