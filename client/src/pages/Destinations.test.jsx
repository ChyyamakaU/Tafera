import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import Destinations from './Destinations'
import { fetchDestinations } from '../services/destinations'

vi.mock('../services/destinations', () => ({
  fetchDestinations: vi.fn(),
}))

const DESTINATION = {
  id: 'destination-1',
  name: 'Obudu Mountain Resort',
  slug: 'obudu-mountain-resort',
  country: 'Nigeria',
  state: 'Cross River',
  location: 'Calabar, Cross River State',
  description: 'Highland plateau famous for cool mountain mist, cable cars, and canopy views.',
  featured: true,
  createdAt: '2026-11-15T00:00:00.000Z',
  coverImage: {
    id: 'photo-1',
    imageUrl: 'https://images.example/obudu.jpg',
    altText: 'Obudu Mountain Resort plateau',
  },
  creator: {
    id: 'traveller-2',
    fullName: 'Ada Traveller',
    profileImage: 'https://images.example/ada.jpg',
  },
}

const renderPage = (auth = { isAuthenticated: false, isEmailVerified: false, isLoading: false, user: null }) =>
  render(
    <MemoryRouter>
      <AuthContext.Provider value={auth}>
        <Destinations />
      </AuthContext.Provider>
    </MemoryRouter>,
  )

describe('Explore destinations community discovery', () => {
  beforeEach(() => vi.clearAllMocks())

  it('shows published community destinations with cover, contributor name/avatar, location, and detail link for public visitors', async () => {
    fetchDestinations.mockResolvedValue({
      destinations: [DESTINATION],
      pagination: { page: 1, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    })

    renderPage()

    expect(await screen.findByRole('heading', { name: 'Obudu Mountain Resort' })).toBeInTheDocument()
    expect(screen.getByText('Calabar, Cross River State')).toBeInTheDocument()
    expect(screen.getByText(/Highland plateau famous/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ada Traveller' })).toHaveAttribute('href', '/users/traveller-2')
    expect(screen.getByAltText('Ada Traveller')).toHaveAttribute('src', 'https://images.example/ada.jpg')
    expect(screen.getByRole('link', { name: 'Explore Obudu Mountain Resort' })).toHaveAttribute('href', '/destinations/obudu-mountain-resort')
    expect(screen.getByPlaceholderText(/Obudu Mountain Resort/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Nigeria')).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Cross River, Lagos, Bauchi/i)).toBeInTheDocument()
    await waitFor(() => expect(fetchDestinations).toHaveBeenCalledWith({
      q: '', country: '', state: '', sort: 'featured', page: 1, limit: 12,
    }))
  })

  it('searches public destinations by Nigerian location, country, state, and sort order', async () => {
    fetchDestinations.mockResolvedValue({
      destinations: [],
      pagination: { page: 1, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false },
    })

    renderPage({ isAuthenticated: true, isEmailVerified: true, isLoading: false, user: { id: 'user-1' } })

    expect(screen.getByRole('link', { name: 'Contribute a destination' })).toHaveAttribute('href', '/my-destinations')

    fireEvent.change(screen.getByLabelText('Destination or location'), { target: { value: 'Yankari' } })
    fireEvent.change(screen.getByLabelText('Country'), { target: { value: 'Nigeria' } })
    fireEvent.change(screen.getByLabelText('State or region'), { target: { value: 'Bauchi' } })
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'createdAt' } })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))

    await waitFor(() => expect(fetchDestinations).toHaveBeenLastCalledWith({
      q: 'Yankari', country: 'Nigeria', state: 'Bauchi', sort: 'createdAt', page: 1, limit: 12,
    }))
  })

  it('shows an authentic Nigerian empty state when no destinations are published yet', async () => {
    fetchDestinations.mockResolvedValue({
      destinations: [],
      pagination: { page: 1, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false },
    })

    renderPage({ isAuthenticated: true, isEmailVerified: true, isLoading: false, user: { id: 'user-1' } })

    expect(await screen.findByRole('heading', { name: 'No destinations shared yet' })).toBeInTheDocument()
    expect(screen.getByText(/Obudu Mountain Resort, Lekki Conservation Centre, or Idanre Hills/i)).toBeInTheDocument()
  })
})
