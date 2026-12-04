import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import MyTourGuide from './MyTourGuide'
import {
  applyAsTourGuide,
  fetchMyTourGuide,
  updateTourGuideRequest,
} from '../services/tourGuides'

vi.mock('../services/tourGuides', () => ({
  applyAsTourGuide: vi.fn(),
  fetchMyTourGuide: vi.fn(),
  updateTourGuideRequest: vi.fn(),
}))

const renderMyTourGuide = (auth = {}) =>
  render(
    <MemoryRouter>
      <AuthContext.Provider
        value={{
          isAuthenticated: true,
          isEmailVerified: true,
          isLoading: false,
          user: { id: 'user-1', fullName: 'Ada Traveller', isVerifiedTourGuide: false },
          ...auth,
        }}
      >
        <MyTourGuide />
      </AuthContext.Provider>
    </MemoryRouter>,
  )

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.resetAllMocks()
})

describe('MyTourGuide application and approved guide dashboard', () => {
  it('renders centered application form with NIN and selfie upload for new applicants', async () => {
    fetchMyTourGuide.mockResolvedValue({
      profile: null,
      incomingRequests: [],
      outgoingRequests: [],
    })
    applyAsTourGuide.mockResolvedValue({
      id: 'guide-1',
      city: 'Lekki',
      state: 'Lagos',
      verificationStatus: 'pending',
      maskedNin: '*******8901',
    })

    renderMyTourGuide()

    const formSection = await screen.findByRole('region', {
      name: 'Tour guide verification application',
    })
    expect(formSection.className).toContain('mx-auto')
    expect(formSection.className).toContain('max-w-2xl')
    expect(
      screen.getByText(/Your NIN and selfie are used solely to verify your identity and guide authenticity/i),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy')

    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Lekki' } })
    fireEvent.change(screen.getByLabelText('Nigerian State'), { target: { value: 'Lagos' } })
    fireEvent.change(screen.getByLabelText('Guide Bio'), {
      target: {
        value: 'Guiding visitors across Lekki Conservation Centre, art galleries, and Lagos beaches.',
      },
    })
    fireEvent.change(screen.getByLabelText('Daily Rate in NGN (optional)'), {
      target: { value: '30000' },
    })
    fireEvent.change(screen.getByLabelText('National Identification Number (11-digit NIN)'), {
      target: { value: '12345678901' },
    })

    const selfieFile = new File(['jpegdata'], 'selfie.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Selfie Verification Photo'), {
      target: { files: [selfieFile] },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit verification application' }))

    await waitFor(() =>
      expect(applyAsTourGuide).toHaveBeenCalledWith(
        expect.objectContaining({
          city: 'Lekki',
          state: 'Lagos',
          nin: '12345678901',
          selfie: selfieFile,
        }),
      ),
    )

    expect(await screen.findByText('Pending Review')).toBeInTheDocument()
  })

  it('shows Action Needed banner with rejection reason for rejected applicants', async () => {
    fetchMyTourGuide.mockResolvedValue({
      profile: {
        id: 'guide-1',
        city: 'Bauchi',
        state: 'Bauchi',
        bio: 'Yankari Game Reserve safari guide with 4 years local experience.',
        specialties: ['Wildlife & Safari'],
        languages: ['English', 'Hausa'],
        verificationStatus: 'rejected',
        rejectionReason: 'Selfie photo was too dark to verify identity.',
        maskedNin: '*******4321',
      },
      incomingRequests: [],
      outgoingRequests: [],
    })

    renderMyTourGuide()

    expect(await screen.findByText('Action Needed')).toBeInTheDocument()
    expect(screen.getByText('Selfie photo was too dark to verify identity.')).toBeInTheDocument()
    expect(screen.getByText('Resubmit your Tour Guide application')).toBeInTheDocument()
  })

  it('renders full approved guide dashboard with incoming request moderation and outgoing cancellation', async () => {
    fetchMyTourGuide.mockResolvedValue({
      profile: {
        id: 'guide-1',
        city: 'Calabar',
        state: 'Cross River',
        bio: 'Obudu Mountain Resort guide.',
        specialties: ['Nature & Waterfalls'],
        languages: ['English'],
        verificationStatus: 'verified',
        maskedNin: '*******9999',
      },
      incomingRequests: [
        {
          id: 'req-in-1',
          city: 'Calabar',
          state: 'Cross River',
          startDate: '2027-07-10',
          endDate: '2027-07-12',
          groupSize: 2,
          notes: 'Cable car and waterfall trek',
          status: 'pending',
          requester: { id: 'trav-1', fullName: 'Chidi Okafor' },
        },
        {
          id: 'req-in-2',
          city: 'Calabar',
          state: 'Cross River',
          startDate: '2027-07-20',
          endDate: '2027-07-21',
          groupSize: 4,
          notes: 'City heritage walk',
          status: 'accepted',
          requester: { id: 'trav-2', fullName: 'Amina Bello' },
        },
      ],
      outgoingRequests: [
        {
          id: 'req-out-1',
          city: 'Osogbo',
          state: 'Osun',
          startDate: '2027-09-01',
          endDate: '2027-09-02',
          groupSize: 1,
          notes: 'Erin Ijesha Waterfalls',
          status: 'pending',
          guide: { id: 'guide-2', user: { id: 'u-2', fullName: 'Femi Ade' } },
        },
      ],
    })
    updateTourGuideRequest.mockResolvedValue({ status: 'accepted' })

    renderMyTourGuide({
      user: { id: 'user-1', fullName: 'Ada Guide', isVerifiedTourGuide: true },
    })

    expect(await screen.findByText('Verified Tour Guide')).toBeInTheDocument()
    expect(screen.getByText('Verified Member')).toBeInTheDocument()
    expect(screen.getByText('Chidi Okafor')).toBeInTheDocument()
    expect(screen.getByText('Amina Bello')).toBeInTheDocument()
    expect(screen.getByText('Femi Ade')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Accept' }))
    await waitFor(() => expect(updateTourGuideRequest).toHaveBeenCalledWith('req-in-1', 'accepted'))

    fireEvent.click(screen.getByRole('button', { name: 'Mark Completed' }))
    await waitFor(() => expect(updateTourGuideRequest).toHaveBeenCalledWith('req-in-2', 'completed'))

    fireEvent.click(screen.getByRole('button', { name: 'Cancel Request' }))
    await waitFor(() => expect(updateTourGuideRequest).toHaveBeenCalledWith('req-out-1', 'cancelled'))
  })
})
