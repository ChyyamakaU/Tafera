import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import Inbox from './Inbox'
import {
  fetchConversations,
  fetchConversationMessages,
  startConversation,
  sendDirectMessage,
  acceptChatRequest,
  declineChatRequest,
  searchMessageRecipients,
} from '../services/messages'
import { getFollowers, getFollowing, getPublicProfile } from '../services/users'

vi.mock('../services/messages', () => ({
  fetchConversations: vi.fn(),
  fetchConversationMessages: vi.fn(),
  startConversation: vi.fn(),
  sendDirectMessage: vi.fn(),
  acceptChatRequest: vi.fn(),
  declineChatRequest: vi.fn(),
  searchMessageRecipients: vi.fn(),
  notifyMessagesUpdated: vi.fn(),
}))

vi.mock('../services/users', () => ({
  getFollowers: vi.fn(),
  getFollowing: vi.fn(),
  getPublicProfile: vi.fn(),
}))

const mockUser = {
  id: 'user-adaeze',
  fullName: 'Adaeze Nwosu',
  username: 'adaeze',
  email: 'adaeze@example.com',
  isIdentityVerified: false,
}

const welcomeConversation = {
  id: 'conv-welcome',
  isSystemConversation: true,
  status: 'accepted',
  requestedById: null,
  isIncomingRequest: false,
  isOutgoingRequest: false,
  recipientAcceptsPrivateMessages: false,
  lastMessageAt: '2026-11-30T10:00:00.000Z',
  lastMessagePreview: 'Welcome to Tafera, Adaeze! We’re glad to have you here.',
  unreadCount: 1,
  otherParticipant: {
    id: 'user-tafera',
    fullName: 'Tafera Team',
    username: 'tafera',
    profileImage: null,
    isIdentityVerified: true,
    isVerifiedTourGuide: false,
    isOfficialSystem: true,
  },
}

const directConversation = {
  id: 'conv-kemi',
  isSystemConversation: false,
  status: 'accepted',
  requestedById: 'user-kemi',
  isIncomingRequest: false,
  isOutgoingRequest: false,
  recipientAcceptsPrivateMessages: true,
  lastMessageAt: '2026-11-30T09:00:00.000Z',
  lastMessagePreview: 'Ready for our Obudu trip?',
  unreadCount: 0,
  otherParticipant: {
    id: 'user-kemi',
    fullName: 'Kemi Adeyemi',
    username: 'kemi',
    profileImage: null,
    isIdentityVerified: true,
    isVerifiedTourGuide: true,
    isOfficialSystem: false,
    allowPrivateMessages: true,
    isOnline: true,
  },
}

const incomingRequestConversation = {
  id: 'conv-req-tunde',
  isSystemConversation: false,
  status: 'pending',
  requestedById: 'user-tunde',
  isIncomingRequest: true,
  isOutgoingRequest: false,
  recipientAcceptsPrivateMessages: true,
  lastMessageAt: '2026-11-30T11:00:00.000Z',
  lastMessagePreview: 'Hi Adaeze, want to join our Yankari safari?',
  unreadCount: 1,
  otherParticipant: {
    id: 'user-tunde',
    fullName: 'Tunde Bakare',
    username: 'tunde',
    profileImage: null,
    isIdentityVerified: true,
    isVerifiedTourGuide: false,
    isOfficialSystem: false,
    allowPrivateMessages: true,
    isOnline: true,
  },
}

const renderInbox = (initialEntry = '/inbox') =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthContext.Provider
        value={{
          user: mockUser,
          isAuthenticated: true,
          isEmailVerified: true,
          isLoading: false,
        }}
      >
        <Routes>
          <Route path="/inbox" element={<Inbox />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  )

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(getFollowers).mockResolvedValue({ followers: [] })
  vi.mocked(getFollowing).mockResolvedValue({ following: [] })
  vi.mocked(getPublicProfile).mockResolvedValue(null)
  vi.mocked(searchMessageRecipients).mockResolvedValue([])
})

afterEach(() => {
  cleanup()
})

describe('Inbox page', () => {
  it('aligns outer container with Header using .app-container and renders official read-only Tafera Team welcome thread', async () => {
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [welcomeConversation, directConversation],
      incomingRequests: [],
      outgoingRequests: [],
      unreadCount: 1,
      pendingRequestCount: 0,
      totalUnreadCount: 1,
    })
    vi.mocked(fetchConversationMessages).mockResolvedValue({
      conversation: { ...welcomeConversation, unreadCount: 0 },
      messages: [
        {
          id: 'msg-welcome',
          conversationId: 'conv-welcome',
          senderId: 'user-tafera',
          body: 'Welcome to Tafera, Adaeze!\n\nWe’re glad to have you here.\n\n— The Tafera Team',
          isOwnMessage: false,
          createdAt: '2026-11-30T10:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 50, total: 1, totalPages: 1, hasMore: false },
    })

    const { container } = renderInbox()

    expect(container.querySelector('section > .app-container')).toBeInTheDocument()
    expect(container.querySelector('main')).not.toBeInTheDocument()

    expect(
      (await screen.findAllByText(/Welcome to Tafera, Adaeze!/)).length,
    ).toBeGreaterThanOrEqual(2)
    expect(screen.getAllByText('Official').length).toBeGreaterThan(0)
    expect(screen.getByTestId('system-readonly-notice')).toBeInTheDocument()
    expect(
      within(screen.getByTestId('system-readonly-notice')).getByRole('link', {
        name: 'Settings',
      }),
    ).toHaveAttribute('href', '/settings')
    expect(screen.queryByLabelText('Write a message')).not.toBeInTheDocument()
  })

  it('opens a draft chat view on /inbox?user=<userId> without auto-submitting, then creates a pending request on Send', async () => {
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [welcomeConversation],
      incomingRequests: [],
      outgoingRequests: [],
      unreadCount: 0,
      pendingRequestCount: 0,
      totalUnreadCount: 0,
    })
    vi.mocked(getPublicProfile).mockResolvedValue({
      id: 'user-ibrahim',
      fullName: 'Ibrahim Danjuma',
      username: 'ibrahim',
      profileImage: null,
      isIdentityVerified: true,
      isVerifiedTourGuide: false,
      allowPrivateMessages: true,
    })
    vi.mocked(startConversation).mockResolvedValue({
      conversation: {
        id: 'conv-ibrahim-req',
        isSystemConversation: false,
        status: 'pending',
        requestedById: 'user-adaeze',
        isIncomingRequest: false,
        isOutgoingRequest: true,
        recipientAcceptsPrivateMessages: true,
        lastMessageAt: '2026-11-30T12:00:00.000Z',
        lastMessagePreview: 'Hi Ibrahim! Are you leading a Zuma Rock hike soon?',
        unreadCount: 0,
        otherParticipant: {
          id: 'user-ibrahim',
          fullName: 'Ibrahim Danjuma',
          username: 'ibrahim',
          isIdentityVerified: true,
          isVerifiedTourGuide: false,
          isOfficialSystem: false,
          allowPrivateMessages: true,
        },
      },
      message: {
        id: 'msg-intro-1',
        conversationId: 'conv-ibrahim-req',
        senderId: 'user-adaeze',
        body: 'Hi Ibrahim! Are you leading a Zuma Rock hike soon?',
        isOwnMessage: true,
        createdAt: '2026-11-30T12:00:00.000Z',
      },
    })

    renderInbox('/inbox?user=user-ibrahim')

    // Opens draft chat view with working input and NO error or auto-POST on load
    const draftNotice = await screen.findByTestId('draft-chat-notice')
    expect(draftNotice).toHaveTextContent(/Send a message to start a chat request with Ibrahim Danjuma/i)
    expect(startConversation).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/Please write an introductory message/i)).not.toBeInTheDocument()

    // Type and submit a message -> creates pending request and shows outgoing pending notice
    const input = screen.getByLabelText('Write a message')
    fireEvent.change(input, {
      target: { value: 'Hi Ibrahim! Are you leading a Zuma Rock hike soon?' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => {
      expect(startConversation).toHaveBeenCalledWith({
        recipientId: 'user-ibrahim',
        body: 'Hi Ibrahim! Are you leading a Zuma Rock hike soon?',
      })
    })
    expect(
      screen.getAllByText('Hi Ibrahim! Are you leading a Zuma Rock hike soon?').length,
    ).toBeGreaterThan(0)
    expect(await screen.findByTestId('outgoing-request-notice')).toBeInTheDocument()
  })

  it('displays Chats and Requests tabs and lets recipients accept an incoming chat request to unlock messaging', async () => {
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [welcomeConversation],
      incomingRequests: [incomingRequestConversation],
      outgoingRequests: [],
      unreadCount: 0,
      pendingRequestCount: 1,
      totalUnreadCount: 1,
    })
    vi.mocked(fetchConversationMessages)
      .mockResolvedValueOnce({
        conversation: welcomeConversation,
        messages: [],
        pagination: { page: 1, limit: 50, total: 0, totalPages: 1, hasMore: false },
      })
      .mockResolvedValueOnce({
        conversation: incomingRequestConversation,
        messages: [
          {
            id: 'msg-req-1',
            conversationId: 'conv-req-tunde',
            senderId: 'user-tunde',
            body: 'Hi Adaeze, want to join our Yankari safari?',
            isOwnMessage: false,
            createdAt: '2026-11-30T11:00:00.000Z',
          },
        ],
        pagination: { page: 1, limit: 50, total: 1, totalPages: 1, hasMore: false },
      })
    vi.mocked(acceptChatRequest).mockResolvedValue({
      conversation: {
        ...incomingRequestConversation,
        status: 'accepted',
        isIncomingRequest: false,
        unreadCount: 0,
      },
    })

    renderInbox()

    const requestsTab = await screen.findByRole('tab', { name: /Requests/i })
    expect(within(requestsTab).getByLabelText('1 pending chat requests')).toHaveTextContent('1')
    fireEvent.click(requestsTab)

    const tundeBtn = await screen.findByRole('button', { name: /Tunde Bakare/i })
    fireEvent.click(tundeBtn)

    const actions = await screen.findByTestId('incoming-request-actions')
    expect(screen.queryByLabelText('Write a message')).not.toBeInTheDocument()
    expect(within(actions).getByRole('button', { name: 'Decline' })).toBeInTheDocument()

    fireEvent.click(within(actions).getByRole('button', { name: 'Accept' }))

    await waitFor(() => {
      expect(acceptChatRequest).toHaveBeenCalledWith('conv-req-tunde')
    })
    expect(await screen.findByLabelText('Write a message')).toBeInTheDocument()
  })

  it('shows read-only paused banner when a recipient pauses private messages on an existing chat', async () => {
    const pausedConv = {
      ...directConversation,
      recipientAcceptsPrivateMessages: false,
    }
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [pausedConv],
      incomingRequests: [],
      outgoingRequests: [],
      unreadCount: 0,
      pendingRequestCount: 0,
      totalUnreadCount: 0,
    })
    vi.mocked(fetchConversationMessages).mockResolvedValue({
      conversation: pausedConv,
      messages: [
        {
          id: 'msg-1',
          conversationId: 'conv-kemi',
          senderId: 'user-kemi',
          body: 'Ready for our Obudu trip?',
          isOwnMessage: false,
          createdAt: '2026-11-30T09:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 50, total: 1, totalPages: 1, hasMore: false },
    })

    renderInbox()
    expect(await screen.findByTestId('recipient-messages-paused')).toHaveTextContent(
      /This member has paused private messages/i,
    )
    expect(screen.queryByLabelText('Write a message')).not.toBeInTheDocument()
  })

  it('picking a member from New Message closes the modal into a draft chat view and surfaces verified-only guidance on Send', async () => {
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [],
      incomingRequests: [],
      outgoingRequests: [],
      unreadCount: 0,
      pendingRequestCount: 0,
      totalUnreadCount: 0,
    })
    vi.mocked(searchMessageRecipients).mockResolvedValue([
      {
        id: 'user-ibrahim',
        fullName: 'Ibrahim Danjuma',
        username: 'ibrahim',
        city: 'Abuja',
        state: 'FCT',
        isIdentityVerified: true,
        allowPrivateMessages: true,
      },
    ])
    const err = new Error(
      'This member only accepts messages from identity-verified members.',
    )
    err.code = 'VERIFIED_MEMBERS_ONLY'
    vi.mocked(startConversation).mockRejectedValueOnce(err)

    renderInbox()
    await waitFor(() => expect(fetchConversations).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: 'New Message' }))
    const dialog = screen.getByRole('dialog', { name: 'New Message' })
    const memberBtn = await within(dialog).findByRole('button', {
      name: /Ibrahim Danjuma/i,
    })
    fireEvent.click(memberBtn)

    // Modal closes and opens draft chat view directly in the main chat pane
    expect(screen.queryByRole('dialog', { name: 'New Message' })).not.toBeInTheDocument()
    expect(await screen.findByTestId('draft-chat-notice')).toBeInTheDocument()

    const input = screen.getByLabelText('Write a message')
    fireEvent.change(input, {
      target: { value: 'Hi Ibrahim! Are you leading a Zuma Rock hike soon?' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    expect(
      await screen.findByText(
        'This member only accepts messages from identity-verified members.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Complete NIN & Selfie verification/i }),
    ).toHaveAttribute('href', '/settings#verification')
  })

  it('sends a reply in an accepted 1-on-1 conversation', async () => {
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [directConversation],
      incomingRequests: [],
      outgoingRequests: [],
      unreadCount: 0,
      pendingRequestCount: 0,
      totalUnreadCount: 0,
    })
    vi.mocked(fetchConversationMessages).mockResolvedValue({
      conversation: directConversation,
      messages: [
        {
          id: 'msg-1',
          conversationId: 'conv-kemi',
          senderId: 'user-kemi',
          body: 'Ready for our Obudu trip?',
          isOwnMessage: false,
          createdAt: '2026-11-30T09:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 50, total: 1, totalPages: 1, hasMore: false },
    })
    vi.mocked(sendDirectMessage).mockResolvedValue({
      message: {
        id: 'msg-2',
        conversationId: 'conv-kemi',
        senderId: 'user-adaeze',
        body: 'Yes! Packing my bags now.',
        isOwnMessage: true,
        createdAt: '2026-11-30T10:05:00.000Z',
      },
      conversation: {
        ...directConversation,
        lastMessagePreview: 'Yes! Packing my bags now.',
      },
    })

    renderInbox()
    const input = await screen.findByLabelText('Write a message')
    // Online participant shows green dot indicator and Active now subtitle
    expect(screen.getAllByTestId('online-indicator').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('Active now')).toBeInTheDocument()
    fireEvent.change(input, { target: { value: 'Yes! Packing my bags now.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => {
      expect(sendDirectMessage).toHaveBeenCalledWith('conv-kemi', {
        body: 'Yes! Packing my bags now.',
      })
    })
    expect(screen.getAllByText('Yes! Packing my bags now.').length).toBeGreaterThan(0)
  })

  it('deep-links directly into a matching request thread via /inbox?conversation=<id>', async () => {
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [welcomeConversation, directConversation],
      incomingRequests: [incomingRequestConversation],
      outgoingRequests: [],
      unreadCount: 1,
      pendingRequestCount: 1,
      totalUnreadCount: 2,
    })
    vi.mocked(fetchConversationMessages).mockResolvedValue({
      conversation: incomingRequestConversation,
      messages: [
        {
          id: 'msg-req-1',
          conversationId: 'conv-req-tunde',
          senderId: 'user-tunde',
          body: 'Hi Adaeze, want to join our Yankari safari?',
          isOwnMessage: false,
          createdAt: '2026-11-30T11:00:00.000Z',
        },
      ],
      pagination: { page: 1, limit: 50, total: 1, totalPages: 1, hasMore: false },
    })

    renderInbox('/inbox?conversation=conv-req-tunde')

    await waitFor(() => {
      expect(fetchConversationMessages).toHaveBeenCalledWith('conv-req-tunde', {
        page: 1,
        limit: 50,
      })
    })
    expect(screen.getByRole('tab', { name: /Requests/i })).toHaveAttribute('aria-selected', 'true')
    expect(
      await screen.findByRole('button', { name: 'Accept' }),
    ).toBeInTheDocument()
  })
})
