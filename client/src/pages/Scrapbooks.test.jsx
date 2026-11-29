import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import Scrapbooks from './Scrapbooks'
import { fetchPublicScrapbooks } from '../services/scrapbooks'

vi.mock('../services/scrapbooks', () => ({
  fetchPublicScrapbooks: vi.fn(),
}))

const publicAlbums = [
  {
    id: 'journal-public-1',
    title: 'Sunset in Calabar',
    description: 'Golden hour along the river and local street food.',
    isPublic: true,
    imageCount: 6,
    coverImage: {
      id: 'img-1',
      imageUrl: 'https://res.cloudinary.com/test/calabar.jpg',
      altText: 'Calabar river sunset',
    },
    author: {
      id: 'user-1',
      fullName: 'Ada Traveller',
      profileImage: 'https://res.cloudinary.com/test/ada.jpg',
    },
    trip: {
      id: 'trip-1',
      title: 'Cross River Adventure',
      destinations: [{ id: 'dest-1', name: 'Calabar' }],
    },
    createdAt: '2026-11-20T10:00:00Z',
  },
]

const renderPage = (auth = { isAuthenticated: true, isEmailVerified: true, isLoading: false }) =>
  render(
    <MemoryRouter>
      <AuthContext.Provider value={auth}>
        <Scrapbooks />
      </AuthContext.Provider>
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.resetAllMocks()
  fetchPublicScrapbooks.mockResolvedValue({
    journals: publicAlbums,
    pagination: { page: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false },
  })
})

describe('Public Scrapbook page', () => {
  it('renders public scrapbooks with creator avatar/name, cover image, title, trip tag, and detail link', async () => {
    renderPage()

    expect(await screen.findByText('Sunset in Calabar')).toBeInTheDocument()
    expect(screen.getByText('Ada Traveller')).toBeInTheDocument()
    expect(screen.getByAltText('Ada Traveller')).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/test/ada.jpg',
    )
    expect(screen.getByAltText('Calabar river sunset')).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/test/calabar.jpg',
    )
    expect(screen.getByText('Calabar')).toBeInTheDocument()
    expect(screen.getByText('6 photos')).toBeInTheDocument()

    const cardLink = screen.getByRole('link', { name: /Sunset in Calabar/i })
    expect(cardLink).toHaveAttribute('href', '/scrapbooks/journal-public-1')

    const manageLink = screen.getByRole('link', { name: /Create \/ Manage My Scrapbook/i })
    expect(manageLink).toHaveAttribute('href', '/my-scrapbooks')
  })

  it('shows sign-in CTA for guests while still displaying public scrapbooks', async () => {
    renderPage({ isAuthenticated: false, isEmailVerified: false, isLoading: false })

    expect(await screen.findByText('Sunset in Calabar')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Create \/ Manage My Scrapbook/i })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Sign in to create yours/i })).toHaveAttribute('href', '/login')
  })
})
