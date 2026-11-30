import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AdminIdentityVerifications from './AdminIdentityVerifications'
import {
  fetchAdminIdentityVerifications,
  verifyAdminIdentity,
} from '../../services/admin'

vi.mock('../../services/admin', () => ({
  fetchAdminIdentityVerifications: vi.fn(),
  verifyAdminIdentity: vi.fn(),
}))

const pendingMember = {
  userId: 'user-1',
  fullName: 'Tunde Balogun',
  email: 'tunde@example.com',
  username: 'tunde',
  status: 'pending',
  isIdentityVerified: false,
  maskedNin: '*******4321',
  selfieImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/tunde-selfie.jpg',
}

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchAdminIdentityVerifications.mockResolvedValue({
    verifications: [pendingMember],
    pagination: { page: 1, limit: 30, total: 1, totalPages: 1 },
  })
})

describe('AdminIdentityVerifications page', () => {
  it('displays pending member NIN (masked) and selfie and supports Approve and Reject', async () => {
    verifyAdminIdentity.mockResolvedValue({ ...pendingMember, status: 'verified' })

    render(
      <MemoryRouter>
        <AdminIdentityVerifications />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Tunde Balogun')).toBeInTheDocument()
    expect(screen.getByText('*******4321')).toBeInTheDocument()
    expect(screen.getByAltText('Tunde Balogun identity selfie')).toHaveAttribute(
      'src',
      pendingMember.selfieImageUrl,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() =>
      expect(verifyAdminIdentity).toHaveBeenCalledWith('user-1', { status: 'verified' }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    fireEvent.change(screen.getByLabelText('Rejection reason (shown to member)'), {
      target: { value: 'Selfie is blurry.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reject' }))

    await waitFor(() =>
      expect(verifyAdminIdentity).toHaveBeenCalledWith('user-1', {
        status: 'rejected',
        rejectionReason: 'Selfie is blurry.',
      }),
    )
  })
})
