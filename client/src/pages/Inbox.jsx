import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import { getFollowers, getFollowing, getPublicProfile } from '../services/users'
import {
  fetchConversations,
  fetchConversationMessages,
  startConversation,
  sendDirectMessage,
  acceptChatRequest,
  declineChatRequest,
  searchMessageRecipients,
  notifyMessagesUpdated,
} from '../services/messages'

function formatTimestamp(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  const diffMs = Date.now() - date.getTime()
  const diffMinutes = Math.floor(diffMs / 60000)
  if (diffMinutes < 1) return 'Just now'
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

function formatMessageTime(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function OfficialBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-tafera-primary/30 bg-tafera-primary/10 px-2 py-0.5 text-[11px] font-semibold text-tafera-primary">
      Official
    </span>
  )
}

function ParticipantAvatar({ participant, size = 'md' }) {
  const sizeClass = size === 'sm' ? 'h-9 w-9 text-xs' : 'h-11 w-11 text-sm'
  if (participant?.isOfficialSystem) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full border border-tafera-primary/30 bg-tafera-primary/10 font-heading font-bold text-tafera-primary ${sizeClass}`}
        aria-hidden="true"
      >
        T
      </span>
    )
  }
  if (participant?.profileImage) {
    return (
      <img
        src={participant.profileImage}
        alt={participant.fullName || 'Member'}
        className={`shrink-0 rounded-full border border-tafera-border object-cover ${sizeClass}`}
      />
    )
  }
  const initial = (participant?.fullName || participant?.username || 'T')
    .slice(0, 1)
    .toUpperCase()
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border border-tafera-border bg-tafera-surface font-semibold text-tafera-primary ${sizeClass}`}
      aria-hidden="true"
    >
      {initial}
    </span>
  )
}

export default function Inbox() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const targetUserParam = searchParams.get('user')

  const [activeTab, setActiveTab] = useState('chats')
  const [conversations, setConversations] = useState([])
  const [incomingRequests, setIncomingRequests] = useState([])
  const [outgoingRequests, setOutgoingRequests] = useState([])
  const [unreadMessageCount, setUnreadMessageCount] = useState(0)
  const [pendingRequestCount, setPendingRequestCount] = useState(0)
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState(null)

  const [activeConversationId, setActiveConversationId] = useState(null)
  const [mobileShowThread, setMobileShowThread] = useState(false)
  const [activeConversation, setActiveConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [threadLoading, setThreadLoading] = useState(false)
  const [threadError, setThreadError] = useState(null)
  const [respondingAction, setRespondingAction] = useState(null)

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(null)

  // New Message / Chat Request modal state
  const [composeOpen, setComposeOpen] = useState(false)
  const [selectedRecipient, setSelectedRecipient] = useState(null)
  const [introMessage, setIntroMessage] = useState('')
  const [recipientQuery, setRecipientQuery] = useState('')
  const [recipientResults, setRecipientResults] = useState([])
  const [connectionRecipients, setConnectionRecipients] = useState([])
  const [recipientsLoading, setRecipientsLoading] = useState(false)
  const [composeError, setComposeError] = useState(null)
  const [sendingRequest, setSendingRequest] = useState(false)

  const messagesEndRef = useRef(null)
  const handledTargetUserRef = useRef(null)

  const totalUnreadCount = unreadMessageCount + pendingRequestCount

  const syncBadgeCounts = useCallback((nextUnreadMessages, nextPendingRequests) => {
    setUnreadMessageCount(nextUnreadMessages)
    setPendingRequestCount(nextPendingRequests)
    notifyMessagesUpdated({ unreadCount: nextUnreadMessages + nextPendingRequests })
  }, [])

  const loadConversations = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setListLoading(true)
      setListError(null)
    }
    try {
      const data = await fetchConversations()
      const chats = data?.conversations || []
      const incoming = data?.incomingRequests || []
      const outgoing = data?.outgoingRequests || []
      const unreadChats =
        typeof data?.unreadCount === 'number'
          ? data.unreadCount
          : chats.reduce((sum, item) => sum + (Number(item.unreadCount) || 0), 0)
      const pendingCount =
        typeof data?.pendingRequestCount === 'number'
          ? data.pendingRequestCount
          : incoming.length

      setConversations(chats)
      setIncomingRequests(incoming)
      setOutgoingRequests(outgoing)
      syncBadgeCounts(unreadChats, pendingCount)

      return { chats, incoming, outgoing }
    } catch (err) {
      if (!silent) {
        setListError(err?.message || 'Unable to load your conversations.')
      }
      return { chats: [], incoming: [], outgoing: [] }
    } finally {
      if (!silent) setListLoading(false)
    }
  }, [syncBadgeCounts])

  const openConversation = useCallback(
    async (conversationId, { openMobile = true } = {}) => {
      if (!conversationId) return
      setActiveConversationId(conversationId)
      if (openMobile) setMobileShowThread(true)
      setThreadLoading(true)
      setThreadError(null)
      setSendError(null)

      try {
        const data = await fetchConversationMessages(conversationId, {
          page: 1,
          limit: 50,
        })
        const conv = data?.conversation || null
        setActiveConversation(conv)
        setMessages(data?.messages || [])

        // Only clear unread count for accepted / system chats
        if (conv && (conv.isSystemConversation || conv.status === 'accepted')) {
          setConversations((prev) => {
            let nextUnread = 0
            const updated = prev.map((item) => {
              const nextItem =
                item.id === conversationId ? { ...item, unreadCount: 0 } : item
              nextUnread += Number(nextItem.unreadCount) || 0
              return nextItem
            })
            setUnreadMessageCount(nextUnread)
            notifyMessagesUpdated({ unreadCount: nextUnread + pendingRequestCount })
            return updated
          })
        }
      } catch (err) {
        setThreadError(err?.message || 'Unable to load this conversation.')
      } finally {
        setThreadLoading(false)
      }
    },
    [pendingRequestCount],
  )

  useEffect(() => {
    let active = true
    loadConversations().then(({ chats, incoming, outgoing }) => {
      if (!active) return
      if (!targetUserParam) {
        if (chats.length > 0 && !activeConversationId) {
          openConversation(chats[0].id, { openMobile: false })
        } else if (chats.length === 0 && incoming.length > 0 && !activeConversationId) {
          setActiveTab('requests')
          openConversation(incoming[0].id, { openMobile: false })
        }
        return
      }

      if (handledTargetUserRef.current === targetUserParam) return
      handledTargetUserRef.current = targetUserParam

      const existingAccepted = chats.find(
        (c) => c.otherParticipant?.id === targetUserParam,
      )
      if (existingAccepted) {
        setActiveTab('chats')
        openConversation(existingAccepted.id, { openMobile: true })
        const nextParams = new URLSearchParams(searchParams)
        nextParams.delete('user')
        setSearchParams(nextParams, { replace: true })
        return
      }

      const existingRequest = [...incoming, ...outgoing].find(
        (c) => c.otherParticipant?.id === targetUserParam,
      )
      if (existingRequest) {
        setActiveTab('requests')
        openConversation(existingRequest.id, { openMobile: true })
        const nextParams = new URLSearchParams(searchParams)
        nextParams.delete('user')
        setSearchParams(nextParams, { replace: true })
        return
      }

      // Brand-new recipient: look up public profile and open chat request modal
      ;(async () => {
        try {
          const profile = await getPublicProfile(targetUserParam)
          if (!active) return
          if (profile?.allowPrivateMessages === false) {
            setThreadError('This member has paused private messages.')
            setMobileShowThread(true)
          } else if (profile?.id) {
            setSelectedRecipient(profile)
            setIntroMessage('')
            setComposeError(null)
            setComposeOpen(true)
          }
        } catch (err) {
          if (!active) return
          setThreadError(err?.message || 'Unable to find that member.')
          setMobileShowThread(true)
        } finally {
          if (active) {
            const nextParams = new URLSearchParams(searchParams)
            nextParams.delete('user')
            setSearchParams(nextParams, { replace: true })
          }
        }
      })()
    })
    return () => {
      active = false
    }
    // Initial load & target user resolution
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (messagesEndRef.current && typeof messagesEndRef.current.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages.length, activeConversationId])

  // Load followers, following & community members when New Message modal opens
  useEffect(() => {
    if (!composeOpen || !user?.id || selectedRecipient) return
    let active = true
    setComposeError(null)
    setRecipientsLoading(true)

    Promise.all([
      getFollowing(user.id, { page: 1, limit: 20 }).catch(() => ({ following: [] })),
      getFollowers(user.id, { page: 1, limit: 20 }).catch(() => ({ followers: [] })),
      searchMessageRecipients('', 15).catch(() => []),
    ]).then(([followingRes, followersRes, communityUsers]) => {
      if (!active) return
      const seen = new Set()
      const merged = []
      const addUser = (u) => {
        if (!u?.id || u.id === user.id || u.username === 'tafera' || seen.has(u.id)) {
          return
        }
        seen.add(u.id)
        merged.push(u)
      }
      ;(followingRes?.following || []).forEach((row) => addUser(row.user || row))
      ;(followersRes?.followers || []).forEach((row) => addUser(row.user || row))
      ;(communityUsers || []).forEach((u) => addUser(u))
      setConnectionRecipients(merged)
      setRecipientResults(merged)
      setRecipientsLoading(false)
    })

    return () => {
      active = false
    }
  }, [composeOpen, user?.id, selectedRecipient])

  useEffect(() => {
    if (!composeOpen || selectedRecipient) return
    const trimmed = recipientQuery.trim()
    if (!trimmed) {
      setRecipientResults(connectionRecipients)
      return
    }

    let active = true
    const timer = setTimeout(async () => {
      setRecipientsLoading(true)
      try {
        const results = await searchMessageRecipients(trimmed, 15)
        if (active) setRecipientResults(results)
      } catch (err) {
        if (active) setComposeError(err?.message || 'Failed to search members.')
      } finally {
        if (active) setRecipientsLoading(false)
      }
    }, 200)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [composeOpen, recipientQuery, connectionRecipients, selectedRecipient])

  const allConversations = useMemo(
    () => [...conversations, ...incomingRequests, ...outgoingRequests],
    [conversations, incomingRequests, outgoingRequests],
  )

  const selectedSummary = useMemo(
    () =>
      activeConversation ||
      allConversations.find((c) => c.id === activeConversationId) ||
      null,
    [activeConversation, allConversations, activeConversationId],
  )

  const closeComposeModal = () => {
    setComposeOpen(false)
    setSelectedRecipient(null)
    setIntroMessage('')
    setRecipientQuery('')
    setComposeError(null)
  }

  const handleChooseRecipient = (recipient) => {
    if (!recipient?.id || recipient.allowPrivateMessages === false) return

    // If a thread with this recipient already exists, jump directly to it
    const existingChat = conversations.find(
      (c) => c.otherParticipant?.id === recipient.id,
    )
    if (existingChat) {
      closeComposeModal()
      setActiveTab('chats')
      openConversation(existingChat.id, { openMobile: true })
      return
    }
    const existingReq = [...incomingRequests, ...outgoingRequests].find(
      (c) => c.otherParticipant?.id === recipient.id,
    )
    if (existingReq) {
      closeComposeModal()
      setActiveTab('requests')
      openConversation(existingReq.id, { openMobile: true })
      return
    }

    setSelectedRecipient(recipient)
    setIntroMessage('')
    setComposeError(null)
  }

  const handleSubmitChatRequest = async (event) => {
    event.preventDefault()
    if (!selectedRecipient?.id || sendingRequest) return
    const body = introMessage.trim()
    if (!body) {
      setComposeError('Please write an introductory message to send a chat request.')
      return
    }

    setSendingRequest(true)
    setComposeError(null)
    try {
      const data = await startConversation({
        recipientId: selectedRecipient.id,
        body,
      })
      const conv = data?.conversation
      if (conv?.id) {
        if (conv.status === 'pending') {
          setOutgoingRequests((prev) => [
            conv,
            ...prev.filter((item) => item.id !== conv.id),
          ])
          setActiveTab('requests')
        } else {
          setConversations((prev) => [
            conv,
            ...prev.filter((item) => item.id !== conv.id),
          ])
          setActiveTab('chats')
        }
        closeComposeModal()
        await openConversation(conv.id, { openMobile: true })
      }
    } catch (err) {
      setComposeError(
        err?.code === 'VERIFIED_MEMBERS_ONLY'
          ? {
              code: 'VERIFIED_MEMBERS_ONLY',
              message:
                err.message ||
                'This member only accepts messages from identity-verified members.',
            }
          : err?.message || 'Unable to send chat request.',
      )
    } finally {
      setSendingRequest(false)
    }
  }

  const handleAcceptRequest = async () => {
    if (!selectedSummary?.id || respondingAction) return
    setRespondingAction('accept')
    setSendError(null)
    try {
      const data = await acceptChatRequest(selectedSummary.id)
      const acceptedConv = data?.conversation || {
        ...selectedSummary,
        status: 'accepted',
        isIncomingRequest: false,
      }
      setIncomingRequests((prev) => {
        const nextIncoming = prev.filter((item) => item.id !== acceptedConv.id)
        syncBadgeCounts(unreadMessageCount, nextIncoming.length)
        return nextIncoming
      })
      setConversations((prev) => [
        acceptedConv,
        ...prev.filter((item) => item.id !== acceptedConv.id),
      ])
      setActiveConversation(acceptedConv)
      setActiveTab('chats')
    } catch (err) {
      setSendError(err?.message || 'Unable to accept this chat request.')
    } finally {
      setRespondingAction(null)
    }
  }

  const handleDeclineRequest = async () => {
    if (!selectedSummary?.id || respondingAction) return
    setRespondingAction('decline')
    setSendError(null)
    try {
      const data = await declineChatRequest(selectedSummary.id)
      const declinedConv = data?.conversation || {
        ...selectedSummary,
        status: 'declined',
        isIncomingRequest: false,
      }
      setIncomingRequests((prev) => {
        const nextIncoming = prev.filter((item) => item.id !== declinedConv.id)
        syncBadgeCounts(unreadMessageCount, nextIncoming.length)
        return nextIncoming
      })
      setActiveConversation(declinedConv)
    } catch (err) {
      setSendError(err?.message || 'Unable to decline this chat request.')
    } finally {
      setRespondingAction(null)
    }
  }

  const handleSendMessage = async (event) => {
    event.preventDefault()
    const body = draft.trim()
    if (!body || !activeConversationId || sending) return
    if (selectedSummary?.isSystemConversation || selectedSummary?.status !== 'accepted') {
      return
    }

    setSending(true)
    setSendError(null)
    try {
      const data = await sendDirectMessage(activeConversationId, { body })
      setDraft('')
      if (data?.message) {
        setMessages((prev) => [...prev, data.message])
      }
      if (data?.conversation) {
        setActiveConversation(data.conversation)
        setConversations((prev) => {
          const others = prev.filter((c) => c.id !== data.conversation.id)
          return [data.conversation, ...others]
        })
      }
    } catch (err) {
      setSendError(
        err?.code === 'VERIFIED_MEMBERS_ONLY'
          ? {
              code: 'VERIFIED_MEMBERS_ONLY',
              message:
                err.message ||
                'This member only accepts messages from identity-verified members.',
            }
          : err?.message || 'Failed to send message. Please try again.',
      )
    } finally {
      setSending(false)
    }
  }

  const handleComposerKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      handleSendMessage(event)
    }
  }

  const renderErrorAlert = (errorValue) => {
    if (!errorValue) return null
    const isVerifiedOnly =
      typeof errorValue === 'object' && errorValue.code === 'VERIFIED_MEMBERS_ONLY'
    const text = typeof errorValue === 'object' ? errorValue.message : errorValue
    return (
      <div
        role="alert"
        className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-tafera-text"
      >
        <p>{text}</p>
        {isVerifiedOnly && (
          <Link
            to="/settings#verification"
            className="mt-1.5 inline-block text-xs font-semibold text-tafera-primary hover:underline"
          >
            Complete NIN &amp; Selfie verification →
          </Link>
        )}
      </div>
    )
  }

  const renderConversationListItem = (conv, badgeLabel = null) => {
    const other = conv.otherParticipant
    const isSelected = conv.id === activeConversationId
    const hasUnread = Number(conv.unreadCount) > 0
    return (
      <li key={conv.id}>
        <button
          type="button"
          onClick={() => openConversation(conv.id, { openMobile: true })}
          aria-current={isSelected ? 'true' : undefined}
          className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
            isSelected ? 'bg-tafera-surface' : 'hover:bg-tafera-surface/60'
          }`}
        >
          <ParticipantAvatar participant={other} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={`truncate text-sm ${
                    hasUnread
                      ? 'font-bold text-tafera-text'
                      : 'font-semibold text-tafera-text'
                  }`}
                >
                  {other?.fullName || 'Tafera Member'}
                </span>
                {other?.isOfficialSystem ? (
                  <OfficialBadge />
                ) : (
                  <VerifiedBadges user={other} size="sm" />
                )}
              </div>
              <span className="shrink-0 text-[11px] text-tafera-text-muted">
                {formatTimestamp(conv.lastMessageAt)}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <p
                className={`truncate text-xs ${
                  hasUnread
                    ? 'font-medium text-tafera-text'
                    : 'text-tafera-text-muted'
                }`}
              >
                {conv.lastMessagePreview || 'Chat request'}
              </p>
              {badgeLabel ? (
                <span className="shrink-0 rounded-full border border-tafera-border bg-tafera-card px-2 py-0.5 text-[10px] font-semibold text-tafera-text-muted">
                  {badgeLabel}
                </span>
              ) : hasUnread ? (
                <span
                  className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-tafera-accent px-1.5 py-0.5 text-[10px] font-bold text-tafera-on-accent"
                  aria-label={`${conv.unreadCount} unread in thread`}
                >
                  {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                </span>
              ) : null}
            </div>
          </div>
        </button>
      </li>
    )
  }

  const isSystemThread = Boolean(selectedSummary?.isSystemConversation)
  const isIncomingPending =
    !isSystemThread &&
    selectedSummary?.status === 'pending' &&
    Boolean(selectedSummary?.isIncomingRequest)
  const isOutgoingPending =
    !isSystemThread &&
    selectedSummary?.status === 'pending' &&
    Boolean(selectedSummary?.isOutgoingRequest)
  const isDeclinedThread = !isSystemThread && selectedSummary?.status === 'declined'
  const isRecipientPaused =
    !isSystemThread &&
    selectedSummary?.status === 'accepted' &&
    selectedSummary?.recipientAcceptsPrivateMessages === false

  const totalRequestsCount = incomingRequests.length + outgoingRequests.length

  return (
    <section className="bg-tafera-bg py-2 sm:py-4">
      <div className="app-container">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-heading text-2xl font-bold text-tafera-text sm:text-3xl">
                Inbox
              </h1>
              {totalUnreadCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-tafera-accent px-2.5 py-0.5 text-xs font-bold text-tafera-on-accent">
                  {totalUnreadCount} unread
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-tafera-text-muted">
              Private direct messages, chat requests, and official Tafera updates.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              setSelectedRecipient(null)
              setIntroMessage('')
              setComposeError(null)
              setComposeOpen(true)
            }}
          >
            New Message
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border border-tafera-border bg-tafera-card shadow-soft md:grid md:min-h-[560px] md:grid-cols-[320px_minmax(0,1fr)]">
          {/* Left Pane: Chats | Requests */}
          <aside
            aria-label="Conversations"
            className={`flex flex-col border-tafera-border md:border-r ${
              mobileShowThread ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div
              role="tablist"
              aria-label="Inbox sections"
              className="grid grid-cols-2 border-b border-tafera-border bg-tafera-surface/60 p-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'chats'}
                onClick={() => setActiveTab('chats')}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'chats'
                    ? 'bg-tafera-card text-tafera-primary shadow-soft'
                    : 'text-tafera-text-muted hover:text-tafera-text'
                }`}
              >
                <span>Chats</span>
                {unreadMessageCount > 0 && (
                  <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-tafera-accent px-1.5 py-0.5 text-[10px] font-bold text-tafera-on-accent">
                    {unreadMessageCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'requests'}
                onClick={() => setActiveTab('requests')}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'requests'
                    ? 'bg-tafera-card text-tafera-primary shadow-soft'
                    : 'text-tafera-text-muted hover:text-tafera-text'
                }`}
              >
                <span>Requests</span>
                {pendingRequestCount > 0 && (
                  <span
                    aria-label={`${pendingRequestCount} pending chat requests`}
                    className="inline-flex min-w-4 items-center justify-center rounded-full bg-tafera-accent px-1.5 py-0.5 text-[10px] font-bold text-tafera-on-accent"
                  >
                    {pendingRequestCount}
                  </span>
                )}
              </button>
            </div>

            {listLoading ? (
              <div className="space-y-3 p-4">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-16 animate-pulse rounded-lg border border-tafera-border bg-tafera-surface"
                  />
                ))}
              </div>
            ) : listError ? (
              <div className="p-4">
                {renderErrorAlert(listError)}
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 w-full"
                  onClick={() => loadConversations()}
                >
                  Retry
                </Button>
              </div>
            ) : activeTab === 'chats' ? (
              conversations.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                  <p className="font-heading text-base font-semibold text-tafera-text">
                    No active chats yet
                  </p>
                  <p className="mt-1 text-sm text-tafera-text-muted">
                    Send a chat request to connect with travelers and tour guides across Nigeria.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4"
                    onClick={() => setComposeOpen(true)}
                  >
                    Start a conversation
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-tafera-border overflow-y-auto">
                  {conversations.map((conv) => renderConversationListItem(conv))}
                </ul>
              )
            ) : totalRequestsCount === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                <p className="font-heading text-base font-semibold text-tafera-text">
                  No pending requests
                </p>
                <p className="mt-1 text-sm text-tafera-text-muted">
                  New chat requests from travelers will appear here for you to accept or decline.
                </p>
              </div>
            ) : (
              <div className="overflow-y-auto">
                {incomingRequests.length > 0 && (
                  <div>
                    <p className="border-b border-tafera-border bg-tafera-surface/40 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-tafera-text-muted">
                      Incoming ({incomingRequests.length})
                    </p>
                    <ul className="divide-y divide-tafera-border">
                      {incomingRequests.map((conv) =>
                        renderConversationListItem(conv, 'New'),
                      )}
                    </ul>
                  </div>
                )}
                {outgoingRequests.length > 0 && (
                  <div>
                    <p className="border-b border-tafera-border bg-tafera-surface/40 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-tafera-text-muted">
                      Sent ({outgoingRequests.length})
                    </p>
                    <ul className="divide-y divide-tafera-border">
                      {outgoingRequests.map((conv) =>
                        renderConversationListItem(conv, 'Pending'),
                      )}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </aside>

          {/* Right Pane: Active Thread */}
          <div
            className={`flex min-h-[480px] flex-col ${
              mobileShowThread ? 'flex' : 'hidden md:flex'
            }`}
          >
            {selectedSummary ? (
              <>
                <div className="flex items-center justify-between gap-3 border-b border-tafera-border bg-tafera-surface/60 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      className="inline-flex items-center rounded-md border border-tafera-border bg-tafera-card px-2.5 py-1.5 text-xs font-semibold text-tafera-text hover:bg-tafera-surface md:hidden"
                    >
                      ← Back
                    </button>
                    <ParticipantAvatar
                      participant={selectedSummary.otherParticipant}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {selectedSummary.otherParticipant?.isOfficialSystem ? (
                          <>
                            <span className="truncate font-heading text-sm font-bold text-tafera-text">
                              {selectedSummary.otherParticipant.fullName || 'Tafera Team'}
                            </span>
                            <OfficialBadge />
                          </>
                        ) : (
                          <>
                            <Link
                              to={`/users/${selectedSummary.otherParticipant?.id}`}
                              className="truncate font-heading text-sm font-bold text-tafera-text hover:text-tafera-primary hover:underline"
                            >
                              {selectedSummary.otherParticipant?.fullName || 'Tafera Member'}
                            </Link>
                            <VerifiedBadges
                              user={selectedSummary.otherParticipant}
                              size="sm"
                            />
                          </>
                        )}
                      </div>
                      {selectedSummary.otherParticipant?.username && (
                        <p className="truncate text-xs text-tafera-text-muted">
                          @{selectedSummary.otherParticipant.username}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
                  {threadLoading ? (
                    <div className="space-y-3">
                      <div className="h-20 w-3/4 animate-pulse rounded-xl bg-tafera-surface" />
                      <div className="ml-auto h-14 w-2/3 animate-pulse rounded-xl bg-tafera-surface" />
                    </div>
                  ) : threadError ? (
                    renderErrorAlert(threadError)
                  ) : messages.length === 0 ? (
                    <div className="py-12 text-center text-sm text-tafera-text-muted">
                      No messages in this thread yet.
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isOwn = Boolean(msg.isOwnMessage)
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:max-w-[75%] ${
                              isOwn
                                ? 'bg-tafera-primary text-white'
                                : 'border border-tafera-border bg-tafera-surface text-tafera-text'
                            }`}
                          >
                            <p className="whitespace-pre-line break-words">
                              {msg.body}
                            </p>
                          </div>
                          <span className="mt-1 px-1 text-[11px] text-tafera-text-muted">
                            {formatMessageTime(msg.createdAt)}
                          </span>
                        </div>
                      )
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <div className="border-t border-tafera-border bg-tafera-surface/40 p-4">
                  {sendError && <div className="mb-3">{renderErrorAlert(sendError)}</div>}

                  {isSystemThread ? (
                    <div
                      data-testid="system-readonly-notice"
                      className="rounded-lg border border-tafera-border bg-tafera-card px-4 py-3 text-sm text-tafera-text-muted"
                    >
                      This is an official read-only announcement thread from the Tafera Team.
                      Need help or want to manage your preferences? Visit{' '}
                      <Link
                        to="/settings"
                        className="font-semibold text-tafera-primary hover:underline"
                      >
                        Settings
                      </Link>
                      .
                    </div>
                  ) : isIncomingPending ? (
                    <div
                      data-testid="incoming-request-actions"
                      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-tafera-border bg-tafera-card px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-tafera-text">
                          Chat request from {selectedSummary.otherParticipant?.fullName || 'this member'}
                        </p>
                        <p className="text-xs text-tafera-text-muted">
                          Accept to reply and move this conversation to Chats, or decline to ignore.
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={Boolean(respondingAction)}
                          onClick={handleDeclineRequest}
                        >
                          {respondingAction === 'decline' ? 'Declining...' : 'Decline'}
                        </Button>
                        <Button
                          type="button"
                          variant="primary"
                          disabled={Boolean(respondingAction)}
                          onClick={handleAcceptRequest}
                        >
                          {respondingAction === 'accept' ? 'Accepting...' : 'Accept'}
                        </Button>
                      </div>
                    </div>
                  ) : isOutgoingPending ? (
                    <div
                      data-testid="outgoing-request-notice"
                      className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-tafera-text"
                    >
                      Chat request sent. You’ll be able to send more messages once{' '}
                      <strong>{selectedSummary.otherParticipant?.fullName || 'this member'}</strong>{' '}
                      accepts your request.
                    </div>
                  ) : isDeclinedThread ? (
                    <div
                      data-testid="declined-request-notice"
                      className="rounded-lg border border-tafera-border bg-tafera-card px-4 py-3 text-sm text-tafera-text-muted"
                    >
                      This chat request was declined.
                    </div>
                  ) : isRecipientPaused ? (
                    <div
                      data-testid="recipient-messages-paused"
                      className="rounded-lg border border-tafera-border bg-tafera-card px-4 py-3 text-sm text-tafera-text-muted"
                    >
                      <strong>{selectedSummary.otherParticipant?.fullName || 'This member'}</strong>{' '}
                      has paused private messages. Your existing chat history remains readable.
                    </div>
                  ) : (
                    <form onSubmit={handleSendMessage} className="space-y-2">
                      <div className="flex items-end gap-2">
                        <label htmlFor="inbox-message-input" className="sr-only">
                          Write a message
                        </label>
                        <textarea
                          id="inbox-message-input"
                          rows={2}
                          maxLength={2000}
                          value={draft}
                          onChange={(e) => setDraft(e.target.value)}
                          onKeyDown={handleComposerKeyDown}
                          placeholder={`Message ${selectedSummary.otherParticipant?.fullName || 'this traveler'}...`}
                          className="min-h-[44px] flex-1 resize-none rounded-lg border border-tafera-border bg-tafera-card px-3.5 py-2.5 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary/30"
                        />
                        <Button
                          type="submit"
                          variant="primary"
                          disabled={sending || !draft.trim()}
                        >
                          {sending ? 'Sending...' : 'Send'}
                        </Button>
                      </div>
                    </form>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                {threadError ? (
                  <div className="max-w-md space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setThreadError(null)
                        setMobileShowThread(false)
                      }}
                      className="inline-flex items-center rounded-md border border-tafera-border bg-tafera-card px-3 py-1.5 text-xs font-semibold text-tafera-text hover:bg-tafera-surface md:hidden"
                    >
                      ← Back to Inbox
                    </button>
                    {renderErrorAlert(threadError)}
                  </div>
                ) : (
                  <>
                    <h2 className="font-heading text-lg font-bold text-tafera-text">
                      Select a conversation
                    </h2>
                    <p className="mt-1 max-w-sm text-sm text-tafera-text-muted">
                      Choose a chat from the list, review incoming requests, or start a new private message.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* New Message / Chat Request Modal */}
      {composeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-message-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-tafera-border bg-tafera-card p-5 shadow-card">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="new-message-modal-title"
                className="font-heading text-lg font-bold text-tafera-text"
              >
                {selectedRecipient ? 'Send Chat Request' : 'New Message'}
              </h2>
              <button
                type="button"
                onClick={closeComposeModal}
                aria-label="Close new message dialog"
                className="rounded-md px-2 py-1 text-sm text-tafera-text-muted hover:bg-tafera-surface hover:text-tafera-text"
              >
                ✕
              </button>
            </div>

            {selectedRecipient ? (
              <form onSubmit={handleSubmitChatRequest} className="mt-4 space-y-4">
                <div className="flex items-center justify-between gap-3 rounded-lg border border-tafera-border bg-tafera-surface p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ParticipantAvatar participant={selectedRecipient} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-tafera-text">
                          {selectedRecipient.fullName}
                        </span>
                        <VerifiedBadges user={selectedRecipient} size="sm" />
                      </div>
                      {selectedRecipient.username && (
                        <p className="truncate text-xs text-tafera-text-muted">
                          @{selectedRecipient.username}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRecipient(null)
                      setComposeError(null)
                    }}
                    className="text-xs font-semibold text-tafera-primary hover:underline"
                  >
                    Change
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="chat-request-intro"
                    className="mb-1 block text-sm font-medium text-tafera-text"
                  >
                    Introductory message
                  </label>
                  <textarea
                    id="chat-request-intro"
                    rows={3}
                    maxLength={2000}
                    required
                    value={introMessage}
                    onChange={(e) => setIntroMessage(e.target.value)}
                    placeholder={`Introduce yourself to ${selectedRecipient.fullName}...`}
                    className="w-full rounded-lg border border-tafera-border bg-tafera-surface px-3.5 py-2.5 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary/30"
                  />
                  <p className="mt-1 text-xs text-tafera-text-muted">
                    You can send one introductory message until {selectedRecipient.fullName} accepts your request.
                  </p>
                </div>

                {composeError && <div>{renderErrorAlert(composeError)}</div>}

                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={closeComposeModal}>
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    disabled={sendingRequest || !introMessage.trim()}
                  >
                    {sendingRequest ? 'Sending...' : 'Send Request'}
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <div className="mt-3">
                  <label htmlFor="recipient-search-input" className="sr-only">
                    Search members to message
                  </label>
                  <input
                    id="recipient-search-input"
                    type="search"
                    value={recipientQuery}
                    onChange={(e) => setRecipientQuery(e.target.value)}
                    placeholder="Search by name, @username, or Nigerian city..."
                    className="w-full rounded-lg border border-tafera-border bg-tafera-surface px-3.5 py-2.5 text-sm text-tafera-text placeholder:text-tafera-text-muted focus:border-tafera-primary focus:outline-none focus:ring-2 focus:ring-tafera-primary/30"
                  />
                </div>

                {composeError && <div className="mt-3">{renderErrorAlert(composeError)}</div>}

                <div className="mt-4 max-h-72 overflow-y-auto divide-y divide-tafera-border rounded-lg border border-tafera-border">
                  {recipientsLoading ? (
                    <p className="p-4 text-center text-sm text-tafera-text-muted">
                      Loading travelers...
                    </p>
                  ) : recipientResults.length === 0 ? (
                    <p className="p-4 text-center text-sm text-tafera-text-muted">
                      No matching members found.
                    </p>
                  ) : (
                    recipientResults.map((recipient) => {
                      const paused = recipient.allowPrivateMessages === false
                      return (
                        <button
                          key={recipient.id}
                          type="button"
                          disabled={paused}
                          onClick={() => handleChooseRecipient(recipient)}
                          className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-tafera-surface disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <ParticipantAvatar participant={recipient} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-sm font-semibold text-tafera-text">
                                  {recipient.fullName}
                                </span>
                                <VerifiedBadges user={recipient} size="sm" />
                              </div>
                              <p className="truncate text-xs text-tafera-text-muted">
                                {[
                                  recipient.username ? `@${recipient.username}` : null,
                                  recipient.city || recipient.state,
                                ]
                                  .filter(Boolean)
                                  .join(' · ') || 'Tafera community member'}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 text-xs font-semibold text-tafera-primary">
                            {paused ? 'Messages paused' : 'Message'}
                          </span>
                        </button>
                      )
                    })
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
