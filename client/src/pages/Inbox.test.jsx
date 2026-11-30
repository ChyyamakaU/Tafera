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
  searchMessageRecipients,
} from '../services/messages'
import { getFollowers, getFollowing } from '../services/users'

vi.mock('../services/messages', () => ({
  fetchConversations: vi.fn(),
  fetchConversationMessages: vi.fn(),
  startConversation: vi.fn(),
  sendDirectMessage: vi.fn(),
  searchMessageRecipients: vi.fn(),
  notifyMessagesUpdated: vi.fn(),
}))

vi.mock('../services/users', () => ({
  getFollowers: vi.fn(),
  getFollowing: vi.fn(),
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
  vi.mocked(searchMessageRecipients).mockResolvedValue([])
})

afterEach(() => {
  cleanup()
})

describe('Inbox page', () => {
  it('aligns outer container with Header using .app-container and renders official read-only Tafera Team welcome thread', async () => {
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [welcomeConversation, directConversation],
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

  it('allows switching to a 1-on-1 conversation and sending a reply', async () => {
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [welcomeConversation, directConversation],
      totalUnreadCount: 1,
    })
    vi.mocked(fetchConversationMessages)
      .mockResolvedValueOnce({
        conversation: { ...welcomeConversation, unreadCount: 0 },
        messages: [],
        pagination: { page: 1, limit: 50, total: 0, totalPages: 1, hasMore: false },
      })
      .mockResolvedValueOnce({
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
    const kemiButton = await screen.findByRole('button', { name: /Kemi Adeyemi/i })
    fireEvent.click(kemiButton)

    const input = await screen.findByLabelText('Write a message')
    fireEvent.change(input, { target: { value: 'Yes! Packing my bags now.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))

    await waitFor(() => {
      expect(sendDirectMessage).toHaveBeenCalledWith('conv-kemi', {
        body: 'Yes! Packing my bags now.',
      })
    })
    expect(screen.getAllByText('Yes! Packing my bags now.').length).toBeGreaterThan(0)
  })

  it('shows verified-members-only guidance when ?user=<id> rejects unverified sender', async () => {
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [],
      totalUnreadCount: 0,
    })
    const err = new Error(
      'This member only accepts messages from identity-verified members.',
    )
    err.code = 'VERIFIED_MEMBERS_ONLY'
    vi.mocked(startConversation).mockRejectedValue(err)

    renderInbox('/inbox?user=user-kemi')

    expect(
      await screen.findByText(
        'This member only accepts messages from identity-verified members.',
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /Complete NIN & Selfie verification/i }),
    ).toHaveAttribute('href', '/profile#identity-verification')
  })

  it('opens New Message modal and starts a conversation with a searched member', async () => {
    vi.mocked(fetchConversations).mockResolvedValue({
      conversations: [],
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
      },
    ])
    vi.mocked(startConversation).mockResolvedValue({
      conversation: {
        id: 'conv-ibrahim',
        isSystemConversation: false,
        lastMessageAt: null,
        lastMessagePreview: null,
        unreadCount: 0,
        otherParticipant: {
          id: 'user-ibrahim',
          fullName: 'Ibrahim Danjuma',
          username: 'ibrahim',
          isIdentityVerified: true,
          isVerifiedTourGuide: false,
          isOfficialSystem: false,
        },
      },
      message: null,
    })
    vi.mocked(fetchConversationMessages).mockResolvedValue({
      conversation: {
        id: 'conv-ibrahim',
        isSystemConversation: false,
        lastMessageAt: null,
        lastMessagePreview: null,
        unreadCount: 0,
        otherParticipant: {
          id: 'user-ibrahim',
          fullName: 'Ibrahim Danjuma',
          username: 'ibrahim',
          isIdentityVerified: true,
          isVerifiedTourGuide: false,
          isOfficialSystem: false,
        },
      },
      messages: [],
      pagination: { page: 1, limit: 50, total: 0, totalPages: 1, hasMore: false },
    })

    renderInbox()
    await waitFor(() => expect(fetchConversations).toHaveBeenCalled())

    fireEvent.click(screen.getByRole('button', { name: 'New Message' }))
    const dialog = screen.getByRole('dialog', { name: 'New Message' })
    const memberBtn = await within(dialog).findByRole('button', {
      name: /Ibrahim Danjuma/i,
    })
    fireEvent.click(memberBtn)

    await waitFor(() => {
      expect(startConversation).toHaveBeenCalledWith({
        recipientId: 'user-ibrahim',
      })
    })
    expect(await screen.findByLabelText('Write a message')).toBeInTheDocument()
  })
})
