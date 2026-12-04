import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import { ThemeProvider } from '../contexts/ThemeContext'
import App from '../App'
import TermsOfService from './TermsOfService'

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

describe('TermsOfService page', () => {
  it('renders cleanly for logged-out visitors on /terms with Last updated header, jump links, and companion link', () => {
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
          <MemoryRouter initialEntries={['/terms']}>
            <App />
          </MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>,
    )

    expect(screen.getByRole('heading', { level: 1, name: 'Terms of Service' })).toBeInTheDocument()
    expect(screen.getByText(/Last updated: December 4, 2026/i)).toBeInTheDocument()

    const toc = screen.getByRole('navigation', { name: 'Terms of Service sections' })
    expect(toc).toHaveTextContent('1. Eligibility & Account Responsibility')
    expect(toc).toHaveTextContent('2. Community Guidelines & Safety')
    expect(toc).toHaveTextContent('3. Verified Tour Guides & Trip Inquiries')
    expect(toc).toHaveTextContent('4. User Content & License')
    expect(toc).toHaveTextContent('5. Beta Notice, Termination & Governing Law')

    const privacyLinks = screen.getAllByRole('link', { name: /Privacy Policy/i })
    expect(privacyLinks.some((link) => link.getAttribute('href') === '/privacy')).toBe(true)
  })

  it('clearly states the tour guide non-escrow disclaimer, user content license, beta notice, and Nigerian governing law', () => {
    render(
      <MemoryRouter initialEntries={['/terms']}>
        <TermsOfService />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('heading', {
        name: /Verified Tour Guides & Trip Inquiries \(Platform Disclaimer\)/i,
      }),
    ).toBeInTheDocument()
    expect(screen.getByText(/community discovery and connection platform only/i)).toBeInTheDocument()
    expect(screen.getByText(/process, hold, or escrow trip payments/i)).toBeInTheDocument()
    expect(screen.getByText(/not a travel agency, tour operator, broker, or insurer/i)).toBeInTheDocument()
    expect(screen.getByText(/retain full ownership/i)).toBeInTheDocument()
    expect(screen.getByText(/Federal Republic of Nigeria/i)).toBeInTheDocument()

    const supportEmails = screen.getAllByRole('link', { name: 'support@tafera.app' })
    expect(supportEmails[0]).toHaveAttribute('href', 'mailto:support@tafera.app')
  })
})
