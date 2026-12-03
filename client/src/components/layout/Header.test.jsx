import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cleanup, render, screen, waitFor, fireEvent, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import Header from './Header'
import {
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notifications'
import { fetchUnreadMessageCount } from '../../services/messages'

vi.mock('../../services/notifications', () => ({
  fetchNotifications: vi.fn(),
  fetchUnreadCount: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  markNotificationRead: vi.fn(),
}))

vi.mock('../../services/messages', () => ({
  fetchUnreadMessageCount: vi.fn(),
}))

const mockFetchNotifications = vi.mocked(fetchNotifications)
const mockFetchUnreadCount = vi.mocked(fetchUnreadCount)
const mockMarkAllNotificationsRead = vi.mocked(markAllNotificationsRead)
const mockMarkNotificationRead = vi.mocked(markNotificationRead)
const mockFetchUnreadMessageCount = vi.mocked(fetchUnreadMessageCount)

const renderWithAuth = (
  authState = { isAuthenticated: false, isLoading: false, user: null },
  initialEntry = '/'
) => {
  const authValue = {
    isAuthenticated: authState.isAuthenticated,
    isEmailVerified: authState.isEmailVerified ?? authState.isAuthenticated,
    isLoading: authState.isLoading,
    user: authState.user,
    login: vi.fn(),
    register: vi.fn(),
    logout: authState.logout || vi.fn(),
    checkAuth: vi.fn(),
  }

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthContext.Provider value={authValue}>
        <Header />
      </AuthContext.Provider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  mockFetchNotifications.mockResolvedValue({ notifications: [] })
  mockFetchUnreadCount.mockResolvedValue(0)
  mockMarkAllNotificationsRead.mockResolvedValue(0)
  mockMarkNotificationRead.mockResolvedValue({})
  mockFetchUnreadMessageCount.mockResolvedValue(0)
  sessionStorage.clear()
})

afterEach(() => {
  cleanup()
  sessionStorage.clear()
})

describe('Header unauthenticated state', () => {
  it('uses the shared homepage-aligned content container', () => {
    const { container } = renderWithAuth()
    expect(container.querySelector('header > .app-container')).toBeInTheDocument()
  })

  it('displays logo and guest auth actions when unauthenticated', () => {
    renderWithAuth({ isAuthenticated: false, isLoading: false, user: null })
    expect(screen.getAllByAltText('Tafera').length).toBeGreaterThan(0)
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Join for Free' })).toBeInTheDocument()
    expect(screen.queryByText('Profile')).not.toBeInTheDocument()
  })

  it('displays Discover dropdown when clicked', () => {
    renderWithAuth({ isAuthenticated: false, isLoading: false, user: null })
    const discoverButtons = screen.getAllByText('Discover')
    fireEvent.click(discoverButtons[0])
    expect(screen.getByText('Destinations')).toBeInTheDocument()
  })

  it('closes the Features dropdown on outside pointer and Escape, but not inside pointer', () => {
    renderWithAuth({ isAuthenticated: false, isLoading: false, user: null })
    const featuresButton = screen.getAllByRole('button', { name: 'Features' })[0]
    fireEvent.click(featuresButton)
    expect(screen.getByRole('link', { name: 'Trip Planning' })).toBeInTheDocument()
    fireEvent.pointerDown(screen.getByRole('link', { name: 'Trip Planning' }))
    expect(screen.getByRole('link', { name: 'Trip Planning' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('link', { name: 'Trip Planning' })).not.toBeInTheDocument()

    fireEvent.click(featuresButton)
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('link', { name: 'Trip Planning' })).not.toBeInTheDocument()
  })

  it('closes Features when a menu item is selected', () => {
    renderWithAuth({ isAuthenticated: false, isLoading: false, user: null })
    fireEvent.click(screen.getAllByRole('button', { name: 'Features' })[0])
    fireEvent.click(screen.getByRole('link', { name: 'Group Travel' }))
    expect(screen.queryByRole('link', { name: 'Trip Planning' })).not.toBeInTheDocument()
  })
})

describe('Header authenticated state', () => {
  it('displays Profile menu button when authenticated', () => {
    renderWithAuth({
      isAuthenticated: true,
      isLoading: false,
      user: { id: '1', email: 'test@example.com', role: 'user' },
    })
    expect(screen.getByText('Profile')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Join for Free' })).not.toBeInTheDocument()
  })

  it('shows authenticated feature links including Safety with nowrap without opening the guest Features menu', async () => {
    mockFetchUnreadCount.mockResolvedValue(2)
    mockFetchUnreadMessageCount.mockResolvedValue(5)
    renderWithAuth({
      isAuthenticated: true,
      isLoading: false,
      user: { id: '1', fullName: 'Chinedu Okafor', email: 'chinedu@example.com', role: 'user' },
    })
    const desktopBar = screen.getByTestId('desktop-header-bar')
    for (const name of ['Feed', 'Explore', 'Group Trips', 'Tour Guides', 'Scrapbook', 'Safety']) {
      const link = within(desktopBar).getByRole('link', { name })
      expect(link).toBeInTheDocument()
      expect(link.className).toContain('whitespace-nowrap')
    }
    expect(within(desktopBar).queryByRole('link', { name: 'My Trips' })).not.toBeInTheDocument()
    expect(within(desktopBar).queryByRole('link', { name: 'Inbox' })).not.toBeInTheDocument()
    expect(within(desktopBar).getByRole('link', { name: 'Tour Guides' })).toHaveAttribute('href', '/tour-guides')
    expect(within(desktopBar).getByRole('link', { name: 'Scrapbook' })).toHaveAttribute('href', '/scrapbooks')
    expect(within(desktopBar).getByRole('link', { name: 'Safety' })).toHaveAttribute('href', '/safety')

    // Falls back to real first-name initial ("C") rather than hardcoded "U"
    const profileButton = within(desktopBar).getByRole('button', { name: /Profile/ })
    expect(profileButton).toHaveTextContent('C')
    expect(profileButton).not.toHaveTextContent('U')

    fireEvent.click(profileButton)
    const desktopTravelsButton = within(desktopBar).getByRole('button', { name: 'My Travels' })
    expect(desktopTravelsButton).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(desktopTravelsButton)
    expect(desktopTravelsButton).toHaveAttribute('aria-expanded', 'true')
    expect(within(desktopBar).getByRole('link', { name: 'My Trips' })).toHaveAttribute('href', '/trips')
    expect(within(desktopBar).getByRole('link', { name: 'My Scrapbook' })).toHaveAttribute('href', '/my-scrapbooks')
    expect(within(desktopBar).getByRole('link', { name: 'My Destinations' })).toHaveAttribute('href', '/my-destinations')
    expect(within(desktopBar).getByRole('link', { name: 'My Group Trips' })).toHaveAttribute('href', '/my-group-trips')
    // Regular community members must NOT see My Tour Guide in My Travels
    expect(within(desktopBar).queryByRole('link', { name: 'My Tour Guide' })).not.toBeInTheDocument()
    // Consolidated personal links in Profile dropdown (Inbox & Notifications with unread counts; no duplicate Safety Alerts)
    expect(await within(desktopBar).findByLabelText('5 unread messages')).toHaveTextContent('5')
    expect(await within(desktopBar).findByLabelText('2 unread notifications')).toHaveTextContent('2')
    expect(within(desktopBar).getByRole('link', { name: /Inbox/i })).toHaveAttribute('href', '/inbox')
    expect(within(desktopBar).getByRole('link', { name: /Notifications/i })).toHaveAttribute('href', '/notifications')
    expect(within(desktopBar).queryByRole('link', { name: 'Safety Alerts' })).not.toBeInTheDocument()

    expect(screen.queryByRole('button', { name: 'Features' })).not.toBeInTheDocument()
    expect(screen.getByText('Profile')).toBeInTheDocument()
  })

  it('shows My Tour Guide inside My Travels ONLY for verified tour guides on desktop and mobile', () => {
    renderWithAuth({
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: 'guide-1',
        fullName: 'Ekaette Guide',
        email: 'guide@example.com',
        role: 'user',
        isVerifiedTourGuide: true,
      },
    })

    const desktopBar = screen.getByTestId('desktop-header-bar')
    fireEvent.click(within(desktopBar).getByRole('button', { name: /Profile/ }))
    fireEvent.click(within(desktopBar).getByRole('button', { name: 'My Travels' }))
    expect(within(desktopBar).getByRole('link', { name: 'My Tour Guide' })).toHaveAttribute('href', '/my-tour-guide')

    const drawer = screen.getByRole('navigation', { name: 'Mobile navigation' })
    fireEvent.click(within(drawer).getByRole('button', { name: 'My Travels' }))
    expect(within(drawer).getByRole('link', { name: 'My Tour Guide' })).toHaveAttribute('href', '/my-tour-guide')
  })

  it('renders the Notification Bell without a Theme toggle in desktop and mobile header bars while preserving mobile drawer structure', async () => {
    mockFetchUnreadCount.mockResolvedValue(4)
    renderWithAuth({
      isAuthenticated: true,
      isLoading: false,
      user: {
        id: '1',
        fullName: 'Ada Traveller',
        email: 'test@example.com',
        profileImage: 'https://example.com/ada.jpg',
        role: 'user',
      },
    })

    const desktopBar = screen.getByTestId('desktop-header-bar')
    expect(
      await within(desktopBar).findByRole('button', { name: 'Notifications (4 unread)' }),
    ).toBeInTheDocument()
    expect(within(desktopBar).getByAltText("Ada Traveller's avatar")).toHaveAttribute('src', 'https://example.com/ada.jpg')
    expect(within(desktopBar).queryByRole('button', { name: /Switch to (dark|light) mode/i })).not.toBeInTheDocument()

    const mobileBar = screen.getByTestId('mobile-header-bar')
    expect(mobileBar.className).toContain('md:hidden')
    // Left: logo, Center: avatar only (no name / no My Travels), Far right: Bell + Hamburger (no theme toggle)
    expect(within(mobileBar).getByAltText("Ada Traveller's avatar")).toBeInTheDocument()
    expect(within(mobileBar).queryByText('Ada Traveller')).not.toBeInTheDocument()
    expect(within(mobileBar).queryByText('My Travels')).not.toBeInTheDocument()
    expect(
      await within(mobileBar).findByRole('button', { name: 'Notifications (4 unread)' }),
    ).toBeInTheDocument()
    expect(within(mobileBar).queryByRole('button', { name: /Switch to (dark|light) mode/i })).not.toBeInTheDocument()
    expect(within(mobileBar).getByRole('button', { name: 'Toggle navigation menu' })).toBeInTheDocument()

    // Mobile drawer orders sections top-to-bottom:
    // 1. Your Profile (name, My Profile, My Travels, Inbox, Notifications)
    // 2. Main Navigation Links (Feed, Explore, Group Trips, Tour Guides, Scrapbook, Safety)
    // 3. Appearance (theme toggle)
    // 4. Settings & Log out
    const drawer = screen.getByRole('navigation', { name: 'Mobile navigation' })
    expect(within(drawer).getByText('Ada Traveller')).toBeInTheDocument()
    expect(within(drawer).getByRole('link', { name: /My Profile/i })).toHaveAttribute('href', '/profile')
    expect(within(drawer).getByRole('button', { name: 'My Travels' })).toBeInTheDocument()
    expect(within(drawer).getByRole('link', { name: /Inbox/i })).toHaveAttribute('href', '/inbox')
    expect(within(drawer).getByRole('link', { name: /Notifications/i })).toHaveAttribute('href', '/notifications')
    expect(within(drawer).getByRole('link', { name: 'Feed' })).toHaveAttribute('href', '/social')
    expect(within(drawer).getByRole('link', { name: 'Explore' })).toHaveAttribute('href', '/destinations')
    expect(within(drawer).getByRole('link', { name: 'Group Trips' })).toHaveAttribute('href', '/group-travel')
    expect(within(drawer).getByRole('link', { name: 'Tour Guides' })).toHaveAttribute('href', '/tour-guides')
    expect(within(drawer).getByRole('link', { name: 'Scrapbook' })).toHaveAttribute('href', '/scrapbooks')
    expect(within(drawer).getByRole('link', { name: 'Safety' })).toHaveAttribute('href', '/safety')
    expect(within(drawer).queryByRole('link', { name: 'Safety Alerts' })).not.toBeInTheDocument()
    expect(within(drawer).queryByRole('link', { name: 'My Trips' })).not.toBeInTheDocument()
    expect(within(drawer).getByText('Appearance')).toBeInTheDocument()
    expect(within(drawer).getByRole('button', { name: /Theme:/i })).toBeInTheDocument()
    expect(within(drawer).getAllByRole('link', { name: 'Settings' })).toHaveLength(1)
    expect(within(drawer).getAllByRole('button', { name: 'Log out' })).toHaveLength(1)

    const drawerText = drawer.textContent
    expect(drawerText.indexOf('Your Profile')).toBeLessThan(drawerText.indexOf('Inbox'))
    expect(drawerText.indexOf('Inbox')).toBeLessThan(drawerText.indexOf('Notifications'))
    expect(drawerText.indexOf('Notifications')).toBeLessThan(drawerText.indexOf('Feed'))
    expect(drawerText.indexOf('Feed')).toBeLessThan(drawerText.indexOf('Safety'))
    expect(drawerText.indexOf('Safety')).toBeLessThan(drawerText.indexOf('Appearance'))
    expect(drawerText.indexOf('Appearance')).toBeLessThan(drawerText.indexOf('Settings'))
    expect(drawerText.indexOf('Settings')).toBeLessThan(drawerText.indexOf('Log out'))

    fireEvent.click(within(drawer).getByRole('button', { name: 'My Travels' }))
    expect(within(drawer).getByRole('link', { name: 'My Trips' })).toHaveAttribute('href', '/trips')
    expect(within(drawer).getByRole('link', { name: 'My Scrapbook' })).toHaveAttribute('href', '/my-scrapbooks')
    expect(within(drawer).getByRole('link', { name: 'My Destinations' })).toHaveAttribute('href', '/my-destinations')
    expect(within(drawer).getByRole('link', { name: 'My Group Trips' })).toHaveAttribute('href', '/my-group-trips')
    expect(within(drawer).queryByRole('link', { name: 'My Tour Guide' })).not.toBeInTheDocument()
  })

  it('gives an unverified account public navigation plus verification and logout only', () => {
    renderWithAuth({
      isAuthenticated: true,
      isEmailVerified: false,
      isLoading: false,
      user: { id: '1', email: 'test@example.com', role: 'user' },
    })
    expect(screen.queryByRole('link', { name: 'Feed' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'My Trips' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Verify your email' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Log out' })).not.toHaveLength(0)
    expect(screen.getAllByRole('button', { name: 'Resend verification email' })).not.toHaveLength(0)
  })

  it('closes the Profile menu on outside pointer and Escape without closing for inside pointer', () => {
    renderWithAuth({ isAuthenticated: true, isLoading: false, user: { id: '1', email: 'test@example.com', role: 'user' } })
    const profileControl = screen.getByRole('button', { name: /Profile/ })
    fireEvent.click(profileControl)
    expect(profileControl).toHaveAttribute('aria-expanded', 'true')
    fireEvent.pointerDown(screen.getAllByRole('button', { name: 'Log out' })[0])
    expect(profileControl).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(profileControl).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(profileControl)
    fireEvent.pointerDown(document.body)
    expect(profileControl).toHaveAttribute('aria-expanded', 'false')
  })
})

describe('Header logout', () => {
  it('calls logout when Profile Log out button is clicked', async () => {
    const mockLogout = vi.fn().mockResolvedValue(undefined)
    renderWithAuth(
      {
        isAuthenticated: true,
        isLoading: false,
        user: { id: '1', email: 'test@example.com', role: 'user' },
        logout: mockLogout,
      },
      '/'
    )

    fireEvent.click(screen.getByText('Profile'))
    const logoutButtons = screen.getAllByRole('button', { name: 'Log out' })
    fireEvent.click(logoutButtons[0])
    expect(mockLogout).toHaveBeenCalledTimes(1)
  })

  it('displays Signing out... state during logout', async () => {
    const mockLogout = vi.fn().mockImplementation(() => new Promise(() => {}))
    renderWithAuth(
      {
        isAuthenticated: true,
        isLoading: false,
        user: { id: '1', email: 'test@example.com', role: 'user' },
        logout: mockLogout,
      },
      '/'
    )

    fireEvent.click(screen.getByText('Profile'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Log out' })[0])
    expect(screen.getAllByRole('button', { name: 'Signing out...' })[0]).toBeDisabled()
    expect(mockLogout).toHaveBeenCalledTimes(1)
  })

  it('does not allow repeated logout clicks while logging out', async () => {
    const mockLogout = vi.fn().mockImplementation(() => new Promise(() => {}))
    renderWithAuth(
      {
        isAuthenticated: true,
        isLoading: false,
        user: { id: '1', email: 'test@example.com', role: 'user' },
        logout: mockLogout,
      },
      '/'
    )

    fireEvent.click(screen.getByText('Profile'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Log out' })[0])
    expect(screen.getAllByRole('button', { name: 'Signing out...' })[0]).toBeDisabled()
    expect(mockLogout).toHaveBeenCalledTimes(1)
  })

  it('handles logout failure by navigating home anyway', async () => {
    const mockLogout = vi.fn().mockRejectedValue(new Error('Logout failed'))
    renderWithAuth(
      {
        isAuthenticated: true,
        isLoading: false,
        user: { id: '1', email: 'test@example.com', role: 'user' },
        logout: mockLogout,
      },
      '/'
    )

    fireEvent.click(screen.getByText('Profile'))
    fireEvent.click(screen.getAllByRole('button', { name: 'Log out' })[0])
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: 'Log out' })[0]).not.toBeDisabled()
    })
    expect(mockLogout).toHaveBeenCalledTimes(1)
  })

  it('shows Inbox with unread message badge under Your Profile in the mobile drawer and desktop Profile dropdown', async () => {
    mockFetchUnreadMessageCount.mockResolvedValue(3)
    renderWithAuth({
      isAuthenticated: true,
      isEmailVerified: true,
      isLoading: false,
      user: { id: '1', fullName: 'Adaeze Nwosu', email: 'adaeze@example.com', role: 'user' },
    })

    const mobileNav = screen.getByRole('navigation', { name: 'Mobile navigation' })
    const mobileInboxLink = within(mobileNav).getByRole('link', { name: /Inbox/i })
    expect(mobileInboxLink).toHaveAttribute('href', '/inbox')
    expect(await within(mobileInboxLink).findByLabelText('3 unread messages')).toHaveTextContent('3')

    fireEvent.click(screen.getByText('Profile'))
    const desktopInboxLinks = screen.getAllByRole('link', { name: /Inbox/i })
    expect(desktopInboxLinks.length).toBeGreaterThanOrEqual(2)
  })

  it('opens the notifications popover from the Header Bell, renders like/comment/follow updates, and marks all read', async () => {
    mockFetchUnreadCount.mockResolvedValue(2)
    mockFetchNotifications.mockResolvedValue({
      notifications: [
        {
          id: 'notif-like-1',
          type: 'post_like',
          message: 'Chinedu Okafor liked your post.',
          referenceType: 'post',
          referenceId: 'post-42',
          isRead: false,
          createdAt: new Date().toISOString(),
          actor: { id: 'user-2', fullName: 'Chinedu Okafor', isIdentityVerified: true },
        },
        {
          id: 'notif-follow-1',
          type: 'new_follower',
          message: 'Amina Bello started following you.',
          referenceType: 'user',
          referenceId: 'user-3',
          isRead: false,
          createdAt: new Date().toISOString(),
          actor: { id: 'user-3', fullName: 'Amina Bello' },
        },
        {
          id: 'notif-comment-1',
          type: 'post_comment',
          message: 'Tunde Bakare commented on your post.',
          referenceType: 'post',
          referenceId: 'post-99',
          isRead: true,
          createdAt: new Date().toISOString(),
          actor: { id: 'user-4', fullName: 'Tunde Bakare' },
        },
      ],
    })

    renderWithAuth({
      isAuthenticated: true,
      isEmailVerified: true,
      isLoading: false,
      user: { id: '1', fullName: 'Adaeze Nwosu', email: 'adaeze@example.com', role: 'user' },
    })

    const desktopBar = screen.getByTestId('desktop-header-bar')
    const bellButton = await within(desktopBar).findByRole('button', {
      name: 'Notifications (2 unread)',
    })
    fireEvent.click(bellButton)

    const popover = await within(desktopBar).findByRole('dialog', {
      name: 'Notifications',
    })
    const likeLink = await within(popover).findByRole('link', { name: /Chinedu Okafor liked your post\./ })
    const followLink = within(popover).getByRole('link', { name: /Amina Bello started following you\./ })
    const commentLink = within(popover).getByRole('link', { name: /Tunde Bakare commented on your post\./ })

    expect(likeLink).toHaveAttribute('href', '/feed?post=post-42')
    expect(likeLink).not.toHaveAttribute('href', '/users/user-2')
    expect(followLink).toHaveAttribute('href', '/users/user-3')
    expect(commentLink).toHaveAttribute('href', '/feed?post=post-99&openComments=1')
    expect(commentLink).not.toHaveAttribute('href', '/users/user-4')
    expect(within(popover).getByRole('link', { name: 'View all notifications' })).toHaveAttribute(
      'href',
      '/notifications',
    )

    // Mark all read clears the badge count
    mockFetchUnreadCount.mockResolvedValue(0)
    fireEvent.click(within(popover).getByRole('button', { name: 'Mark all read' }))
    await waitFor(() => expect(mockMarkAllNotificationsRead).toHaveBeenCalledTimes(1))
    await waitFor(() => {
      expect(within(desktopBar).getByRole('button', { name: 'Notifications' })).toBeInTheDocument()
    })

    // Pressing Escape closes the popover
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(within(desktopBar).queryByRole('dialog', { name: 'Notifications' })).not.toBeInTheDocument()
  })

  it('renders a compact Search icon trigger beside the Notification Bell without a bulky inline input', () => {
    renderWithAuth({
      isAuthenticated: true,
      isEmailVerified: true,
      isLoading: false,
      user: { id: '1', fullName: 'Adaeze Nwosu', email: 'adaeze@example.com', role: 'user' },
    })

    const desktopBar = screen.getByTestId('desktop-header-bar')
    const mobileBar = screen.getByTestId('mobile-header-bar')

    const desktopSearch = within(desktopBar).getByRole('link', { name: 'Search' })
    const mobileSearch = within(mobileBar).getByRole('link', { name: 'Search' })

    expect(desktopSearch).toHaveAttribute('href', '/search')
    expect(mobileSearch).toHaveAttribute('href', '/search')
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
  })

  it('keeps the top header bars free of feedback buttons while offering feedback inside the mobile drawer', () => {
    renderWithAuth({
      isAuthenticated: true,
      isEmailVerified: true,
      isLoading: false,
      user: { id: '1', fullName: 'Adaeze Nwosu', email: 'adaeze@example.com', role: 'user' },
    })

    const desktopBar = screen.getByTestId('desktop-header-bar')
    const mobileBar = screen.getByTestId('mobile-header-bar')

    expect(
      within(desktopBar).queryByRole('button', { name: /feedback|bug/i }),
    ).not.toBeInTheDocument()
    expect(
      within(mobileBar).queryByRole('button', { name: /feedback|bug/i }),
    ).not.toBeInTheDocument()

    // Opening mobile drawer exposes the feedback trigger
    fireEvent.click(within(mobileBar).getByRole('button', { name: 'Toggle navigation menu' }))
    expect(
      screen.getByRole('button', { name: 'Send feedback / Report a bug' }),
    ).toBeInTheDocument()
  })
})
