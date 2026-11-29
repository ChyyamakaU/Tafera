import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import MyDestinationDetail from './MyDestinationDetail'
import {
  deleteDestination,
  deleteDestinationImage,
  fetchMyDestination,
  updateDestination,
  uploadDestinationImage,
} from '../services/destinations'

vi.mock('../services/destinations', () => ({
  fetchMyDestination: vi.fn(),
  updateDestination: vi.fn(),
  deleteDestination: vi.fn(),
  uploadDestinationImage: vi.fn(),
  deleteDestinationImage: vi.fn(),
}))

const DESTINATION = {
  id: 'destination-1',
  name: 'Idanre Hills',
  slug: 'idanre-hills',
  country: 'Nigeria',
  state: 'Ondo',
  location: 'Idanre, Ondo State',
  description: 'Historic hill settlement reached by climbing over 600 stone steps.',
  isCreator: true,
  contributedPhotoCount: 1,
  images: [{
    id: 'photo-own',
    imageUrl: 'https://images.example/idanre.jpg',
    caption: 'View from the summit of Idanre Hills',
    uploadedAt: '2026-11-02T00:00:00.000Z',
  }],
}

const renderDetail = () => render(
  <MemoryRouter initialEntries={['/my-destinations/idanre-hills']}>
    <Routes>
      <Route path="/my-destinations/:slug" element={<MyDestinationDetail />} />
      <Route path="/my-destinations" element={<div>My Destinations Hub</div>} />
    </Routes>
  </MemoryRouter>,
)

describe('My Destination detail', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchMyDestination.mockResolvedValue(DESTINATION)
    deleteDestinationImage.mockResolvedValue(undefined)
    deleteDestination.mockResolvedValue(undefined)
    uploadDestinationImage.mockResolvedValue({
      id: 'photo-2',
      imageUrl: 'https://images.example/idanre-2.jpg',
      caption: 'Old palace ruins',
      uploadedAt: '2026-11-05T00:00:00.000Z',
    })
  })

  it('shows owned destination edit controls, user contributions, and link to public gallery', async () => {
    updateDestination.mockResolvedValue({
      ...DESTINATION,
      description: 'Updated Idanre Hills guide with dry-season hiking tips.',
    })

    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Idanre Hills' })).toBeInTheDocument()
    expect(screen.getByText('View from the summit of Idanre Hills')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'View public gallery' })).toHaveAttribute('href', '/destinations/idanre-hills')
    await waitFor(() => expect(fetchMyDestination).toHaveBeenCalledWith('idanre-hills'))

    fireEvent.change(screen.getByLabelText(/Description & travel tips/i), {
      target: { value: 'Updated Idanre Hills guide with dry-season hiking tips.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(updateDestination).toHaveBeenCalledWith(
        'destination-1',
        expect.objectContaining({
          name: 'Idanre Hills',
          description: 'Updated Idanre Hills guide with dry-season hiking tips.',
        }),
      ),
    )
    expect(await screen.findByRole('status')).toHaveTextContent(/Destination details updated/i)
  })

  it('deletes an owned photo contribution and updates the count', async () => {
    renderDetail()

    fireEvent.click(await screen.findByRole('button', { name: 'Delete photo View from the summit of Idanre Hills' }))

    await waitFor(() => expect(deleteDestinationImage).toHaveBeenCalledWith('destination-1', 'photo-own'))
    expect(await screen.findByRole('heading', { name: 'You have no photos for this destination' })).toBeInTheDocument()
    expect(screen.getByText('0 photos contributed')).toBeInTheDocument()
  })
})
