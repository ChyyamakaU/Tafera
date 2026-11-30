import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import { ThemeProvider } from '../contexts/ThemeContext'
import Settings from './Settings'
import {
  changePassword,
  deleteAccount,
  exportUserData,
  fetchSettings,
  updateSettings,
} from '../services/settings'

vi.mock('../services/settings', () => ({
  changePassword: vi.fn(),
  deleteAccount: vi.fn(),
  exportUserData: vi.fn(),
  fetchSettings: vi.fn(),
  updateSettings: vi.fn(),
}))

const sampleSettings = {
  account: {
    id: 'user-1',
    fullName: 'Ada Settings',
    username: 'ada_ng',
    email: 'ada@example.com',
    emailVerified: true,
    role: 'user',
  },
  verification: {
    identityVerificationStatus: 'verified',
    isIdentityVerified: true,
    maskedNin: '*******4321',
    identityRejectionReason: null,
    tourGuideStatus: 'verified',
    isVerifiedTourGuide: true,
  },
  preferences: {
    profileVisibility: 'public',
    defaultAnonymousSafetyAlerts: false,
    allowRequestsFromVerifiedOnly: false,
    homeState: 'Lagos',
    homeCity: 'Lekki',
    currency: 'NGN',
    notifications: {
      groupTrips: true,
      tourGuides: true,
      social: true,
      safetyAlerts: true,
      emailDigest: true,
    },
  },
}

const renderSettings = (auth = {}) =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/settings']}>
        <AuthContext.Provider
          value={{
            isAuthenticated: true,
            isEmailVerified: true,
            isLoading: false,
            user: { id: 'user-1', fullName: 'Ada Settings' },
            logout: vi.fn().mockResolvedValue(undefined),
            ...auth,
          }}
        >
          <Settings />
        </AuthContext.Provider>
      </MemoryRouter>
    </ThemeProvider>,
  )

afterEach(() => {
  cleanup()
  localStorage.clear()
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchSettings.mockResolvedValue(sampleSettings)
  updateSettings.mockResolvedValue(sampleSettings)
})

describe('Settings page', () => {
  it('renders all six settings sections, verification credentials, and updates privacy/travel/theme preferences', async () => {
    const { container } = renderSettings()

    expect(await screen.findByText('ada@example.com')).toBeInTheDocument()
    expect(container.querySelector('section > .app-container')).toBeInTheDocument()
    expect(container.querySelector('.app-container > .max-w-5xl')).not.toBeInTheDocument()
    expect(screen.getByText('Email Verified')).toBeInTheDocument()
    expect(screen.getByText('Verified Member')).toBeInTheDocument()
    expect(screen.getByText('Verified Tour Guide')).toBeInTheDocument()
    expect(screen.getByText(/Verified NIN: \*\*\*\*\*\*\*4321/)).toBeInTheDocument()

    // Update Privacy & Safety
    fireEvent.change(screen.getByLabelText('Profile Visibility'), {
      target: { value: 'members_only' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save Privacy Settings' }))
    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({ profileVisibility: 'members_only' }),
      ),
    )

    // Update Travel & App Preferences + Theme switcher
    fireEvent.change(screen.getByLabelText('Default Nigerian Home State'), {
      target: { value: 'Cross River' },
    })
    fireEvent.change(screen.getByLabelText('Home City'), { target: { value: 'Calabar' } })
    fireEvent.change(screen.getByLabelText('Preferred Currency'), { target: { value: 'USD' } })
    fireEvent.click(screen.getByRole('button', { name: 'System' }))
    expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(screen.getByRole('button', { name: 'Save Travel Preferences' }))
    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith({
        homeState: 'Cross River',
        homeCity: 'Calabar',
        currency: 'USD',
      }),
    )
  })

  it('submits Change Password form with validation', async () => {
    changePassword.mockResolvedValue({ updated: true })
    renderSettings()

    await screen.findByText('ada@example.com')
    fireEvent.change(screen.getByLabelText('Current password'), {
      target: { value: 'OldPassword123!' },
    })
    fireEvent.change(screen.getByLabelText('New password'), {
      target: { value: 'NewStrongPass123!' },
    })
    fireEvent.change(screen.getByLabelText('Confirm new password'), {
      target: { value: 'NewStrongPass123!' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Update Password' }))

    await waitFor(() =>
      expect(changePassword).toHaveBeenCalledWith({
        currentPassword: 'OldPassword123!',
        newPassword: 'NewStrongPass123!',
      }),
    )
    expect(await screen.findByRole('status')).toHaveTextContent(
      /Your password has been updated/i,
    )
  })

  it('exports NDPA personal data JSON and handles password-confirmed account deletion modal', async () => {
    exportUserData.mockResolvedValue({ exportedAt: '2026-11-30T00:00:00.000Z', trips: [] })
    deleteAccount.mockResolvedValue({ deleted: true })
    const mockLogout = vi.fn().mockResolvedValue(undefined)

    renderSettings({ logout: mockLogout })
    await screen.findByText('ada@example.com')

    fireEvent.click(screen.getByRole('button', { name: 'Download My Data (JSON)' }))
    await waitFor(() => expect(exportUserData).toHaveBeenCalledTimes(1))
    expect(await screen.findByRole('status')).toHaveTextContent(/NDPA personal data export/i)

    fireEvent.click(screen.getByRole('button', { name: 'Delete Account' }))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('Current password'), {
      target: { value: 'CurrentPass123!' },
    })
    fireEvent.change(within(dialog).getByLabelText('Type DELETE to confirm'), {
      target: { value: 'DELETE' },
    })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Permanently Delete Account' }))

    await waitFor(() =>
      expect(deleteAccount).toHaveBeenCalledWith({
        currentPassword: 'CurrentPass123!',
        confirmation: 'DELETE',
      }),
    )
    expect(mockLogout).toHaveBeenCalledTimes(1)
  })
})
