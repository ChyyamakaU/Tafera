import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AdminSafetyAlerts from './AdminSafetyAlerts'
import {
  fetchAdminSafetyAlerts,
  moderateAdminSafetyAlert,
} from '../../services/admin'

vi.mock('../../services/admin', () => ({
  fetchAdminSafetyAlerts: vi.fn(),
  moderateAdminSafetyAlert: vi.fn(),
}))

const sampleAdminAlert = {
  id: 'alert-1',
  city: 'Abuja',
  state: 'Federal Capital Territory',
  corridorOrLandmark: 'Airport Road, Abuja',
  category: 'road_closure',
  severity: 'caution',
  title: 'Road closure near Lugbe junction',
  summary: 'Construction crews closing outbound lane until evening.',
  status: 'active',
  isAdminVerified: false,
  confirmCount: 3,
  resolvedVoteCount: 0,
  flagCount: 1,
  author: { id: 'u-1', fullName: 'Ada Verified', email: 'ada@example.com' },
}

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchAdminSafetyAlerts.mockResolvedValue({
    alerts: [sampleAdminAlert],
    pagination: { page: 1, limit: 30, total: 1, totalPages: 1 },
  })
  moderateAdminSafetyAlert.mockResolvedValue({ ...sampleAdminAlert, isAdminVerified: true })
})

describe('AdminSafetyAlerts moderation page', () => {
  it('renders safety alerts queue and allows Verify Alert, Mark Resolved, and Remove', async () => {
    render(
      <MemoryRouter>
        <AdminSafetyAlerts />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Road closure near Lugbe junction')).toBeInTheDocument()
    expect(screen.getByText('1 flag')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Verify Alert' }))
    await waitFor(() =>
      expect(moderateAdminSafetyAlert).toHaveBeenCalledWith('alert-1', {
        isAdminVerified: true,
      }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Mark Resolved' }))
    await waitFor(() =>
      expect(moderateAdminSafetyAlert).toHaveBeenCalledWith('alert-1', {
        status: 'resolved',
      }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() =>
      expect(moderateAdminSafetyAlert).toHaveBeenCalledWith('alert-1', {
        status: 'removed',
      }),
    )
  })
})
