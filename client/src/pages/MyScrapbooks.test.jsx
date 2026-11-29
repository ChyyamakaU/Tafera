import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import MyScrapbooks from './MyScrapbooks'
import {
  createScrapbook,
  fetchMyScrapbooks,
  fetchScrapbook,
  setScrapbookVisibility,
  updateScrapbook,
  uploadScrapbookImage,
} from '../services/scrapbooks'
import { fetchMyTrips } from '../services/trips'

vi.mock('../services/scrapbooks', () => ({
  createScrapbook: vi.fn(),
  deleteScrapbook: vi.fn(),
  deleteScrapbookImage: vi.fn(),
  fetchMyScrapbooks: vi.fn(),
  fetchScrapbook: vi.fn(),
  linkScrapbookTrip: vi.fn(),
  reorderScrapbookImages: vi.fn(),
  setScrapbookVisibility: vi.fn(),
  unlinkScrapbookTrip: vi.fn(),
  updateScrapbook: vi.fn(),
  updateScrapbookImage: vi.fn(),
  uploadScrapbookImage: vi.fn(),
}))
vi.mock('../services/trips', () => ({ fetchMyTrips: vi.fn() }))

const privateAlbum = {
  id: 'journal-1',
  title: 'Lagos weekend',
  description: 'A few memories',
  isPublic: false,
  tripId: null,
  imageCount: 0,
  images: [],
}

const publicAlbum = {
  id: 'journal-2',
  title: 'Abuja hikes',
  description: 'Morning trails',
  isPublic: true,
  tripId: null,
  imageCount: 2,
  images: [],
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <AuthContext.Provider value={{ isAuthenticated: true, isEmailVerified: true, isLoading: false }}>
        <MyScrapbooks />
      </AuthContext.Provider>
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.resetAllMocks()
  fetchMyScrapbooks.mockResolvedValue({
    journals: [privateAlbum, publicAlbum],
    pagination: { hasNextPage: false },
  })
  fetchMyTrips.mockResolvedValue({ trips: [] })
  fetchScrapbook.mockResolvedValue(privateAlbum)
})

describe('My Scrapbook page', () => {
  it('displays private and public albums with clear badges and quick visibility toggles', async () => {
    setScrapbookVisibility.mockResolvedValue({ ...privateAlbum, isPublic: true })
    renderPage()

    expect(await screen.findByRole('heading', { name: 'My Scrapbook' })).toBeInTheDocument()
    expect(screen.getByText('Lagos weekend')).toBeInTheDocument()
    expect(screen.getByText('Abuja hikes')).toBeInTheDocument()
    expect(screen.getByText('Private')).toBeInTheDocument()
    expect(screen.getByText('Public')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Publish to Scrapbook' }))
    await waitFor(() =>
      expect(setScrapbookVisibility).toHaveBeenCalledWith('journal-1', true),
    )
  })

  it('creates private albums by default and lets users opt into public visibility on creation', async () => {
    const created = { ...privateAlbum, id: 'journal-3', title: 'Enugu road trip', isPublic: true }
    createScrapbook.mockResolvedValue(created)
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Create scrapbook' }))
    fireEvent.change(screen.getByLabelText('Album title'), { target: { value: 'Enugu road trip' } })
    fireEvent.click(screen.getByLabelText(/Publish to the public Scrapbook feed/i))
    fireEvent.click(screen.getByRole('button', { name: 'Create scrapbook', exact: true }))

    await waitFor(() =>
      expect(createScrapbook).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Enugu road trip', isPublic: true }),
      ),
    )
  })

  it('lets the owner edit album details including visibility and upload photos', async () => {
    const updated = { ...privateAlbum, title: 'Lagos coast', isPublic: true }
    updateScrapbook.mockResolvedValue(updated)
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: /Lagos weekend/ }))
    const titleInput = await screen.findByLabelText('Edit album title')
    fireEvent.change(titleInput, { target: { value: 'Lagos coast' } })
    fireEvent.click(screen.getByLabelText('Visible on public Scrapbook'))
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(updateScrapbook).toHaveBeenCalledWith('journal-1', {
        title: 'Lagos coast',
        description: 'A few memories',
        isPublic: true,
      }),
    )

    const file = new File(['photo-bytes'], 'lagos.png', { type: 'image/png' })
    fireEvent.change(screen.getByLabelText(/Photo \(JPEG/), { target: { files: [file] } })
    expect(await screen.findByAltText('Selected photo preview')).toBeInTheDocument()
    uploadScrapbookImage.mockResolvedValue({ id: 'image-1' })
    fireEvent.change(screen.getByLabelText('Caption'), { target: { value: 'Sunset by the water' } })
    fireEvent.change(screen.getByLabelText('Date taken'), { target: { value: '2026-11-20' } })
    fireEvent.submit(screen.getByRole('button', { name: 'Upload photo' }).closest('form'))
    await waitFor(() =>
      expect(uploadScrapbookImage).toHaveBeenCalledWith(
        'journal-1',
        expect.objectContaining({ file, caption: 'Sunset by the water', takenAt: '2026-11-20' }),
      ),
    )
  })
})
