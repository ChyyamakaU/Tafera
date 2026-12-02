import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import Search from './Search'
import { fetchPopularDestinations, searchCommunity } from '../services/search'
import { followUser, unfollowUser } from '../services/users'

vi.mock('../services/search', () => ({
  fetchPopularDestinations: vi.fn(),
  searchCommunity: vi.fn(),
}))

vi.mock('../services/users', () => ({
  followUser: vi.fn(),
  unfollowUser: vi.fn(),
}))

function LocationDisplay() {
  const location = useLocation()
  return <div data-testid="search-location">{`${location.pathname}${location.search}`}</div>
}

const currentUser = { id: 'viewer-1', fullName: 'Current Viewer', role: 'user' }

const renderSearch = (initialEntry = '/search', authOverrides = {}) =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthContext.Provider
        value={{
          user: currentUser,
          isAuthenticated: true,
          isEmailVerified: true,
          isLoading: false,
          ...authOverrides,
        }}
      >
        <Search />
        <LocationDisplay />
      </AuthContext.Provider>
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.resetAllMocks()
  fetchPopularDestinations.mockResolvedValue([
    { location: 'Lagos', postCount: 12 },
    { location: 'Obudu', postCount: 4 },
  ])
  searchCommunity.mockResolvedValue({
    query: 'Lagos',
    type: 'all',
    travellers: [
      {
        id: 'trav-1',
        fullName: 'Adaeze Nwosu',
        username: 'adaeze',
        city: 'Lagos',
        state: 'Lagos',
        isOnline: true,
        isIdentityVerified: true,
        isFollowing: false,
      },
    ],
    posts: [
      {
        id: 'post-lagos-1',
        content: 'Golden hour at Tarkwa Bay',
        location: 'Lagos',
        likeCount: 8,
        createdAt: '2026-11-25T10:00:00.000Z',
        author: { id: 'trav-1', fullName: 'Adaeze Nwosu', isOnline: true },
      },
    ],
    guides: [
      {
        id: 'guide-1',
        userId: 'guide-user-1',
        city: 'Lagos',
        state: 'Lagos',
        bio: 'Food and heritage guide across Lagos Island.',
        specialties: ['Food Tours', 'Heritage Walks'],
        dailyRate: 45000,
        isVerified: true,
        user: {
          id: 'guide-user-1',
          fullName: 'Tunde Bakare',
          username: 'tunde_guide',
          isOnline: true,
          isIdentityVerified: true,
          isVerifiedTourGuide: true,
        },
      },
    ],
  })
  followUser.mockResolvedValue({ user: { id: 'trav-1' } })
  unfollowUser.mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
})

describe('Search page', () => {
  it('renders Popular Destinations chips when query is empty', async () => {
    renderSearch('/search')

    expect(await screen.findByText('Popular Destinations')).toBeInTheDocument()
    const lagosChip = await screen.findByRole('link', { name: /Lagos.*12 stories/i })
    const obuduChip = screen.getByRole('link', { name: /Obudu.*4 stories/i })

    expect(lagosChip).toHaveAttribute('href', '/feed?tab=discover&location=Lagos')
    expect(obuduChip).toHaveAttribute('href', '/feed?tab=discover&location=Obudu')
    expect(searchCommunity).not.toHaveBeenCalled()
  })

  it('debounces search input, populates tabs with counts, supports inline Follow, and links posts & guides cleanly', async () => {
    renderSearch('/search')

    const input = screen.getByPlaceholderText(
      /Search travellers, destinations, stories, or tour guides/i,
    )
    fireEvent.change(input, { target: { value: 'Lagos' } })

    // Debounced call triggers after ~300ms
    await waitFor(
      () => expect(searchCommunity).toHaveBeenCalledWith({ q: 'Lagos', type: 'all', limit: 20 }),
      { timeout: 1500 },
    )

    expect(screen.getByTestId('search-location')).toHaveTextContent('/search?q=Lagos')

    // All category tabs display live result counts
    expect(await screen.findByRole('tab', { name: /All\s*3/i })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: /Travellers\s*1/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Posts & Destinations\s*1/i })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: /Tour Guides\s*1/i })).toBeInTheDocument()

    // Inline Follow toggles cleanly to Following and back
    const followBtn = screen.getByRole('button', { name: 'Follow Adaeze Nwosu' })
    fireEvent.click(followBtn)
    await waitFor(() => expect(followUser).toHaveBeenCalledWith('trav-1'))
    const unfollowBtn = await screen.findByRole('button', { name: 'Unfollow Adaeze Nwosu' })
    expect(unfollowBtn).toHaveTextContent('Following')

    fireEvent.click(unfollowBtn)
    await waitFor(() => expect(unfollowUser).toHaveBeenCalledWith('trav-1'))
    expect(await screen.findByRole('button', { name: 'Follow Adaeze Nwosu' })).toBeInTheDocument()

    // Post links directly to /feed?post=<postId> and destination pill links to filtered Discover
    expect(screen.getByRole('link', { name: 'View story' })).toHaveAttribute(
      'href',
      '/feed?post=post-lagos-1',
    )
    expect(screen.getByRole('link', { name: 'Lagos' })).toHaveAttribute(
      'href',
      '/feed?tab=discover&location=Lagos',
    )

    // Verified Tour Guide card links to profile and displays Verified Tour Guide badge + specialties
    expect(screen.getByText('Food Tours')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Tunde Bakare/i })).toHaveAttribute(
      'href',
      '/users/guide-user-1',
    )

    // Switching tab filters results and syncs URL
    fireEvent.click(screen.getByRole('tab', { name: /Tour Guides/i }))
    expect(screen.getByTestId('search-location')).toHaveTextContent('/search?q=Lagos&tab=guides')
    expect(screen.queryByRole('heading', { name: 'Travellers' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Verified Tour Guides' })).toBeInTheDocument()

    // Clear search resets back to Popular Destinations
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(await screen.findByText('Popular Destinations')).toBeInTheDocument()
  })

  it('shows a clean no-results state when nothing matches the query', async () => {
    searchCommunity.mockResolvedValueOnce({
      query: 'Atlantis',
      type: 'all',
      travellers: [],
      posts: [],
      guides: [],
    })

    renderSearch('/search?q=Atlantis')

    expect(
      await screen.findByText('No results found for "Atlantis"'),
    ).toBeInTheDocument()
  })

  it('displays the guide rating badge on Verified Tour Guide search cards when reviewCount > 0', async () => {
    searchCommunity.mockResolvedValueOnce({
      query: 'Calabar',
      type: 'all',
      travellers: [],
      posts: [],
      guides: [
        {
          id: 'guide-prof-2',
          userId: 'guide-user-2',
          city: 'Calabar',
          state: 'Cross River',
          bio: 'Obudu & Calabar tours',
          dailyRate: 40000,
          specialties: ['Nature'],
          guideRating: { averageRating: 4.9, reviewCount: 12 },
          user: { id: 'guide-user-2', fullName: 'Ekaette Bassey', isOnline: true },
        },
      ],
    })

    renderSearch('/search?q=Calabar')

    expect(await screen.findByTestId('guide-card-rating')).toHaveTextContent('4.9 (12)')
  })
})
