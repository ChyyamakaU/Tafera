import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import GroupTravel from './GroupTravel'
import { fetchPublicGroupTrips, leaveTrip, requestToJoinTrip } from '../services/trips'

vi.mock('../services/trips', () => ({
  fetchPublicGroupTrips: vi.fn(),
  leaveTrip: vi.fn(),
  requestToJoinTrip: vi.fn(),
}))

vi.mock('../services/safetyAlerts', () => ({
  fetchSafetyAlerts: vi.fn(() => Promise.resolve({ alerts: [] })),
}))

const group = {
  id: 'group-1',
  title: 'Obudu Mountain Resort Weekend',
  description: 'Cable car rides, mountain trails, and cool misty mornings in Cross River State.',
  tripType: 'group',
  status: 'published',
  startDate: '2027-08-01',
  endDate: '2027-08-10',
  maxParticipants: 8,
  approvedCount: 5,
  spotsRemaining: 3,
  isOrganizer: false,
  myParticipation: null,
  destinations: [{ id: 'dest-1', name: 'Obudu Mountain Resort' }],
  creator: { id: 'organizer', fullName: 'Trip Host', profileImage: 'https://example.com/host.jpg' },
}

const groupPageTwo = {
  id: 'group-2',
  title: 'Yankari Game Reserve Safari',
  tripType: 'group',
  status: 'published',
  startDate: '2027-09-04',
  endDate: '2027-09-07',
  maxParticipants: 10,
  approvedCount: 4,
  spotsRemaining: 6,
  isOrganizer: false,
  myParticipation: null,
  destinations: [{ id: 'dest-2', name: 'Yankari Game Reserve' }],
  creator: { id: 'organizer-2', fullName: 'Sade Ade', profileImage: null },
}

const renderGroupTravel = (auth = {}) => render(
  <MemoryRouter>
    <AuthContext.Provider value={{ isAuthenticated: true, isEmailVerified: true, isLoading: false, user: { id: 'traveller' }, ...auth }}>
      <GroupTravel />
    </AuthContext.Provider>
  </MemoryRouter>,
)

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchPublicGroupTrips.mockResolvedValue({
    trips: [group],
    pagination: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
  })
})

describe('Group travel community discovery page', () => {
  it('discovers published community group trips with organizer, destination tags, capacity, and My Group Trips CTA', async () => {
    renderGroupTravel()
    expect(await screen.findByText('Obudu Mountain Resort Weekend')).toBeInTheDocument()
    expect(screen.getByText('Obudu Mountain Resort')).toBeInTheDocument()
    expect(screen.getByAltText('Trip Host')).toHaveAttribute('src', 'https://example.com/host.jpg')
    expect(screen.getByRole('link', { name: 'Trip Host' })).toHaveAttribute('href', '/users/organizer')
    expect(screen.getByText(/3 places remaining/)).toBeInTheDocument()
    expect(screen.getByText(/5 going/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Organise a group trip' })).toHaveAttribute('href', '/my-group-trips')
    expect(fetchPublicGroupTrips).toHaveBeenCalledWith({ page: 1, limit: 12 })
    expect(screen.queryByRole('navigation', { name: 'Discover group trips pagination' })).not.toBeInTheDocument()
  })

  it('allows guests to browse community group trips and prompts them to sign in to join or organise', async () => {
    renderGroupTravel({ isAuthenticated: false, isEmailVerified: false, user: null })
    expect(await screen.findByText('Obudu Mountain Resort Weekend')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in to join' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: 'Sign in to join or organise' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('button', { name: 'Request to join' })).not.toBeInTheDocument()
  })

  it('paginates published group trips and shows a loading skeleton during page transitions', async () => {
    let resolvePageTwo
    fetchPublicGroupTrips
      .mockResolvedValueOnce({
        trips: [group],
        pagination: { page: 1, limit: 12, total: 24, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePageTwo = () =>
              resolve({
                trips: [groupPageTwo],
                pagination: { page: 2, limit: 12, total: 24, totalPages: 2, hasNextPage: false, hasPreviousPage: true },
              })
          }),
      )
      .mockResolvedValueOnce({
        trips: [group],
        pagination: { page: 1, limit: 12, total: 24, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
      })

    renderGroupTravel()

    expect(await screen.findByText('Obudu Mountain Resort Weekend')).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next' })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page')

    fireEvent.click(screen.getByRole('button', { name: 'Next' }))

    expect(fetchPublicGroupTrips).toHaveBeenLastCalledWith({ page: 2, limit: 12 })
    expect(screen.getByLabelText('Loading group trips')).toBeInTheDocument()

    resolvePageTwo()

    expect(await screen.findByText('Yankari Game Reserve Safari')).toBeInTheDocument()
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Previous' })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page')

    fireEvent.click(screen.getByRole('button', { name: 'Previous' }))

    expect(await screen.findByText('Obudu Mountain Resort Weekend')).toBeInTheDocument()
    expect(fetchPublicGroupTrips).toHaveBeenLastCalledWith({ page: 1, limit: 12 })
  })

  it('shows clear empty states when no published group trips exist or when a page has none', async () => {
    fetchPublicGroupTrips.mockResolvedValueOnce({
      trips: [],
      pagination: { page: 1, limit: 12, total: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false },
    })

    renderGroupTravel()
    expect(await screen.findByText('No open group trips are available right now.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Go to My Group Trips' })).toHaveAttribute('href', '/my-group-trips')
    cleanup()

    fetchPublicGroupTrips.mockResolvedValueOnce({
      trips: [],
      pagination: { page: 2, limit: 12, total: 12, totalPages: 2, hasNextPage: false, hasPreviousPage: true },
    })

    renderGroupTravel()
    expect(await screen.findByText('No published group trips appear on this page.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous' })).not.toBeDisabled()
  })

  it('allows a verified traveler to request to join and then leave a community group trip', async () => {
    requestToJoinTrip.mockResolvedValue({ id: 'participation-1', status: 'pending' })
    leaveTrip.mockResolvedValue({ id: 'participation-1', status: 'cancelled' })
    fetchPublicGroupTrips
      .mockResolvedValueOnce({
        trips: [group],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
      })
      .mockResolvedValueOnce({
        trips: [{ ...group, myParticipation: { id: 'participation-1', status: 'pending' } }],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
      })
      .mockResolvedValueOnce({
        trips: [{ ...group, myParticipation: { id: 'participation-1', status: 'cancelled' } }],
        pagination: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
      })

    renderGroupTravel()
    fireEvent.click(await screen.findByRole('button', { name: 'Request to join' }))
    await waitFor(() => expect(requestToJoinTrip).toHaveBeenCalledWith(group.id))
    expect(await screen.findByText('Request pending')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Leave trip' }))
    await waitFor(() => expect(leaveTrip).toHaveBeenCalledWith(group.id))
    expect(await screen.findByText('You left this trip')).toBeInTheDocument()
  })

  it('labels trips organized by the current user and links them to My Group Trips', async () => {
    fetchPublicGroupTrips.mockResolvedValue({
      trips: [{ ...group, isOrganizer: true, creator: { id: 'traveller', fullName: 'Me' } }],
      pagination: { page: 1, limit: 12, total: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
    })
    renderGroupTravel()
    expect(await screen.findByText('Your trip')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Manage in My Group Trips' })).toHaveAttribute('href', '/my-group-trips')
    expect(screen.queryByRole('button', { name: 'Request to join' })).not.toBeInTheDocument()
  })

  it('shows a verification banner and hides join buttons for unverified accounts', async () => {
    renderGroupTravel({ isAuthenticated: true, isEmailVerified: false })
    expect(await screen.findByText('Obudu Mountain Resort Weekend')).toBeInTheDocument()
    expect(screen.getByText(/Verify your email to request a spot or organise group trips/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Request to join' })).not.toBeInTheDocument()
  })
})
