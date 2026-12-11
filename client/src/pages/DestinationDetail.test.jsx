import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import DestinationDetail from './DestinationDetail'
import {
  deleteDestinationImage,
  fetchDestination,
  fetchDestinationGuides,
  uploadDestinationImage,
} from '../services/destinations'

vi.mock('../services/destinations', () => ({
  fetchDestination: vi.fn(),
  fetchDestinationGuides: vi.fn(),
  uploadDestinationImage: vi.fn(),
  deleteDestinationImage: vi.fn(),
}))

vi.mock('../services/wishlists', () => ({
  fetchWishlists: vi.fn(() =>
    Promise.resolve({ destinations: [], trips: [], savedIds: { destination: [], trip: [] } }),
  ),
  saveWishlistItem: vi.fn(() => Promise.resolve({ created: true })),
  removeWishlistItem: vi.fn(() => Promise.resolve({ removed: true })),
}))

vi.mock('../services/safetyAlerts', () => ({
  fetchSafetyAlerts: vi.fn(() => Promise.resolve({ alerts: [] })),
}))

const DESTINATION = {
  id: 'destination-1',
  name: 'Lekki Conservation Centre',
  slug: 'lekki-conservation-centre',
  country: 'Nigeria',
  state: 'Lagos',
  location: 'Lekki, Lagos',
  description: 'Coastal nature reserve featuring Africa’s longest canopy walkway and swamp boardwalks.',
  creator: { id: 'traveller-2', fullName: 'Chidi Explorer', profileImage: null },
  isOwner: false,
  images: [{
    id: 'photo-community',
    imageUrl: 'https://images.example/lekki.jpg',
    caption: 'Walking across the canopy bridge',
    uploadedAt: '2026-11-01T00:00:00.000Z',
    contributor: { id: 'traveller-2', fullName: 'Chidi Explorer' },
  }],
}

const renderDestination = (authValue) => render(
  <MemoryRouter initialEntries={['/destinations/lekki-conservation-centre']}>
    <AuthContext.Provider value={authValue}>
      <Routes>
        <Route path="/destinations/:slug" element={<DestinationDetail />} />
      </Routes>
    </AuthContext.Provider>
  </MemoryRouter>,
)

describe('DestinationDetail traveller gallery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchDestination.mockResolvedValue(DESTINATION)
    fetchDestinationGuides.mockResolvedValue([])
  })

  afterEach(() => {
    cleanup()
  })

  it('lets an authenticated traveller upload a captioned photo and shows their contribution after refresh', async () => {
    const ownPhoto = {
      id: 'photo-own',
      imageUrl: 'https://images.example/own.jpg',
      caption: 'Morning breeze above the treetops',
      uploadedAt: '2026-11-02T00:00:00.000Z',
      contributor: { id: 'traveller-1', fullName: 'Ada Traveller' },
    }
    fetchDestination
      .mockResolvedValueOnce(DESTINATION)
      .mockResolvedValueOnce({ ...DESTINATION, images: [...DESTINATION.images, ownPhoto] })
    uploadDestinationImage.mockResolvedValue(ownPhoto)
    deleteDestinationImage.mockResolvedValue(undefined)

    renderDestination({ user: { id: 'traveller-1', role: 'user' }, isAuthenticated: true, isEmailVerified: true })

    expect(await screen.findByRole('link', { name: 'Chidi Explorer' })).toHaveAttribute('href', '/users/traveller-2')
    expect(screen.getByRole('link', { name: 'Upload photos' })).toHaveAttribute('href', '#destination-photo')
    const photo = new File(['image-data'], 'lekki.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Upload a photo'), { target: { files: [photo] } })
    fireEvent.change(screen.getByLabelText(/Caption/), { target: { value: ownPhoto.caption } })
    fireEvent.submit(screen.getByRole('button', { name: 'Upload photo' }).closest('form'))

    await waitFor(() => expect(uploadDestinationImage).toHaveBeenCalledWith('destination-1', {
      file: photo,
      caption: ownPhoto.caption,
    }))
    expect(await screen.findByText(/^Your contributions/)).toBeInTheDocument()
    expect(screen.getByText('Morning breeze above the treetops')).toBeInTheDocument()
    expect(screen.getByText('Your photo')).toBeInTheDocument()
    expect(screen.getByText('Your photo was added to the destination gallery.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Delete photo Morning breeze above the treetops' }))
    await waitFor(() => expect(deleteDestinationImage).toHaveBeenCalledWith('destination-1', 'photo-own'))
  })

  it('shows public gallery attribution and offers sign-in rather than upload to guests', async () => {
    renderDestination({ user: null, isAuthenticated: false, isEmailVerified: false })

    expect(await screen.findByRole('link', { name: 'Chidi Explorer' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in to contribute' })).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('link', { name: 'Upload photos' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Upload a photo')).not.toBeInTheDocument()
  })

  it('renders Know Before You Go metadata and contextual verified local guides with inquiry modal trigger', async () => {
    fetchDestination.mockResolvedValue({
      ...DESTINATION,
      budgetTier: 'mid_range',
      bestSeason: 'Nov – Mar (Dry season)',
      roadAccess: '4x4_recommended',
      localGuideRecommended: true,
    })
    fetchDestinationGuides.mockResolvedValue([
      {
        id: 'guide-profile-1',
        userId: 'guide-user-1',
        city: 'Lekki',
        state: 'Lagos',
        specialties: ['Nature Walks', 'Canopy Tours'],
        dailyRate: 30000,
        verificationStatus: 'verified',
        isVerified: true,
        user: {
          id: 'guide-user-1',
          fullName: 'Tunde Bakare',
          profileImage: null,
        },
      },
    ])

    renderDestination({
      user: { id: 'traveller-1', role: 'user' },
      isAuthenticated: true,
      isEmailVerified: true,
    })

    expect(await screen.findByRole('heading', { name: 'Know Before You Go' })).toBeInTheDocument()
    expect(screen.getByText('₦₦ Mid-range')).toBeInTheDocument()
    expect(screen.getByText('Nov – Mar (Dry season)')).toBeInTheDocument()
    expect(screen.getByText('4x4 recommended')).toBeInTheDocument()
    expect(screen.getByText('Local guide recommended')).toBeInTheDocument()

    expect(screen.getByText('Tunde Bakare')).toBeInTheDocument()
    expect(screen.getByText('Verified Guide')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Send Inquiry' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText(/Send a structured trip inquiry to Tunde Bakare/i)).toBeInTheDocument()
  })

  it('renders an Open in Google Maps link with safe external attributes for the destination', async () => {
    renderDestination({ user: null, isAuthenticated: false, isEmailVerified: false })

    const mapsLink = await screen.findByRole('link', { name: /Open in Google Maps/i })
    expect(mapsLink).toHaveAttribute(
      'href',
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        'Lekki Conservation Centre, Lekki, Lagos, Nigeria',
      )}`,
    )
    expect(mapsLink).toHaveAttribute('target', '_blank')
    expect(mapsLink).toHaveAttribute('rel', 'noopener noreferrer')
  })
})
