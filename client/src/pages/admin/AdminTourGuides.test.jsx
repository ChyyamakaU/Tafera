import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import AdminTourGuides from './AdminTourGuides'
import { fetchAdminTourGuides, verifyAdminTourGuide } from '../../services/admin'

vi.mock('../../services/admin', () => ({
  fetchAdminTourGuides: vi.fn(),
  verifyAdminTourGuide: vi.fn(),
}))

const pendingApplication = {
  id: 'app-1',
  userId: 'user-1',
  city: 'Lekki',
  state: 'Lagos',
  bio: 'Lagos cultural and coastal guide.',
  specialties: ['City Tours', 'Food & Nightlife'],
  languages: ['English', 'Yoruba'],
  dailyRate: 35000,
  yearsExperience: 3,
  verificationStatus: 'pending',
  maskedNin: '*******1234',
  selfieImageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/selfie-1.jpg',
  user: {
    id: 'user-1',
    fullName: 'Kemi Adeyemi',
    email: 'kemi@example.com',
  },
}

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchAdminTourGuides.mockResolvedValue({
    applications: [pendingApplication],
    pagination: { page: 1, limit: 30, total: 1, totalPages: 1 },
  })
})

describe('AdminTourGuides verification page', () => {
  it('displays applicant details, masked NIN, and selfie photo and allows Approve/Reject', async () => {
    verifyAdminTourGuide.mockResolvedValue({ ...pendingApplication, verificationStatus: 'verified' })

    render(
      <MemoryRouter>
        <AdminTourGuides />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Kemi Adeyemi')).toBeInTheDocument()
    expect(screen.getByText('*******1234')).toBeInTheDocument()
    expect(screen.getByAltText('Kemi Adeyemi verification selfie')).toHaveAttribute(
      'src',
      pendingApplication.selfieImageUrl,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() =>
      expect(verifyAdminTourGuide).toHaveBeenCalledWith('app-1', {
        status: 'verified',
      }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))
    fireEvent.change(screen.getByLabelText('Rejection reason (shown to applicant)'), {
      target: { value: 'Please retake selfie in bright daylight.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Reject' }))

    await waitFor(() =>
      expect(verifyAdminTourGuide).toHaveBeenCalledWith('app-1', {
        status: 'rejected',
        rejectionReason: 'Please retake selfie in bright daylight.',
      }),
    )
  })
})
