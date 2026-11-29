import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import ScrapbookDetail from './ScrapbookDetail'
import { fetchScrapbook } from '../services/scrapbooks'

vi.mock('../services/scrapbooks', () => ({
  fetchScrapbook: vi.fn(),
}))

const sampleDetail = {
  id: 'journal-public-1',
  title: 'Sunset in Calabar',
  description: 'A weekend by the water.',
  isPublic: true,
  isOwner: false,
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
  images: [
    {
      id: 'img-1',
      imageUrl: 'https://res.cloudinary.com/test/photo1.jpg',
      altText: 'Marina view',
      caption: 'Golden sunset over the marina',
      takenAt: '2026-11-18T00:00:00Z',
      displayOrder: 1,
      isCover: true,
    },
  ],
  createdAt: '2026-11-20T10:00:00Z',
}

const renderDetail = (auth = { isAuthenticated: false, user: null }) =>
  render(
    <MemoryRouter initialEntries={['/scrapbooks/journal-public-1']}>
      <AuthContext.Provider value={auth}>
        <Routes>
          <Route path="/scrapbooks/:journalId" element={<ScrapbookDetail />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.resetAllMocks()
})

describe('ScrapbookDetail page', () => {
  it('displays public scrapbook details, author, tags, and photos', async () => {
    fetchScrapbook.mockResolvedValue(sampleDetail)
    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Sunset in Calabar' })).toBeInTheDocument()
    expect(screen.getByText('A weekend by the water.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ada Traveller' })).toHaveAttribute('href', '/users/user-1')
    expect(screen.getByText('Trip: Cross River Adventure')).toBeInTheDocument()
    expect(screen.getByText('Calabar')).toBeInTheDocument()
    expect(screen.getByText('Golden sunset over the marina')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to Scrapbook/i })).toHaveAttribute('href', '/scrapbooks')
    expect(screen.queryByRole('link', { name: /Manage in My Scrapbook/i })).not.toBeInTheDocument()
  })

  it('shows a Manage in My Scrapbook link when viewed by the owner', async () => {
    fetchScrapbook.mockResolvedValue({ ...sampleDetail, isOwner: true })
    renderDetail({ isAuthenticated: true, user: { id: 'user-1' } })

    expect(await screen.findByRole('link', { name: /Manage in My Scrapbook/i })).toHaveAttribute(
      'href',
      '/my-scrapbooks?journal=journal-public-1',
    )
  })

  it('handles private or missing scrapbooks cleanly', async () => {
    fetchScrapbook.mockRejectedValue(Object.assign(new Error('Not found'), { status: 404, code: 'SCRAPBOOK_NOT_FOUND' }))
    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Scrapbook not available' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to Scrapbook/i })).toHaveAttribute('href', '/scrapbooks')
  })
})
