import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import TourGuides from './TourGuides'
import {
  fetchMyTourGuide,
  fetchTourGuides,
  requestTourGuide,
} from '../services/tourGuides'

vi.mock('../services/tourGuides', () => ({
  fetchMyTourGuide: vi.fn(),
  fetchTourGuides: vi.fn(),
  requestTourGuide: vi.fn(),
}))

const sampleGuide = {
  id: 'guide-profile-1',
  userId: 'guide-user-1',
  city: 'Calabar',
  state: 'Cross River',
  bio: 'Certified local guide leading Obudu Mountain Resort hikes and Calabar heritage tours.',
  specialties: ['Nature & Waterfalls', 'Cultural Heritage'],
  languages: ['English', 'Efik'],
  dailyRate: 35000,
  yearsExperience: 5,
  verificationStatus: 'verified',
  isVerified: true,
  user: {
    id: 'guide-user-1',
    fullName: 'Ekaette Bassey',
    username: 'ekaette',
    profileImage: 'https://example.com/ekaette.jpg',
  },
}

const renderTourGuides = (auth = {}) =>
  render(
    <MemoryRouter>
      <AuthContext.Provider
        value={{
          isAuthenticated: true,
          isEmailVerified: true,
          isLoading: false,
          user: { id: 'traveller-1', fullName: 'Tunde Traveller', isVerifiedTourGuide: false },
          ...auth,
        }}
      >
        <TourGuides />
      </AuthContext.Provider>
    </MemoryRouter>,
  )

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchTourGuides.mockResolvedValue({
    guides: [sampleGuide],
    pagination: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
  })
  fetchMyTourGuide.mockResolvedValue({
    profile: null,
    incomingRequests: [],
    outgoingRequests: [],
  })
})

describe('TourGuides community directory page', () => {
  it('renders verified tour guides, filters by Nigerian state/city, and links to Become a Tour Guide', async () => {
    renderTourGuides()

    expect(await screen.findByText('Ekaette Bassey')).toBeInTheDocument()
    expect(screen.getByText('Verified Tour Guide')).toBeInTheDocument()
    expect(screen.getByText('Calabar, Cross River')).toBeInTheDocument()
    expect(screen.getByText('Nature & Waterfalls')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Become a Tour Guide' })).toHaveAttribute(
      'href',
      '/my-tour-guide',
    )

    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'Cross River' } })
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Calabar' } })
    fireEvent.click(screen.getByRole('button', { name: 'Filter guides' }))

    await waitFor(() =>
      expect(fetchTourGuides).toHaveBeenLastCalledWith({
        page: 1,
        limit: 12,
        search: '',
        city: 'Calabar',
        state: 'Cross River',
      }),
    )
  })

  it('opens the Request Guide modal and submits a guide request', async () => {
    requestTourGuide.mockResolvedValue({ id: 'req-1', status: 'pending' })
    renderTourGuides()

    fireEvent.click(await screen.findByRole('button', { name: 'Request Guide' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-08-10' } })
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2027-08-12' } })
    fireEvent.change(screen.getByLabelText('Group size'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('Trip notes & interests'), {
      target: { value: 'Exploring Obudu Mountain Resort cable car' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send request' }))

    await waitFor(() =>
      expect(requestTourGuide).toHaveBeenCalledWith('guide-profile-1', {
        city: 'Calabar',
        state: 'Cross River',
        startDate: '2027-08-10',
        endDate: '2027-08-12',
        groupSize: 3,
        notes: 'Exploring Obudu Mountain Resort cable car',
      }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Your tour guide request has been sent to Ekaette Bassey.',
    )
  })

  it('shows View Guide Application when the user has an existing pending application', async () => {
    fetchMyTourGuide.mockResolvedValueOnce({
      profile: { id: 'p-1', verificationStatus: 'pending' },
      incomingRequests: [],
      outgoingRequests: [],
    })

    renderTourGuides()
    expect(await screen.findByRole('link', { name: 'View Guide Application' })).toHaveAttribute(
      'href',
      '/my-tour-guide',
    )
  })
})
