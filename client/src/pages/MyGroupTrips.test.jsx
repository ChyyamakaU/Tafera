import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import MyGroupTrips from './MyGroupTrips'
import {
  confirmTripParticipant,
  createGroupTrip,
  deleteTrip,
  fetchMyGroupTrips,
  moderateTripParticipant,
  updateTrip,
} from '../services/trips'

vi.mock('../services/trips', () => ({
  confirmTripParticipant: vi.fn(),
  createGroupTrip: vi.fn(),
  deleteTrip: vi.fn(),
  fetchMyGroupTrips: vi.fn(),
  moderateTripParticipant: vi.fn(),
  updateTrip: vi.fn(),
}))

const organizedTrip = {
  id: 'group-1',
  title: 'Obudu Mountain Resort Getaway',
  description: 'Three days of cable car rides and mountain trails in Cross River State.',
  tripType: 'group',
  status: 'published',
  startDate: '2027-08-01',
  endDate: '2027-08-04',
  maxParticipants: 8,
  approvedCount: 1,
  spotsRemaining: 7,
  pendingRequestCount: 1,
  isOrganizer: true,
  participants: [
    {
      id: 'part-pending',
      status: 'pending',
      user: { id: 'u-pending', fullName: 'Chidi Okafor', profileImage: null },
    },
    {
      id: 'part-approved',
      status: 'approved',
      user: { id: 'u-approved', fullName: 'Amina Bello', profileImage: 'https://example.com/amina.jpg' },
    },
  ],
}

const draftTrip = {
  id: 'group-2',
  title: 'Erin Ijesha Waterfalls Hike',
  description: 'Seven-level waterfall climb in Osun State.',
  tripType: 'group',
  status: 'draft',
  startDate: '2027-10-10',
  endDate: '2027-10-12',
  maxParticipants: 12,
  approvedCount: 0,
  spotsRemaining: 12,
  pendingRequestCount: 0,
  isOrganizer: true,
  participants: [],
}

const renderMyGroupTrips = (auth = {}) => render(
  <MemoryRouter>
    <AuthContext.Provider
      value={{
        isAuthenticated: true,
        isEmailVerified: true,
        isLoading: false,
        user: { id: 'organizer-1', fullName: 'Ada Organiser', isIdentityVerified: true },
        ...auth,
      }}
    >
      <MyGroupTrips />
    </AuthContext.Provider>
  </MemoryRouter>,
)

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.resetAllMocks()
  window.confirm = vi.fn(() => true)
  fetchMyGroupTrips.mockResolvedValue({
    trips: [organizedTrip, draftTrip],
    pagination: { page: 1, limit: 50, total: 2, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
  })
})

describe('My Group Trips organizer dashboard', () => {
  it('loads organizer group trips with pending requests, confirmed participants, and status filters', async () => {
    renderMyGroupTrips()

    expect(await screen.findByText('Obudu Mountain Resort Getaway')).toBeInTheDocument()
    expect(screen.getByText('Erin Ijesha Waterfalls Hike')).toBeInTheDocument()
    expect(screen.getByText('1 pending join request')).toBeInTheDocument()
    expect(screen.getByText('Chidi Okafor')).toBeInTheDocument()
    expect(screen.getByText('Amina Bello')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Browse community Group Trips' })).toHaveAttribute('href', '/group-travel')
    expect(fetchMyGroupTrips).toHaveBeenCalledWith({ page: 1, limit: 50 })

    fireEvent.click(screen.getByRole('button', { name: 'Draft' }))
    expect(screen.queryByText('Obudu Mountain Resort Getaway')).not.toBeInTheDocument()
    expect(screen.getByText('Erin Ijesha Waterfalls Hike')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Published' }))
    expect(screen.getByText('Obudu Mountain Resort Getaway')).toBeInTheDocument()
    expect(screen.queryByText('Erin Ijesha Waterfalls Hike')).not.toBeInTheDocument()
  })

  it('opens the centered creation form with Nigerian destination placeholders and publishes a new group trip', async () => {
    const createdTrip = {
      id: 'group-new',
      title: 'Yankari Game Reserve Safari',
      tripType: 'group',
      status: 'published',
      startDate: '2027-11-01',
      endDate: '2027-11-04',
      maxParticipants: 10,
      approvedCount: 0,
      spotsRemaining: 10,
      pendingRequestCount: 0,
      participants: [],
    }
    createGroupTrip.mockResolvedValue(createdTrip)
    fetchMyGroupTrips
      .mockResolvedValueOnce({ trips: [], pagination: { page: 1, limit: 50, total: 0 } })
      .mockResolvedValueOnce({ trips: [createdTrip], pagination: { page: 1, limit: 50, total: 1 } })

    renderMyGroupTrips()

    expect(await screen.findByText('You haven’t organised a group trip yet')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: '+ Organise a group trip' })[0])

    const formSection = screen.getByRole('region', { name: 'Organise a group trip' })
    expect(formSection.className).toContain('mx-auto')
    expect(formSection.className).toContain('max-w-2xl')

    const titleInput = screen.getByLabelText('Trip title')
    expect(titleInput.placeholder).toContain('Obudu Mountain Resort')
    expect(titleInput.placeholder).toContain('Yankari Game Reserve')
    expect(screen.getByLabelText('Description').placeholder).toContain('Erin Ijesha Waterfalls')

    fireEvent.change(titleInput, { target: { value: 'Yankari Game Reserve Safari' } })
    fireEvent.change(screen.getByLabelText('Description'), { target: { value: 'Wikki Warm Springs and wildlife viewing in Bauchi.' } })
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2027-11-01' } })
    fireEvent.change(screen.getByLabelText('End date'), { target: { value: '2027-11-04' } })
    fireEvent.change(screen.getByLabelText('Maximum participants'), { target: { value: '10' } })
    fireEvent.click(screen.getByRole('button', { name: 'Publish group trip' }))

    await waitFor(() =>
      expect(createGroupTrip).toHaveBeenCalledWith({
        title: 'Yankari Game Reserve Safari',
        description: 'Wikki Warm Springs and wildlife viewing in Bauchi.',
        startDate: '2027-11-01',
        endDate: '2027-11-04',
        maxParticipants: 10,
        status: 'published',
        tripType: 'group',
      }),
    )

    expect(await screen.findByRole('status')).toHaveTextContent('"Yankari Game Reserve Safari" has been created and published to Group Trips.')
    expect(screen.getByText('Yankari Game Reserve Safari')).toBeInTheDocument()
  })

  it('approves and declines pending join requests and removes confirmed participants', async () => {
    moderateTripParticipant.mockResolvedValue({ id: 'part-pending', status: 'approved' })
    renderMyGroupTrips()

    await screen.findByText('Chidi Okafor')
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(moderateTripParticipant).toHaveBeenCalledWith('group-1', 'part-pending', 'approved'))
    expect(await screen.findByRole('status')).toHaveTextContent('Join request approved.')

    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    await waitFor(() => expect(moderateTripParticipant).toHaveBeenCalledWith('group-1', 'part-pending', 'rejected'))
    expect(await screen.findByRole('status')).toHaveTextContent('Join request declined.')

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(moderateTripParticipant).toHaveBeenCalledWith('group-1', 'part-approved', 'cancelled'))
    expect(await screen.findByRole('status')).toHaveTextContent('Participant removed from trip.')
  })

  it('edits, cancels, and deletes an organized group trip', async () => {
    updateTrip.mockResolvedValue({ ...organizedTrip, title: 'Obudu Mountain Resort Extended' })
    deleteTrip.mockResolvedValue(undefined)
    renderMyGroupTrips()

    await screen.findByText('Obudu Mountain Resort Getaway')

    fireEvent.click(screen.getAllByRole('button', { name: 'Edit trip' })[0])
    fireEvent.change(screen.getByLabelText('Trip title'), { target: { value: 'Obudu Mountain Resort Extended' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updateTrip).toHaveBeenCalledWith('group-1', expect.objectContaining({
      title: 'Obudu Mountain Resort Extended',
      tripType: 'group',
    })))
    expect(await screen.findByRole('status')).toHaveTextContent('Group trip details updated.')

    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel trip' })[0])
    await waitFor(() => expect(updateTrip).toHaveBeenCalledWith('group-1', { status: 'cancelled' }))
    expect(await screen.findByRole('status')).toHaveTextContent('"Obudu Mountain Resort Getaway" has been cancelled.')

    fireEvent.click(screen.getAllByRole('button', { name: 'Delete trip' })[0])
    await waitFor(() => expect(deleteTrip).toHaveBeenCalledWith('group-1'))
    expect(screen.queryByText('Obudu Mountain Resort Getaway')).not.toBeInTheDocument()
  })

  it('gates Group Trip creation for email-verified users who have not completed NIN + Selfie verification', async () => {
    fetchMyGroupTrips.mockResolvedValueOnce({ trips: [], pagination: { page: 1, limit: 50, total: 0 } })
    renderMyGroupTrips({
      user: { id: 'member-1', fullName: 'Email Only Member', isIdentityVerified: false },
    })

    expect(
      await screen.findByText('Complete NIN + Selfie verification to organize Group Trips'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Complete NIN & Selfie Verification' })).toHaveAttribute(
      'href',
      '/settings#verification',
    )
    expect(screen.getByRole('link', { name: 'Plan a Personal Trip' })).toHaveAttribute(
      'href',
      '/trips',
    )
    expect(screen.queryByRole('button', { name: '+ Organise a group trip' })).not.toBeInTheDocument()
  })

  it('toggles seat confirmation for approved participants on My Group Trips', async () => {
    confirmTripParticipant.mockResolvedValue({
      id: 'part-approved',
      status: 'approved',
      confirmedAt: '2026-12-07T08:00:00.000Z',
      isConfirmed: true,
    })

    renderMyGroupTrips()

    expect(await screen.findByText('Amina Bello')).toBeInTheDocument()
    expect(screen.getByText('Awaiting confirmation')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Mark confirmed' }))
    await waitFor(() =>
      expect(confirmTripParticipant).toHaveBeenCalledWith('group-1', 'part-approved', true),
    )
    expect(await screen.findByRole('status')).toHaveTextContent('Participant seat marked as confirmed.')
  })
})
