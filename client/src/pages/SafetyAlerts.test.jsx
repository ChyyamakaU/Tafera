import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import SafetyAlerts from './SafetyAlerts'
import {
  createSafetyAlert,
  fetchSafetyAlerts,
  resolveSafetyAlert,
  voteSafetyAlert,
} from '../services/safetyAlerts'

vi.mock('../services/safetyAlerts', () => ({
  createSafetyAlert: vi.fn(),
  fetchSafetyAlerts: vi.fn(),
  resolveSafetyAlert: vi.fn(),
  voteSafetyAlert: vi.fn(),
}))

const sampleAlert = {
  id: 'alert-1',
  city: 'Lagos',
  state: 'Lagos',
  corridorOrLandmark: 'Lekki-Epe Expressway, Lagos',
  category: 'weather_flooding',
  severity: 'high_alert',
  title: 'Heavy flooding near Lekki Phase 1 gate',
  summary: 'Standing water slowing inbound traffic; consider alternate routes.',
  status: 'active',
  isAdminVerified: true,
  hideReporterIdentity: true,
  reporterLabel: 'Verified Community Member',
  reporterBadge: 'Verified Member Report',
  author: null,
  confirmCount: 4,
  resolvedVoteCount: 1,
  flagCount: 0,
  expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  canResolve: false,
  myVotes: [],
}

const renderSafetyAlerts = (auth = {}, initialEntry = '/safety') =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthContext.Provider
        value={{
          isAuthenticated: true,
          isEmailVerified: true,
          isLoading: false,
          user: { id: 'user-1', fullName: 'Ada Verified', isIdentityVerified: true },
          ...auth,
        }}
      >
        <SafetyAlerts />
      </AuthContext.Provider>
    </MemoryRouter>,
  )

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchSafetyAlerts.mockResolvedValue({
    alerts: [sampleAlert],
    pagination: { page: 1, limit: 30, total: 1, totalPages: 1 },
  })
})

describe('SafetyAlerts page', () => {
  it('displays 112 emergency notice, verified alerts, anonymous reporter badge, and voting actions', async () => {
    voteSafetyAlert.mockResolvedValue({
      ...sampleAlert,
      confirmCount: 5,
      myVotes: ['confirm'],
    })

    const { container } = renderSafetyAlerts()

    expect(container.querySelector('section > .app-container')).toBeInTheDocument()
    expect(screen.getByText(/Call 112 immediately/i)).toBeInTheDocument()
    expect(await screen.findByText('Heavy flooding near Lekki Phase 1 gate')).toBeInTheDocument()
    expect(screen.getByText('High Alert')).toBeInTheDocument()
    expect(screen.getByText('Admin Verified')).toBeInTheDocument()
    expect(screen.getByText('Verified Member Report')).toBeInTheDocument()
    expect(screen.getByText('Verified Community Member')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Still Active (4)' }))
    await waitFor(() => expect(voteSafetyAlert).toHaveBeenCalledWith('alert-1', 'confirm'))
    expect(await screen.findByRole('button', { name: 'Still Active (5)' })).toBeDisabled()
  })

  it('opens centered Post City Safety Update form for NIN-verified users with anonymous option', async () => {
    createSafetyAlert.mockResolvedValue({
      ...sampleAlert,
      id: 'alert-new',
      title: 'Road works on Airport Road',
    })

    renderSafetyAlerts()

    fireEvent.click(await screen.findByRole('button', { name: '+ Post City Safety Update' }))
    const formSection = screen.getByRole('region', { name: 'Post City Safety Update' })
    expect(formSection.className).toContain('mx-auto')
    expect(formSection.className).toContain('max-w-2xl')

    fireEvent.change(within(formSection).getByLabelText('Nigerian State'), {
      target: { value: 'Federal Capital Territory' },
    })
    fireEvent.change(within(formSection).getByLabelText('City'), { target: { value: 'Abuja' } })
    fireEvent.change(
      within(formSection).getByLabelText('Corridor or Landmark (coarse area only)'),
      {
        target: { value: 'Airport Road, Abuja' },
      },
    )
    fireEvent.change(within(formSection).getByLabelText('Headline'), {
      target: { value: 'Road works on Airport Road' },
    })
    fireEvent.change(within(formSection).getByLabelText('Actionable Details'), {
      target: { value: 'Single-lane diversion causing 25 minute delays toward the airport.' },
    })
    fireEvent.click(within(formSection).getByRole('checkbox'))
    fireEvent.click(within(formSection).getByRole('button', { name: 'Publish Safety Update' }))

    await waitFor(() =>
      expect(createSafetyAlert).toHaveBeenCalledWith({
        state: 'Federal Capital Territory',
        city: 'Abuja',
        corridorOrLandmark: 'Airport Road, Abuja',
        category: 'road_closure',
        severity: 'caution',
        title: 'Road works on Airport Road',
        summary: 'Single-lane diversion causing 25 minute delays toward the airport.',
        hideReporterIdentity: true,
      }),
    )
  })

  it('shows identity verification prompt and blocks posting for unverified members', async () => {
    renderSafetyAlerts({
      user: { id: 'member-1', fullName: 'Email Only', isIdentityVerified: false },
    })

    expect(
      await screen.findByText('Complete NIN & Selfie verification to publish City Safety Updates'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Complete NIN & Selfie Verification' }),
    ).toHaveAttribute('href', '/settings#verification')
    expect(
      screen.queryByRole('button', { name: '+ Post City Safety Update' }),
    ).not.toBeInTheDocument()
  })

  it('allows author to directly mark their own alert resolved', async () => {
    fetchSafetyAlerts.mockResolvedValueOnce({
      alerts: [{ ...sampleAlert, canResolve: true }],
      pagination: { page: 1, limit: 30, total: 1 },
    })
    resolveSafetyAlert.mockResolvedValue({ ...sampleAlert, status: 'resolved' })

    renderSafetyAlerts()
    fireEvent.click(await screen.findByRole('button', { name: 'Mark Resolved' }))
    await waitFor(() => expect(resolveSafetyAlert).toHaveBeenCalledWith('alert-1'))
  })

  it('auto-fills matching capital when state changes and blocks submitting mismatched state/capital pairs', async () => {
    renderSafetyAlerts()
    fireEvent.click(await screen.findByRole('button', { name: '+ Post City Safety Update' }))
    const formSection = screen.getByRole('region', { name: 'Post City Safety Update' })

    fireEvent.change(within(formSection).getByLabelText('Nigerian State'), {
      target: { value: 'Plateau' },
    })
    expect(within(formSection).getByLabelText('State capital')).toHaveValue('Jos')
    expect(within(formSection).getByLabelText('State capital')).toHaveAttribute('readonly')
    expect(within(formSection).getByLabelText('City')).toHaveValue('Jos')

    fireEvent.change(within(formSection).getByLabelText('Nigerian State'), {
      target: { value: 'Abia' },
    })
    expect(within(formSection).getByLabelText('State capital')).toHaveValue('Umuahia')
    expect(within(formSection).getByLabelText('City')).toHaveValue('Umuahia')

    fireEvent.change(within(formSection).getByLabelText('City'), { target: { value: 'Jos' } })
    fireEvent.change(
      within(formSection).getByLabelText('Corridor or Landmark (coarse area only)'),
      { target: { value: 'Main Highway' } },
    )
    fireEvent.change(within(formSection).getByLabelText('Headline'), {
      target: { value: 'Road diversion near highway' },
    })
    fireEvent.change(within(formSection).getByLabelText('Actionable Details'), {
      target: { value: 'Expect slow traffic and minor diversions along the corridor.' },
    })
    fireEvent.click(within(formSection).getByRole('button', { name: 'Publish Safety Update' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(/Umuahia/i)
    expect(createSafetyAlert).not.toHaveBeenCalled()
  })
})
