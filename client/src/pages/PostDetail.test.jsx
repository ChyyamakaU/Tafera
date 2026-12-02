import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import PostDetail from './PostDetail'
import {
  createPostComment,
  fetchPost,
  fetchPostComments,
  likePost,
  savePost,
} from '../services/posts'

vi.mock('../services/posts', () => ({
  fetchPost: vi.fn(),
  fetchPostComments: vi.fn(),
  createPostComment: vi.fn(),
  likePost: vi.fn(),
  unlikePost: vi.fn(),
  savePost: vi.fn(),
  unsavePost: vi.fn(),
}))

const samplePost = {
  id: 'post-42',
  content: 'Sunrise hike up Idanre Hills was unforgettable.',
  location: 'Idanre, Ondo',
  likeCount: 7,
  isLiked: false,
  isSaved: false,
  createdAt: '2026-11-28T09:00:00.000Z',
  author: {
    id: 'user-ada',
    fullName: 'Ada Lovelace',
    username: 'ada_ng',
    isIdentityVerified: true,
    isVerifiedTourGuide: false,
    isOnline: true,
  },
  images: [
    {
      id: 'img-1',
      imageUrl: 'https://cdn.example.com/idanre.jpg',
      altText: 'Idanre Hills sunrise',
    },
  ],
  destination: null,
}

const renderPostDetail = (authValue = {}) =>
  render(
    <AuthContext.Provider
      value={{
        isAuthenticated: false,
        isEmailVerified: false,
        isLoading: false,
        user: null,
        ...authValue,
      }}
    >
      <MemoryRouter initialEntries={['/posts/post-42']}>
        <Routes>
          <Route path="/posts/:postId" element={<PostDetail />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(fetchPost).mockResolvedValue(samplePost)
  vi.mocked(fetchPostComments).mockResolvedValue({
    comments: [
      {
        id: 'comment-1',
        content: 'Adding this to my December itinerary!',
        createdAt: '2026-11-28T10:00:00.000Z',
        author: {
          id: 'user-tunde',
          fullName: 'Tunde Bakare',
          isIdentityVerified: false,
        },
      },
    ],
    pagination: { page: 1, limit: 50, total: 1 },
  })
})

afterEach(() => {
  cleanup()
})

describe('PostDetail page', () => {
  it('renders public post preview, comments, Share button, and Join Tafera CTA for logged-out visitors', async () => {
    renderPostDetail({ isAuthenticated: false })

    expect(
      await screen.findByText('Sunrise hike up Idanre Hills was unforgettable.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument()
    expect(screen.getByText('Idanre, Ondo')).toBeInTheDocument()
    expect(screen.getByAltText('Idanre Hills sunrise')).toBeInTheDocument()
    expect(screen.getByText('Adding this to my December itinerary!')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Share post link' })).toBeInTheDocument()

    const cta = screen.getByTestId('post-guest-cta')
    expect(cta).toHaveTextContent(
      /Join Tafera to like, comment, save stories, or message travellers/i,
    )
    expect(
      screen.getByRole('link', { name: 'Create account' }),
    ).toHaveAttribute('href', '/register?redirect=%2Fposts%2Fpost-42')
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login?redirect=%2Fposts%2Fpost-42',
    )
    // Like and save buttons are read-only for guests
    expect(screen.getByRole('button', { name: 'Sign in to like posts' })).toBeDisabled()
  })

  it('enables inline like, save, and commenting for authenticated verified users', async () => {
    vi.mocked(likePost).mockResolvedValue({ isLiked: true, likeCount: 8 })
    vi.mocked(savePost).mockResolvedValue({ isSaved: true })
    vi.mocked(createPostComment).mockResolvedValue({
      id: 'comment-2',
      content: 'Great photos!',
      createdAt: '2026-11-28T11:00:00.000Z',
      author: { id: 'viewer-1', fullName: 'Kemi Adeyemi' },
    })

    renderPostDetail({
      isAuthenticated: true,
      isEmailVerified: true,
      user: { id: 'viewer-1', fullName: 'Kemi Adeyemi' },
    })

    await screen.findByText('Sunrise hike up Idanre Hills was unforgettable.')
    expect(screen.queryByTestId('post-guest-cta')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Like post' }))
    await waitFor(() => expect(likePost).toHaveBeenCalledWith('post-42'))
    expect(screen.getByText('8')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save post' }))
    await waitFor(() => expect(savePost).toHaveBeenCalledWith('post-42'))
    expect(screen.getByText('Saved')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('Write a comment'), {
      target: { value: 'Great photos!' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Post comment' }))
    await waitFor(() =>
      expect(createPostComment).toHaveBeenCalledWith('post-42', 'Great photos!'),
    )
    expect(await screen.findByText('Great photos!')).toBeInTheDocument()
  })
})
