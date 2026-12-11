import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import SocialFeed from './SocialFeed'
import {
  createPost,
  createPostComment,
  deletePost,
  deletePostComment,
  deletePostImage,
  fetchFeedPosts,
  fetchPost,
  fetchPostComments,
  fetchSavedPosts,
  likePost,
  savePost,
  unlikePost,
  unsavePost,
  updatePost,
  updatePostComment,
  updatePostImage,
  uploadPostImage,
} from '../services/posts'

vi.mock('../services/posts', () => ({
  createPost: vi.fn(),
  createPostComment: vi.fn(),
  deletePost: vi.fn(),
  deletePostComment: vi.fn(),
  deletePostImage: vi.fn(),
  fetchFeedPosts: vi.fn(),
  fetchPost: vi.fn(),
  fetchPostComments: vi.fn(),
  fetchSavedPosts: vi.fn(),
  likePost: vi.fn(),
  savePost: vi.fn(),
  unlikePost: vi.fn(),
  unsavePost: vi.fn(),
  updatePost: vi.fn(),
  updatePostComment: vi.fn(),
  updatePostImage: vi.fn(),
  uploadPostImage: vi.fn(),
}))

vi.mock('../services/destinations', () => ({ fetchFeaturedDestinations: vi.fn() }))
vi.mock('../services/trips', () => ({ fetchPublicTrips: vi.fn() }))
vi.mock('../services/users', () => ({ fetchDiscoverTravellers: vi.fn(), followUser: vi.fn() }))
vi.mock('../services/safety', () => ({ blockUser: vi.fn(), submitReport: vi.fn() }))
import { fetchFeaturedDestinations } from '../services/destinations'
import { fetchPublicTrips } from '../services/trips'
import { fetchDiscoverTravellers, followUser } from '../services/users'
import { blockUser, submitReport } from '../services/safety'

const user = { id: 'current-user', fullName: 'Current User', role: 'user' }
const post = {
  id: 'post-1',
  content: 'A trip to Kyoto',
  author: { id: 'author-1', fullName: 'Travel Friend', profileImage: null },
  likeCount: 2,
  isLiked: false,
  isSaved: false,
  createdAt: '2026-11-20T12:00:00.000Z',
  updatedAt: '2026-11-20T12:00:00.000Z',
  destination: null,
}
const comment = {
  id: 'comment-1',
  content: 'Wonderful place!',
  author: { id: 'current-user', fullName: 'Current User' },
  createdAt: '2026-11-20T13:00:00.000Z',
  updatedAt: '2026-11-20T13:00:00.000Z',
}
const pagination = { page: 1, limit: 20, total: 1, totalPages: 1, hasNextPage: false }

function LocationDisplay() {
  const location = useLocation()
  return <div data-testid="feed-location">{`${location.pathname}${location.search}`}</div>
}

const renderFeed = (auth = {}, initialEntry = '/feed') => render(
  <MemoryRouter initialEntries={[initialEntry]}>
    <AuthContext.Provider value={{
      user: null,
      isAuthenticated: false,
      isEmailVerified: false,
      isLoading: false,
      ...auth,
    }}>
      <SocialFeed />
      <LocationDisplay />
    </AuthContext.Provider>
  </MemoryRouter>,
)

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.resetAllMocks()
  fetchFeedPosts.mockResolvedValue({ posts: [post], pagination, tab: 'following' })
  fetchSavedPosts.mockResolvedValue({ posts: [], pagination: { ...pagination, total: 0 } })
  fetchPost.mockResolvedValue(post)
  fetchPostComments.mockResolvedValue({ comments: [comment], pagination })
  fetchFeaturedDestinations.mockResolvedValue([])
  fetchPublicTrips.mockResolvedValue({ trips: [] })
  fetchDiscoverTravellers.mockResolvedValue([])
  followUser.mockResolvedValue({ user: { id: 'author-1' } })
  likePost.mockResolvedValue({ postId: post.id, liked: true, likeCount: 3 })
  unlikePost.mockResolvedValue({ postId: post.id, liked: false, likeCount: 2 })
  savePost.mockResolvedValue({ postId: post.id, saved: true })
  unsavePost.mockResolvedValue({ postId: post.id, saved: false })
  window.confirm = vi.fn(() => true)
})

describe('SocialFeed', () => {
  it('uses a clean 2-column desktop travel layout inside .app-container without a duplicate left profile sidebar', () => {
    const { container } = renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    const feed = container.querySelector('.app-container.grid')
    expect(feed).toBeInTheDocument()
    expect(feed.className).toContain('grid-cols-1')
    expect(feed.className).toContain('lg:grid-cols-[minmax(0,1fr)_320px]')
    // Duplicate left Profile card and TravelNavigation sidebar must not be rendered
    expect(screen.queryByRole('complementary', { name: 'Feed navigation' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Travel shortcuts' })).not.toBeInTheDocument()
    // Right discovery sidebar remains present
    expect(screen.getByRole('complementary', { name: 'Discover travel community' })).toBeInTheDocument()
  })

  it('loads the authenticated following feed and shows author and timestamp', async () => {
    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    expect(await screen.findByText('A trip to Kyoto')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Travel Friend' })[0]).toHaveAttribute('href', '/users/author-1')
    expect(screen.getByText(/Nov 20, 2026/)).toBeInTheDocument()
    expect(fetchFeedPosts).toHaveBeenCalledWith({ tab: 'following', page: 1 })
  })

  it('shows real featured destinations, travellers to discover, and group trips in the right discovery sidebar', async () => {
    fetchFeaturedDestinations.mockResolvedValueOnce([{ id: 'destination-1', name: 'Lagos', slug: 'lagos', country: 'Nigeria' }])
    fetchPublicTrips.mockResolvedValueOnce({ trips: [{ id: 'group-1', tripType: 'group', title: 'Explore Lagos', startDate: '2027-04-01', endDate: '2027-04-05' }] })
    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    await waitFor(() => expect(document.querySelector('a[href="/destinations/lagos"]')).toBeInTheDocument())
    expect(document.querySelector('a[href="/destinations/lagos"]')).toHaveTextContent('Lagos')
    expect(screen.getByRole('link', { name: /Explore Lagos/ })).toHaveAttribute('href', '/trips/group-1')
    expect(screen.getByRole('heading', { name: 'Travellers to discover' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Popular destinations' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Group trips' })).toBeInTheDocument()
  })

  it('renders more than 3 travellers inside a vertically scrollable Travellers to discover list and excludes self and @tafera', async () => {
    const mockTravellers = [
      { id: user.id, fullName: 'Current User', username: 'me' },
      { id: 'sys-tafera', fullName: 'Tafera Team', username: 'tafera' },
      { id: 'trav-1', fullName: 'Adaeze Nwosu', username: 'adaeze', city: 'Lagos', state: 'Lagos', isOnline: false },
      { id: 'trav-2', fullName: 'Chinedu Okafor', username: 'chinedu', city: 'Enugu', state: 'Enugu', isOnline: true },
      { id: 'trav-3', fullName: 'Amina Bello', username: 'amina', city: 'Abuja', state: 'FCT', isOnline: false },
      { id: 'trav-4', fullName: 'Tunde Bakare', username: 'tunde', city: 'Ibadan', state: 'Oyo', isOnline: true },
      { id: 'trav-5', fullName: 'Kemi Adeyemi', username: 'kemi', city: 'Calabar', state: 'Cross River', isOnline: false },
      { id: 'trav-6', fullName: 'Ibrahim Danjuma', username: 'ibrahim', city: 'Kano', state: 'Kano', isOnline: false },
    ]
    fetchDiscoverTravellers.mockResolvedValueOnce(mockTravellers)

    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })

    const listContainer = await screen.findByTestId('discover-travellers-list')
    expect(listContainer.className).toContain('overflow-y-auto')
    expect(listContainer.className).toContain('max-h-56')
    expect(fetchDiscoverTravellers).toHaveBeenCalledWith(20)

    const links = listContainer.querySelectorAll('a[href^="/users/"]')
    expect(links.length).toBe(6) // Only unfollowed travellers from fetchDiscoverTravellers (no merged post authors)
    // Online travellers appear first with emerald presence dots
    expect(links[0]).toHaveTextContent('Chinedu Okafor')
    expect(links[1]).toHaveTextContent('Tunde Bakare')
    expect(listContainer.querySelectorAll('[data-testid="online-indicator"]').length).toBe(2)
    expect(listContainer).toHaveTextContent('Adaeze Nwosu')
    expect(listContainer).toHaveTextContent('Kemi Adeyemi')
    expect(listContainer).toHaveTextContent('Ibrahim Danjuma')
    expect(listContainer).not.toHaveTextContent('Tafera Team')
    expect(listContainer).not.toHaveTextContent('Current User')
  })

  it('shows an empty Following state with Explore Discover CTA and an error state', async () => {
    const discoverPost = {
      ...post,
      id: 'discover-post-1',
      content: 'Hidden waterfalls in Erin Ijesha',
      author: { id: 'trav-9', fullName: 'Ngozi Eze', profileImage: null, isOnline: true },
      isFollowingAuthor: false,
    }
    fetchFeedPosts.mockImplementation(async ({ tab }) => {
      if (tab === 'discover') {
        return { posts: [discoverPost], pagination, tab: 'discover' }
      }
      return { posts: [], pagination: { ...pagination, total: 0 }, tab: 'following' }
    })

    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    expect(await screen.findByText('Your Following feed is quiet')).toBeInTheDocument()
    const exploreCta = screen.getByRole('button', { name: 'Explore Discover' })
    fireEvent.click(exploreCta)

    expect(await screen.findByText('Hidden waterfalls in Erin Ijesha')).toBeInTheDocument()
    expect(fetchFeedPosts).toHaveBeenCalledWith({ tab: 'discover', page: 1 })
    expect(screen.getByRole('tab', { name: 'Discover' })).toHaveAttribute('aria-selected', 'true')

    cleanup()
    fetchFeedPosts.mockRejectedValueOnce(Object.assign(new Error('feed unavailable'), { code: 'SERVICE_UNAVAILABLE', status: 503 }))
    renderFeed({ user, isAuthenticated: true })
    expect(await screen.findByRole('alert')).toHaveTextContent(/server is temporarily unavailable/i)
  })

  it('switches between Following and Discover, supports inline Follow on Discover posts, and syncs the Travellers to discover sidebar', async () => {
    const discoverAuthor = {
      id: 'trav-new',
      fullName: 'Ngozi Eze',
      username: 'ngozi',
      city: 'Lagos',
      state: 'Lagos',
      isOnline: true,
    }
    const discoverPostUnfollowed = {
      ...post,
      id: 'disc-1',
      content: 'Exploring Lekki Conservation Centre',
      author: discoverAuthor,
      isFollowingAuthor: false,
    }
    const discoverPostFollowed = {
      ...post,
      id: 'disc-2',
      content: 'Morning coffee in Abuja',
      author: { id: 'author-1', fullName: 'Travel Friend', profileImage: null },
      isFollowingAuthor: true,
    }

    fetchDiscoverTravellers.mockResolvedValueOnce([
      discoverAuthor,
      { id: 'trav-other', fullName: 'Yusuf Ali', username: 'yusuf', isOnline: false },
    ])
    fetchFeedPosts.mockImplementation(async ({ tab }) => {
      if (tab === 'discover') {
        return {
          posts: [discoverPostUnfollowed, discoverPostFollowed],
          pagination: { ...pagination, total: 2 },
          tab: 'discover',
        }
      }
      return { posts: [post], pagination, tab: 'following' }
    })

    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    expect(await screen.findByText('A trip to Kyoto')).toBeInTheDocument()

    // Switch to Discover tab
    fireEvent.click(screen.getByRole('tab', { name: 'Discover' }))
    expect(await screen.findByText('Exploring Lekki Conservation Centre')).toBeInTheDocument()
    expect(fetchFeedPosts).toHaveBeenCalledWith({ tab: 'discover', page: 1 })

    // Already-followed author does not show Follow button; unfollowed author does
    expect(screen.queryByRole('button', { name: 'Follow Travel Friend' })).not.toBeInTheDocument()
    const followButtons = screen.getAllByRole('button', { name: 'Follow Ngozi Eze' })
    expect(followButtons.length).toBe(2) // One in Discover post header, one in sidebar

    // Click inline Follow on the Discover post card
    fireEvent.click(followButtons[0])

    await waitFor(() => expect(followUser).toHaveBeenCalledWith('trav-new'))
    // Both the post Follow button and the sidebar entry for Ngozi Eze disappear immediately
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Follow Ngozi Eze' })).not.toBeInTheDocument()
    })
    const sidebarList = screen.getByTestId('discover-travellers-list')
    expect(sidebarList).not.toHaveTextContent('Ngozi Eze')
    expect(sidebarList).toHaveTextContent('Yusuf Ali')

    // Follow Yusuf Ali directly from the sidebar
    fireEvent.click(screen.getByRole('button', { name: 'Follow Yusuf Ali' }))
    await waitFor(() => expect(followUser).toHaveBeenCalledWith('trav-other'))
    await waitFor(() => {
      expect(screen.getByText(/You're all caught up/i)).toBeInTheDocument()
    })
  })

  it('renders a compact collapsed composer trigger by default, opens the composer modal on click, and collapses after publishing', async () => {
    const created = { ...post, id: 'post-new', content: 'Just landed in Tokyo' }
    createPost.mockResolvedValue(created)
    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })

    // Collapsed by default: prompt button & photo quick-action visible, full composer hidden
    expect(screen.getByTestId('collapsed-post-composer')).toBeInTheDocument()
    const triggerButton = screen.getByRole('button', {
      name: 'Share a travel moment, photo, or tip...',
    })
    expect(triggerButton).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add photo to new post' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Share a travel update')).not.toBeInTheDocument()

    // Clicking the collapsed bar opens the modal and focuses the textarea
    fireEvent.click(triggerButton)
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    const textarea = screen.getByLabelText('Share a travel update')
    expect(document.activeElement).toBe(textarea)

    // Cancel closes the modal cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    // Clicking Photo quick-action opens the modal and triggers the file input
    const inputClickSpy = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', { name: 'Add photo to new post' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(inputClickSpy).toHaveBeenCalled()
    inputClickSpy.mockRestore()

    // Publishing submits, adds post to feed, resets, and automatically closes the modal
    fireEvent.change(screen.getByLabelText('Share a travel update'), { target: { value: created.content } })
    fireEvent.click(screen.getByRole('button', { name: 'Publish post' }))
    await waitFor(() => expect(createPost).toHaveBeenCalledWith({ content: created.content }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(await screen.findByText(created.content)).toBeInTheDocument()
  })

  it('loads post details and comments, then creates a comment', async () => {
    const createdComment = { ...comment, id: 'comment-new', content: 'Adding a tip' }
    createPostComment.mockResolvedValue(createdComment)
    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    fireEvent.click(await screen.findByRole('button', { name: 'View post and comments' }))
    expect(await screen.findByText('Wonderful place!')).toBeInTheDocument()
    expect(fetchPost).toHaveBeenCalledWith(post.id)
    expect(fetchPostComments).toHaveBeenCalledWith(post.id)
    fireEvent.change(screen.getByLabelText('Write a comment'), { target: { value: createdComment.content } })
    fireEvent.click(screen.getByRole('button', { name: 'Comment' }))
    expect(await screen.findByText(createdComment.content)).toBeInTheDocument()
  })

  it('allows an owner to edit/delete their post and comment', async () => {
    const ownPost = { ...post, author: user }
    fetchFeedPosts.mockResolvedValue({ posts: [ownPost], pagination, tab: 'following' })
    updatePost.mockResolvedValue({ ...ownPost, content: 'Edited post' })
    updatePostComment.mockResolvedValue({ ...comment, content: 'Edited comment' })
    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    fireEvent.change(screen.getByLabelText('Edit post'), { target: { value: 'Edited post' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(updatePost).toHaveBeenCalledWith(ownPost.id, { content: 'Edited post' }))
    expect(await screen.findByText('Edited post')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'View post and comments' }))
    expect(await screen.findByText('Wonderful place!')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit', exact: true })[1])
    fireEvent.change(screen.getByLabelText('Edit comment'), { target: { value: 'Edited comment' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(updatePostComment).toHaveBeenCalledWith(post.id, comment.id, 'Edited comment'))
    expect(await screen.findByText('Edited comment')).toBeInTheDocument()
    fireEvent.click(screen.getAllByRole('button', { name: 'Delete', exact: true })[1])
    await waitFor(() => expect(deletePostComment).toHaveBeenCalledWith(post.id, comment.id))
    fireEvent.click(screen.getByRole('button', { name: 'Delete', exact: true }))
    await waitFor(() => expect(deletePost).toHaveBeenCalledWith(ownPost.id))
  })

  it('does not offer owner controls to other users', async () => {
    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    await screen.findByText('A trip to Kyoto')
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument()
  })

  it('optimistically toggles likes and reconciles with server counts', async () => {
    let resolveLike
    likePost.mockImplementationOnce(
      () => new Promise((resolve) => {
        resolveLike = () => resolve({ postId: post.id, liked: true, likeCount: 4 })
      }),
    )

    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    await screen.findByText('A trip to Kyoto')

    const likeButton = screen.getByRole('button', { name: 'Like post' })
    expect(likeButton).toHaveTextContent('2')
    expect(likeButton).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(likeButton)

    // Optimistic update appears immediately before API resolves
    const optimisticButton = screen.getByRole('button', { name: 'Unlike post' })
    expect(optimisticButton).toHaveTextContent('3')
    expect(optimisticButton).toHaveAttribute('aria-pressed', 'true')
    expect(likePost).toHaveBeenCalledWith(post.id)

    resolveLike()

    await waitFor(() => expect(screen.getByRole('button', { name: 'Unlike post' })).toHaveTextContent('4'))

    fireEvent.click(screen.getByRole('button', { name: 'Unlike post' }))
    await waitFor(() => expect(unlikePost).toHaveBeenCalledWith(post.id))
    expect(await screen.findByRole('button', { name: 'Like post' })).toHaveTextContent('2')
  })

  it('rolls back optimistic like and save updates when mutations fail', async () => {
    likePost.mockRejectedValueOnce(Object.assign(new Error('like failed'), { status: 500 }))
    savePost.mockRejectedValueOnce(Object.assign(new Error('save failed'), { status: 500 }))

    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    await screen.findByText('A trip to Kyoto')

    fireEvent.click(screen.getByRole('button', { name: 'Like post' }))
    expect(screen.getByRole('button', { name: 'Unlike post' })).toHaveTextContent('3')

    await waitFor(() => expect(screen.getByRole('button', { name: 'Like post' })).toHaveTextContent('2'))
    expect(screen.getByRole('alert')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Save post' }))
    expect(screen.getByRole('button', { name: 'Remove saved post' })).toHaveTextContent('Saved')

    await waitFor(() => expect(screen.getByRole('button', { name: 'Save post' })).toHaveTextContent('Save'))
  })

  it('switches to Saved posts, supports pagination, and rolls back failed unsave removals', async () => {
    const savedOne = { ...post, id: 'saved-1', content: 'Bookmarked Sahara dunes', isSaved: true, likeCount: 5, isLiked: true }
    const savedTwo = { ...post, id: 'saved-2', content: 'Bookmarked Jos plateau', isSaved: true, likeCount: 1, isLiked: false }
    fetchSavedPosts
      .mockResolvedValueOnce({ posts: [savedOne], pagination: { page: 1, limit: 20, total: 2, totalPages: 2, hasNextPage: true } })
      .mockResolvedValueOnce({ posts: [savedTwo], pagination: { page: 2, limit: 20, total: 2, totalPages: 2, hasNextPage: false } })

    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    await screen.findByText('A trip to Kyoto')

    fireEvent.click(screen.getByRole('tab', { name: 'Saved' }))
    expect(await screen.findByText('Bookmarked Sahara dunes')).toBeInTheDocument()
    expect(fetchSavedPosts).toHaveBeenCalledWith({ page: 1, limit: 20 })

    fireEvent.click(screen.getByRole('button', { name: 'Load more saved posts' }))
    expect(await screen.findByText('Bookmarked Jos plateau')).toBeInTheDocument()
    expect(fetchSavedPosts).toHaveBeenCalledWith({ page: 2, limit: 20 })

    unsavePost.mockRejectedValueOnce(new Error('Network error'))
    const removeButtons = screen.getAllByRole('button', { name: 'Remove saved post' })
    fireEvent.click(removeButtons[0])

    // Optimistically removed immediately
    expect(screen.queryByText('Bookmarked Sahara dunes')).not.toBeInTheDocument()

    // Rolled back when API rejects
    expect(await screen.findByText('Bookmarked Sahara dunes')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('gates like, save, and Saved tab controls for unverified users', async () => {
    renderFeed({ user, isAuthenticated: true, isEmailVerified: false })
    await screen.findByText('A trip to Kyoto')

    expect(screen.queryByRole('tab', { name: 'Saved' })).not.toBeInTheDocument()
    const likeButton = screen.getByRole('button', { name: 'Verify your email to like posts' })
    const saveButton = screen.getByRole('button', { name: 'Verify your email to save posts' })
    expect(likeButton).toBeDisabled()
    expect(saveButton).toBeDisabled()

    fireEvent.click(likeButton)
    fireEvent.click(saveButton)
    expect(likePost).not.toHaveBeenCalled()
    expect(savePost).not.toHaveBeenCalled()
  })

  it('supports multi-photo uploads with alt text on create and enforces the 10-photo limit', async () => {
    const fileOne = new File(['img-1'], 'one.jpg', { type: 'image/jpeg' })
    const fileTwo = new File(['img-2'], 'two.png', { type: 'image/png' })
    const created = { ...post, id: 'post-multi', content: 'Multi-photo journey', images: [] }
    const createdWithImages = {
      ...created,
      images: [
        { id: 'img-1', imageUrl: 'https://example.com/1.jpg', altText: 'Morning skyline', displayOrder: 0 },
        { id: 'img-2', imageUrl: 'https://example.com/2.png', altText: 'Coastal path', displayOrder: 1 },
      ],
    }
    createPost.mockResolvedValue(created)
    uploadPostImage.mockResolvedValue({ id: 'img-1' })
    fetchPost.mockResolvedValue(createdWithImages)

    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    await screen.findByText('A trip to Kyoto')

    fireEvent.click(screen.getByRole('button', { name: 'Share a travel moment, photo, or tip...' }))
    const fileInput = screen.getByLabelText(/Attach travel photos/)

    // Exceeding 10 photos shows validation message
    const elevenFiles = Array.from({ length: 11 }, (_, idx) => new File(['x'], `p${idx}.jpg`, { type: 'image/jpeg' }))
    fireEvent.change(fileInput, { target: { files: elevenFiles } })
    expect(await screen.findByRole('alert')).toHaveTextContent('You can attach at most 10 photos to a post.')

    // Valid multi-photo selection with alt text
    fireEvent.change(fileInput, { target: { files: [fileOne, fileTwo] } })
    expect(screen.getByText('2/10 photos selected')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Alt text for selected photo 1'), { target: { value: 'Morning skyline' } })
    fireEvent.change(screen.getByLabelText('Alt text for selected photo 2'), { target: { value: 'Coastal path' } })
    fireEvent.change(screen.getByLabelText('Share a travel update'), { target: { value: 'Multi-photo journey' } })
    fireEvent.click(screen.getByRole('button', { name: 'Publish post' }))

    await waitFor(() => expect(uploadPostImage).toHaveBeenCalledTimes(2))
    expect(uploadPostImage).toHaveBeenNthCalledWith(1, 'post-multi', fileOne, 'Morning skyline')
    expect(uploadPostImage).toHaveBeenNthCalledWith(2, 'post-multi', fileTwo, 'Coastal path')
    expect(await screen.findByAltText('Morning skyline')).toBeInTheDocument()
  })

  it('allows editing alt text, removing existing photos, and adding new photos when editing a post', async () => {
    const existingImages = [
      { id: 'img-a', imageUrl: 'https://example.com/a.jpg', altText: 'Old caption', displayOrder: 0 },
      { id: 'img-b', imageUrl: 'https://example.com/b.jpg', altText: 'Delete me', displayOrder: 1 },
    ]
    const ownPost = { ...post, author: user, images: existingImages }
    fetchFeedPosts.mockResolvedValue({ posts: [ownPost], pagination, tab: 'following' })
    deletePostImage.mockResolvedValue(undefined)
    updatePost.mockResolvedValue({ ...ownPost, content: 'Updated journey', images: [existingImages[0]] })
    updatePostImage.mockResolvedValue({ ...existingImages[0], altText: 'New caption' })
    const addedFile = new File(['img-c'], 'c.webp', { type: 'image/webp' })
    uploadPostImage.mockResolvedValue({ id: 'img-c', imageUrl: 'https://example.com/c.webp', altText: 'Fresh shot', displayOrder: 1 })

    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }))

    // Remove second existing image
    const removeButtons = screen.getAllByRole('button', { name: 'Remove photo' })
    fireEvent.click(removeButtons[1])
    await waitFor(() => expect(deletePostImage).toHaveBeenCalledWith(ownPost.id, 'img-b'))

    // Update alt text of remaining image and queue a new photo
    fireEvent.change(screen.getByLabelText('Alt text for photo 1'), { target: { value: 'New caption' } })
    fireEvent.change(screen.getByLabelText('Add photos to post'), { target: { files: [addedFile] } })
    fireEvent.change(screen.getByLabelText('Alt text for new photo 1'), { target: { value: 'Fresh shot' } })
    fireEvent.change(screen.getByLabelText('Edit post'), { target: { value: 'Updated journey' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(updatePostImage).toHaveBeenCalledWith(ownPost.id, 'img-a', { altText: 'New caption' }))
    expect(uploadPostImage).toHaveBeenCalledWith(ownPost.id, addedFile, 'Fresh shot')
    expect(await screen.findByAltText('New caption')).toBeInTheDocument()
    expect(screen.getByAltText('Fresh shot')).toBeInTheDocument()
  })

  it('deep-links to a missing post with ?post=<id>&openComments=1, highlights it, expands comments, and cleans up URL params', async () => {
    const olderPost = {
      id: 'post-older',
      content: 'Sunset views over Victoria Island',
      author: { id: 'author-2', fullName: 'Adaeze Nwosu', profileImage: null },
      likeCount: 5,
      isLiked: false,
      isSaved: false,
      createdAt: '2026-10-01T12:00:00.000Z',
      updatedAt: '2026-10-01T12:00:00.000Z',
      destination: null,
    }
    const olderComment = {
      id: 'comment-older',
      content: 'Looks unforgettable!',
      author: { id: 'author-3', fullName: 'Tunde Bakare' },
      createdAt: '2026-10-01T13:00:00.000Z',
      updatedAt: '2026-10-01T13:00:00.000Z',
    }
    fetchPost.mockResolvedValue(olderPost)
    fetchPostComments.mockResolvedValue({ comments: [olderComment], pagination })
    const scrollIntoViewMock = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoViewMock

    const { container } = renderFeed(
      { user, isAuthenticated: true, isEmailVerified: true },
      '/feed?post=post-older&openComments=1',
    )

    expect(await screen.findByText('Sunset views over Victoria Island')).toBeInTheDocument()
    expect(fetchPost).toHaveBeenCalledWith('post-older')
    await waitFor(() => expect(fetchPostComments).toHaveBeenCalledWith('post-older', { page: 1 }))
    expect(await screen.findByText('Looks unforgettable!')).toBeInTheDocument()

    const highlightedArticle = container.querySelector('article[data-post-id="post-older"]')
    expect(highlightedArticle).toBeInTheDocument()
    expect(highlightedArticle.className).toContain('ring-2')
    expect(highlightedArticle.className).toContain('ring-emerald-500/60')
    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })
    await waitFor(() => expect(screen.getByTestId('feed-location').textContent).toBe('/feed'))
  })

  it('highlights an already-loaded post on ?post=<id> without opening comments or refetching the post', async () => {
    const scrollIntoViewMock = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoViewMock

    const { container } = renderFeed(
      { user, isAuthenticated: true, isEmailVerified: true },
      '/feed?post=post-1',
    )

    expect(await screen.findByText('A trip to Kyoto')).toBeInTheDocument()
    await waitFor(() => {
      const article = container.querySelector('article[data-post-id="post-1"]')
      expect(article?.className).toContain('ring-emerald-500/60')
    })
    expect(fetchPost).not.toHaveBeenCalled()
    expect(fetchPostComments).not.toHaveBeenCalled()
    expect(scrollIntoViewMock).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })
    await waitFor(() => expect(screen.getByTestId('feed-location').textContent).toBe('/feed'))
  })

  it('creates a post with an optional destination tag, renders a clickable location pill, and filters Discover by location', async () => {
    const taggedPost = {
      ...post,
      id: 'post-lagos',
      content: 'Evening breeze along Tarkwa Bay',
      location: 'Lagos',
    }
    createPost.mockResolvedValueOnce(taggedPost)
    fetchFeedPosts.mockImplementation(async ({ tab, location }) => {
      if (tab === 'discover' && location === 'Lagos') {
        return { posts: [taggedPost], pagination, tab: 'discover', location: 'Lagos' }
      }
      return { posts: [post], pagination, tab }
    })

    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    await screen.findByText('A trip to Kyoto')

    fireEvent.click(screen.getByRole('button', { name: 'Share a travel moment, photo, or tip...' }))
    fireEvent.change(screen.getByLabelText('Share a travel update'), {
      target: { value: 'Evening breeze along Tarkwa Bay' },
    })
    fireEvent.change(screen.getByLabelText('Add destination'), {
      target: { value: 'Lagos' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Publish post' }))

    await waitFor(() =>
      expect(createPost).toHaveBeenCalledWith({
        content: 'Evening breeze along Tarkwa Bay',
        location: 'Lagos',
      }),
    )

    const locationPill = await screen.findByRole('button', {
      name: 'Filter stories by location Lagos',
    })
    expect(locationPill).toHaveTextContent('Lagos')

    // Clicking the destination pill switches to Discover filtered by Lagos
    fireEvent.click(locationPill)

    const filterBanner = await screen.findByTestId('active-location-filter')
    expect(filterBanner).toHaveTextContent('Showing stories in "Lagos"')
    await waitFor(() =>
      expect(fetchFeedPosts).toHaveBeenCalledWith({
        tab: 'discover',
        page: 1,
        location: 'Lagos',
      }),
    )
    expect(screen.getByRole('tab', { name: 'Discover' })).toHaveAttribute('aria-selected', 'true')

    // Clearing the filter removes the banner and reloads unfiltered Discover
    fireEvent.click(screen.getByRole('button', { name: 'Clear location filter' }))
    await waitFor(() => {
      expect(screen.queryByTestId('active-location-filter')).not.toBeInTheDocument()
    })
    expect(fetchFeedPosts).toHaveBeenCalledWith({ tab: 'discover', page: 1 })
  })

  it('opens the post overflow menu to report a post or block a user and immediately removes blocked author posts', async () => {
    blockUser.mockResolvedValueOnce({ blocked: true })
    submitReport.mockResolvedValueOnce({ id: 'rep-1', status: 'pending' })

    renderFeed({ user, isAuthenticated: true, isEmailVerified: true })
    expect(await screen.findByText('A trip to Kyoto')).toBeInTheDocument()

    // Open overflow menu and choose Report post
    fireEvent.click(screen.getByRole('button', { name: 'More options' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Report post' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Report post')
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))

    // Open overflow menu and choose Block user
    fireEvent.click(screen.getByRole('button', { name: 'More options' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Block user' }))
    expect(await screen.findByRole('dialog')).toHaveTextContent('Block Travel Friend?')
    fireEvent.click(screen.getByRole('button', { name: 'Block user' }))

    await waitFor(() => expect(blockUser).toHaveBeenCalledWith('author-1'))
    await waitFor(() => {
      expect(screen.queryByText('A trip to Kyoto')).not.toBeInTheDocument()
    })
  })
})
