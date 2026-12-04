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
import {
  fetchMyIdentityVerification,
  submitIdentityVerification,
} from '../services/identityVerification'
import { fetchBlockedUsers, unblockUser } from '../services/safety'

vi.mock('../services/settings', () => ({
  changePassword: vi.fn(),
  deleteAccount: vi.fn(),
  exportUserData: vi.fn(),
  fetchSettings: vi.fn(),
  updateSettings: vi.fn(),
}))

vi.mock('../services/identityVerification', () => ({
  fetchMyIdentityVerification: vi.fn(),
  submitIdentityVerification: vi.fn(),
}))

vi.mock('../services/safety', () => ({
  fetchBlockedUsers: vi.fn(),
  unblockUser: vi.fn(),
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

const renderSettings = (auth = {}, initialEntry = '/settings') =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialEntry]}>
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
  fetchMyIdentityVerification.mockResolvedValue({
    status: 'verified',
    isIdentityVerified: true,
    maskedNin: '*******4321',
    rejectionReason: null,
  })
  fetchBlockedUsers.mockResolvedValue([])
  unblockUser.mockResolvedValue({ blocked: false })
})

describe('Settings page', () => {
  it('renders all six settings sections, verification credentials, and updates privacy/travel/theme preferences', async () => {
    const { container } = renderSettings()

    expect(await screen.findByText('ada@example.com')).toBeInTheDocument()
    expect(container.querySelector('section > .app-container')).toBeInTheDocument()
    expect(container.querySelector('.app-container > .max-w-5xl')).not.toBeInTheDocument()
    expect(screen.getByText('Email Verified')).toBeInTheDocument()
    expect(screen.getAllByText('Verified Member').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('Verified Tour Guide')).toBeInTheDocument()
    expect(screen.getByText(/Verified NIN: \*\*\*\*\*\*\*4321/)).toBeInTheDocument()

    // Update Privacy & Safety including Allow private messages toggle
    fireEvent.change(screen.getByLabelText('Profile Visibility'), {
      target: { value: 'members_only' },
    })
    const allowPrivateToggle = screen.getByRole('checkbox', {
      name: /Allow private messages/i,
    })
    expect(allowPrivateToggle).toBeChecked()
    fireEvent.click(allowPrivateToggle)
    expect(allowPrivateToggle).not.toBeChecked()

    const showOnlineToggle = screen.getByRole('checkbox', {
      name: /Show when I'm online/i,
    })
    expect(showOnlineToggle).toBeChecked()
    fireEvent.click(showOnlineToggle)
    expect(showOnlineToggle).not.toBeChecked()

    fireEvent.click(screen.getByRole('button', { name: 'Save Privacy Settings' }))
    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          profileVisibility: 'members_only',
          allowPrivateMessages: false,
          showOnlineStatus: false,
        }),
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

  it('activates Verification & Credentials via /settings#verification and hosts the NIN & Selfie submission form', async () => {
    const unverifiedSettings = {
      ...sampleSettings,
      verification: {
        identityVerificationStatus: 'unverified',
        isIdentityVerified: false,
        maskedNin: null,
        identityRejectionReason: null,
        tourGuideStatus: null,
        isVerifiedTourGuide: false,
      },
    }
    fetchSettings.mockResolvedValue(unverifiedSettings)
    fetchMyIdentityVerification.mockResolvedValue({
      status: 'unverified',
      isIdentityVerified: false,
      maskedNin: null,
      rejectionReason: null,
    })
    submitIdentityVerification.mockResolvedValue({
      status: 'pending',
      isIdentityVerified: false,
      maskedNin: '*******6789',
    })

    renderSettings({}, '/settings#verification')

    const verificationTab = await screen.findByRole('tab', {
      name: 'Verification & Credentials',
    })
    expect(verificationTab).toHaveAttribute('aria-selected', 'true')

    const ninInput = await screen.findByLabelText(/National Identification Number/i)
    const selfieInput = screen.getByLabelText(/Selfie Verification Photo/i)
    fireEvent.change(ninInput, { target: { value: '12345676789' } })
    fireEvent.change(selfieInput, {
      target: {
        files: [new File(['selfie'], 'selfie.jpg', { type: 'image/jpeg' })],
      },
    })
    fireEvent.click(screen.getByRole('button', { name: /Submit NIN & Selfie for Verification/i }))

    await waitFor(() => {
      expect(submitIdentityVerification).toHaveBeenCalledWith(
        expect.objectContaining({ nin: '12345676789' }),
      )
    })
    expect(await screen.findByText(/Pending Review/i)).toBeInTheDocument()
    expect(screen.getByText('Tour Guide Credential')).toBeInTheDocument()
  })

  it('activates Verification & Credentials when navigated via /settings?tab=verification', async () => {
    renderSettings({}, '/settings?tab=verification')
    const verificationTab = await screen.findByRole('tab', {
      name: 'Verification & Credentials',
    })
    expect(verificationTab).toHaveAttribute('aria-selected', 'true')
  })

  it('lists blocked accounts inside Privacy & Safety and allows one-click Unblock', async () => {
    fetchBlockedUsers.mockResolvedValueOnce([
      {
        id: 'blocked-user-1',
        fullName: 'Blocked Traveller',
        username: 'blocked_trv',
        blockedAt: '2026-11-29T10:00:00.000Z',
      },
    ])

    renderSettings({}, '/settings#privacy')

    const blockedList = await screen.findByTestId('blocked-accounts-list')
    expect(blockedList).toHaveTextContent('Blocked Traveller')
    expect(blockedList).toHaveTextContent('@blocked_trv')

    fireEvent.click(within(blockedList).getByRole('button', { name: 'Unblock' }))

    await waitFor(() => expect(unblockUser).toHaveBeenCalledWith('blocked-user-1'))
    expect(await screen.findByTestId('blocked-accounts-empty')).toHaveTextContent(
      /haven't blocked anyone/i,
    )
  })

  it('renders and persists the Email alerts for offline messages toggle under Notifications', async () => {
    renderSettings({}, '/settings#notifications')

    const notificationsTab = await screen.findByRole('tab', {
      name: 'Notifications',
    })
    expect(notificationsTab).toHaveAttribute('aria-selected', 'true')

    const offlineAlertsCheckbox = screen.getByRole('checkbox', {
      name: /Email alerts for offline messages/i,
    })
    expect(offlineAlertsCheckbox).toBeChecked()
    expect(
      screen.getByText(
        /Get an email when someone sends you a message request or reply while you're away from Tafera\./i,
      ),
    ).toBeInTheDocument()

    fireEvent.click(offlineAlertsCheckbox)
    expect(offlineAlertsCheckbox).not.toBeChecked()

    fireEvent.click(screen.getByRole('button', { name: 'Save Notification Preferences' }))

    await waitFor(() =>
      expect(updateSettings).toHaveBeenCalledWith(
        expect.objectContaining({
          emailMessageAlerts: false,
          notifications: expect.objectContaining({
            groupTrips: true,
          }),
        }),
      ),
    )
  })

  it('renders the Beta Feedback & Support card with Legal & About links and opens the feedback modal', async () => {
    renderSettings()
    await screen.findByText('ada@example.com')

    const card = screen.getByTestId('settings-beta-feedback-card')
    expect(card).toHaveTextContent(/Beta Feedback & Support/i)

    const legalSection = within(card).getByTestId('settings-legal-links')
    expect(legalSection).toHaveTextContent(/Legal & About/i)
    expect(within(legalSection).getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute(
      'href',
      '/privacy',
    )
    expect(within(legalSection).getByRole('link', { name: 'Terms of Service' })).toHaveAttribute(
      'href',
      '/terms',
    )

    fireEvent.click(
      within(card).getByRole('button', { name: 'Send feedback / Report a bug' }),
    )
    expect(await screen.findByRole('dialog')).toHaveTextContent(
      /Send feedback or report a bug/i,
    )
  })
})
