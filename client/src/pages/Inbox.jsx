import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import OnlineIndicator from '../components/common/OnlineIndicator'
import ReportModal from '../components/safety/ReportModal'
import BlockConfirmModal from '../components/safety/BlockConfirmModal'
import { getFollowers, getFollowing, getPublicProfile } from '../services/users'
import { blockUser } from '../services/safety'
import { getErrorMessage } from '../services/errors'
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
    <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#14362B]">
      Official
    </span>
  )
}

function ParticipantAvatar({ participant, size = 'md', showOnline = true }) {
  const sizeClass = size === 'sm' ? 'h-9 w-9 text-xs' : 'h-11 w-11 text-sm'
  const isOnline =
    showOnline && !participant?.isOfficialSystem && Boolean(participant?.isOnline)

  if (participant?.isOfficialSystem) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-full bg-[#14362B] font-heading font-bold text-[#FAF8F3] ${sizeClass}`}
        aria-hidden="true"
      >
        T
      </span>
    )
  }

  const initial = (participant?.fullName || participant?.username || 'T')
    .slice(0, 1)
    .toUpperCase()

  return (
    <span className="relative inline-flex shrink-0">
      {participant?.profileImage ? (
        <span className={`inline-flex overflow-hidden rounded-full border border-[#E8E4DA] ${sizeClass}`}>
          <img
            src={participant.profileImage}
            alt={participant.fullName || 'Member'}
            className="h-full w-full object-cover"
          />
        </span>
      ) : (
        <span
          className={`inline-flex items-center justify-center overflow-hidden rounded-full border border-[#E8E4DA] bg-[#E1EFE6] font-semibold text-[#14362B] ${sizeClass}`}
          aria-hidden="true"
        >
          {initial}
        </span>
      )}
      <OnlineIndicator isOnline={isOnline} ringClass="ring-white" />
    </span>
  )
}

export default function Inbox() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const targetUserParam = searchParams.get('user')
  const targetConversationParam = searchParams.get('conversation')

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
  const [draftRecipient, setDraftRecipient] = useState(null)
  const [messages, setMessages] = useState([])
  const [threadLoading, setThreadLoading] = useState(false)
  const [threadError, setThreadError] = useState(null)
  const [respondingAction, setRespondingAction] = useState(null)
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const [reportTarget, setReportTarget] = useState(null)
  const [blockTarget, setBlockTarget] = useState(null)
  const [blockBusy, setBlockBusy] = useState(false)
  const [blockError, setBlockError] = useState(null)
  const [blockedUserIds, setBlockedUserIds] = useState({})
  const headerMenuRef = useRef(null)

  useEffect(() => {
    if (!headerMenuOpen) return undefined
    const handleOutside = (event) => {
      if (!headerMenuRef.current?.contains(event.target)) setHeaderMenuOpen(false)
    }
    const handleEsc = (event) => {
      if (event.key === 'Escape') setHeaderMenuOpen(false)
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [headerMenuOpen])

  const handleConfirmBlock = async () => {
    if (!blockTarget?.id || blockBusy) return
    setBlockBusy(true)
    setBlockError(null)
    try {
      await blockUser(blockTarget.id)
      setBlockedUserIds((current) => ({ ...current, [blockTarget.id]: true }))
      setBlockTarget(null)
    } catch (err) {
      setBlockError(getErrorMessage(err))
    } finally {
      setBlockBusy(false)
    }
  }

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(null)

  // New Message recipient picker modal state
  const [composeOpen, setComposeOpen] = useState(false)
  const [recipientQuery, setRecipientQuery] = useState('')
  const [recipientResults, setRecipientResults] = useState([])
  const [connectionRecipients, setConnectionRecipients] = useState([])
  const [recipientsLoading, setRecipientsLoading] = useState(false)
  const [composeError, setComposeError] = useState(null)

  const messagesEndRef = useRef(null)
  const handledTargetUserRef = useRef(null)
  const handledTargetConversationRef = useRef(null)

  const totalUnreadCount = unreadMessageCount + pendingRequestCount

  const clearUserQueryParam = useCallback(() => {
    if (!searchParams.has('user')) return
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('user')
    setSearchParams(nextParams, { replace: true })
  }, [searchParams, setSearchParams])

  const clearConversationQueryParam = useCallback(() => {
    if (!searchParams.has('conversation')) return
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('conversation')
    setSearchParams(nextParams, { replace: true })
  }, [searchParams, setSearchParams])

  const syncBadgeCounts = useCallback((nextUnreadMessages, nextPendingRequests) => {
    setUnreadMessageCount(nextUnreadMessages)
    setPendingRequestCount(nextPendingRequests)
    notifyMessagesUpdated({ unreadCount: nextUnreadMessages + nextPendingRequests })
  }, [])

  const loadConversations = useCallback(
    async ({ silent = false } = {}) => {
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
    },
    [syncBadgeCounts],
  )

  const openDraftChat = useCallback((recipient) => {
    if (!recipient?.id) return
    setDraftRecipient(recipient)
    setActiveConversationId(null)
    setActiveConversation(null)
    setMessages([])
    setDraft('')
    setThreadError(null)
    setSendError(null)
    setMobileShowThread(true)
  }, [])

  const openConversation = useCallback(
    async (conversationId, { openMobile = true } = {}) => {
      if (!conversationId) return
      setDraftRecipient(null)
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
      if (!targetUserParam && targetConversationParam) {
        if (handledTargetConversationRef.current === targetConversationParam) return
        handledTargetConversationRef.current = targetConversationParam

        const matchedChat = chats.find((c) => c.id === targetConversationParam)
        if (matchedChat) {
          setActiveTab('chats')
          openConversation(matchedChat.id, { openMobile: true })
          clearConversationQueryParam()
          return
        }

        const matchedRequest = [...incoming, ...outgoing].find(
          (c) => c.id === targetConversationParam,
        )
        if (matchedRequest) {
          setActiveTab('requests')
          openConversation(matchedRequest.id, { openMobile: true })
          clearConversationQueryParam()
          return
        }

        openConversation(targetConversationParam, { openMobile: true })
        clearConversationQueryParam()
        return
      }

      if (!targetUserParam) {
        if (chats.length > 0 && !activeConversationId && !draftRecipient) {
          openConversation(chats[0].id, { openMobile: false })
        } else if (
          chats.length === 0 &&
          incoming.length > 0 &&
          !activeConversationId &&
          !draftRecipient
        ) {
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
        clearUserQueryParam()
        return
      }

      const existingRequest = [...incoming, ...outgoing].find(
        (c) => c.otherParticipant?.id === targetUserParam,
      )
      if (existingRequest) {
        setActiveTab('requests')
        openConversation(existingRequest.id, { openMobile: true })
        clearUserQueryParam()
        return
      }

      // No existing conversation yet: load public profile and open a Draft Chat Thread
      // (never auto-submit POST /api/messages/conversations on page load).
      setThreadLoading(true)
      setThreadError(null)
      setSendError(null)
      ;(async () => {
        try {
          const profile = await getPublicProfile(targetUserParam)
          if (!active) return
          if (profile?.id) {
            openDraftChat(profile)
          } else {
            setThreadError('This member could not be found.')
            setMobileShowThread(true)
          }
        } catch (err) {
          if (!active) return
          setThreadError(err?.message || 'Unable to load this member profile.')
          setMobileShowThread(true)
        } finally {
          if (active) setThreadLoading(false)
        }
      })()
    })
    return () => {
      active = false
    }
    // Initial load & deep-link resolution
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (messagesEndRef.current && typeof messagesEndRef.current.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages.length, activeConversationId])

  // Load followers, following & community members when New Message modal opens
  useEffect(() => {
    if (!composeOpen || !user?.id) return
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
  }, [composeOpen, user?.id])

  useEffect(() => {
    if (!composeOpen) return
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
  }, [composeOpen, recipientQuery, connectionRecipients])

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
    setRecipientQuery('')
    setComposeError(null)
  }

  const handleChooseRecipient = (recipient) => {
    if (!recipient?.id) return
    closeComposeModal()

    const existingChat = conversations.find(
      (c) => c.otherParticipant?.id === recipient.id,
    )
    if (existingChat) {
      setActiveTab('chats')
      openConversation(existingChat.id, { openMobile: true })
      clearUserQueryParam()
      return
    }

    const existingReq = [...incomingRequests, ...outgoingRequests].find(
      (c) => c.otherParticipant?.id === recipient.id,
    )
    if (existingReq) {
      setActiveTab('requests')
      openConversation(existingReq.id, { openMobile: true })
      clearUserQueryParam()
      return
    }

    openDraftChat(recipient)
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
    if (!body || sending) return

    // Draft chat mode: create the pending conversation + first intro message
    if (!selectedSummary && draftRecipient) {
      if (draftRecipient.allowPrivateMessages === false) return
      setSending(true)
      setSendError(null)
      try {
        const data = await startConversation({
          recipientId: draftRecipient.id,
          body,
        })
        const conv = data?.conversation
        setDraft('')
        clearUserQueryParam()
        if (conv?.id) {
          setDraftRecipient(null)
          setActiveConversationId(conv.id)
          setActiveConversation(conv)
          setMessages(data?.message ? [data.message] : [])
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
            : err?.message || 'Failed to send chat request. Please try again.',
        )
      } finally {
        setSending(false)
      }
      return
    }

    if (!activeConversationId) return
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
        className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
      >
        <p>{text}</p>
        {isVerifiedOnly && (
          <Link
            to="/settings#verification"
            className="mt-1.5 inline-block text-xs font-semibold text-[#14362B] hover:underline"
          >
            Complete NIN &amp; Selfie verification →
          </Link>
        )}
      </div>
    )
  }

  const renderConversationListItem = (conv, badgeLabel = null) => {
    const other = conv.otherParticipant
    const isSelected = conv.id === activeConversationId && !draftRecipient
    const hasUnread = Number(conv.unreadCount) > 0
    return (
      <li key={conv.id}>
        <button
          type="button"
          onClick={() => openConversation(conv.id, { openMobile: true })}
          aria-current={isSelected ? 'true' : undefined}
          className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
            isSelected ? 'bg-[#E1EFE6]/55' : 'hover:bg-[#FAF8F3]'
          }`}
        >
          <ParticipantAvatar participant={other} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className={`truncate text-sm ${
                    hasUnread
                      ? 'font-bold text-[#14362B]'
                      : 'font-semibold text-[#14362B]'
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
              <span className="shrink-0 text-[11px] text-[#4A5550]">
                {formatTimestamp(conv.lastMessageAt)}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <p
                className={`truncate text-xs ${
                  hasUnread
                    ? 'font-medium text-[#14362B]'
                    : 'text-[#4A5550]'
                }`}
              >
                {conv.lastMessagePreview || 'Chat request'}
              </p>
              {badgeLabel ? (
                <span className="shrink-0 rounded-full bg-[#FDF3DC] px-2 py-0.5 text-[10px] font-semibold text-[#8A5A00]">
                  {badgeLabel}
                </span>
              ) : hasUnread ? (
                <span
                  className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-[#F26744] px-1.5 py-0.5 text-[10px] font-bold text-white"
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

  const isDraftMode = !selectedSummary && Boolean(draftRecipient)
  const headerParticipant = isDraftMode
    ? draftRecipient
    : selectedSummary?.otherParticipant

  const isSystemThread = Boolean(selectedSummary?.isSystemConversation)
  const isBlockedThread = Boolean(
    selectedSummary?.isBlocked ||
      activeConversation?.isBlocked ||
      (headerParticipant?.id && blockedUserIds[headerParticipant.id]),
  )
  const isIncomingPending =
    !isSystemThread &&
    selectedSummary?.status === 'pending' &&
    Boolean(selectedSummary?.isIncomingRequest)
  const isOutgoingPending =
    !isSystemThread &&
    selectedSummary?.status === 'pending' &&
    Boolean(selectedSummary?.isOutgoingRequest)
  const isDeclinedThread = !isSystemThread && selectedSummary?.status === 'declined'
  const isRecipientPaused = isDraftMode
    ? draftRecipient?.allowPrivateMessages === false
    : !isSystemThread &&
      selectedSummary?.status === 'accepted' &&
      selectedSummary?.recipientAcceptsPrivateMessages === false

  const totalRequestsCount = incomingRequests.length + outgoingRequests.length

  return (
    <section className="bg-[#FAF8F3] py-6 sm:py-10">
      <div className="app-container">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="font-heading text-2xl font-bold text-[#14362B] sm:text-3xl">
                Inbox
              </h1>
              {totalUnreadCount > 0 && (
                <span className="inline-flex items-center rounded-full bg-[#F26744] px-2.5 py-0.5 text-xs font-bold text-white">
                  {totalUnreadCount} unread
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#4A5550]">
              Private direct messages, chat requests, and official Tafera updates.
            </p>
          </div>
          <Button
            type="button"
            variant="accent"
            className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
            onClick={() => {
              setComposeError(null)
              setComposeOpen(true)
            }}
          >
            New Message
          </Button>
        </div>

        <div className="overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm md:grid md:min-h-[560px] md:grid-cols-[320px_minmax(0,1fr)]">
          {/* Left Pane: Chats | Requests */}
          <aside
            aria-label="Conversations"
            className={`flex flex-col border-[#E8E4DA] md:border-r ${
              mobileShowThread ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div
              role="tablist"
              aria-label="Inbox sections"
              className="grid grid-cols-2 gap-1 border-b border-[#E8E4DA] bg-[#FAF8F3] p-2"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'chats'}
                onClick={() => setActiveTab('chats')}
                className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'chats'
                    ? 'bg-[#E1EFE6] text-[#14362B]'
                    : 'text-[#4A5550] hover:text-[#14362B]'
                }`}
              >
                <span>Chats</span>
                {unreadMessageCount > 0 && (
                  <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-[#F26744] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unreadMessageCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'requests'}
                onClick={() => setActiveTab('requests')}
                className={`flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold transition-colors ${
                  activeTab === 'requests'
                    ? 'bg-[#E1EFE6] text-[#14362B]'
                    : 'text-[#4A5550] hover:text-[#14362B]'
                }`}
              >
                <span>Requests</span>
                {pendingRequestCount > 0 && (
                  <span
                    aria-label={`${pendingRequestCount} pending chat requests`}
                    className="inline-flex min-w-4 items-center justify-center rounded-full bg-[#F26744] px-1.5 py-0.5 text-[10px] font-bold text-white"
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
                    className="h-16 animate-pulse rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]"
                  />
                ))}
              </div>
            ) : listError ? (
              <div className="p-4">
                {renderErrorAlert(listError)}
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 w-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  onClick={() => loadConversations()}
                >
                  Retry
                </Button>
              </div>
            ) : activeTab === 'chats' ? (
              conversations.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                  <p className="font-heading text-base font-semibold text-[#14362B]">
                    No active chats yet
                  </p>
                  <p className="mt-1 text-sm text-[#4A5550]">
                    Send a message to start a chat request with travelers and tour guides across Nigeria.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-4 border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                    onClick={() => setComposeOpen(true)}
                  >
                    Start a conversation
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-[#E8E4DA] overflow-y-auto">
                  {conversations.map((conv) => renderConversationListItem(conv))}
                </ul>
              )
            ) : totalRequestsCount === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                <p className="font-heading text-base font-semibold text-[#14362B]">
                  No pending requests
                </p>
                <p className="mt-1 text-sm text-[#4A5550]">
                  New chat requests from travelers will appear here for you to accept or decline.
                </p>
              </div>
            ) : (
              <div className="overflow-y-auto">
                {incomingRequests.length > 0 && (
                  <div>
                    <p className="border-b border-[#E8E4DA] bg-[#FAF8F3] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4A5550]">
                      Incoming ({incomingRequests.length})
                    </p>
                    <ul className="divide-y divide-[#E8E4DA]">
                      {incomingRequests.map((conv) =>
                        renderConversationListItem(conv, 'New'),
                      )}
                    </ul>
                  </div>
                )}
                {outgoingRequests.length > 0 && (
                  <div>
                    <p className="border-b border-[#E8E4DA] bg-[#FAF8F3] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4A5550]">
                      Sent ({outgoingRequests.length})
                    </p>
                    <ul className="divide-y divide-[#E8E4DA]">
                      {outgoingRequests.map((conv) =>
                        renderConversationListItem(conv, 'Pending'),
                      )}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </aside>

          {/* Right Pane: Active Thread or Draft Chat Thread */}
          <div
            className={`flex min-h-[480px] flex-col ${
              mobileShowThread ? 'flex' : 'hidden md:flex'
            }`}
          >
            {selectedSummary || isDraftMode ? (
              <>
                <div className="flex items-center justify-between gap-3 border-b border-[#E8E4DA] bg-[#FAF8F3] px-4 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setMobileShowThread(false)}
                      className="inline-flex items-center rounded-full border border-[#E8E4DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white md:hidden"
                    >
                      ← Back
                    </button>
                    <ParticipantAvatar participant={headerParticipant} size="sm" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {headerParticipant?.isOfficialSystem ? (
                          <>
                            <span className="truncate font-heading text-sm font-bold text-[#14362B]">
                              {headerParticipant.fullName || 'Tafera Team'}
                            </span>
                            <OfficialBadge />
                          </>
                        ) : (
                          <>
                            <Link
                              to={`/users/${headerParticipant?.id}`}
                              className="truncate font-heading text-sm font-bold text-[#14362B] hover:text-[#F26744] hover:underline"
                            >
                              {headerParticipant?.fullName || 'Tafera Member'}
                            </Link>
                            <VerifiedBadges user={headerParticipant} size="sm" />
                          </>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5550]">
                        {headerParticipant?.username && (
                          <span className="truncate">@{headerParticipant.username}</span>
                        )}
                        {!headerParticipant?.isOfficialSystem && headerParticipant?.isOnline && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E1EFE6] px-2 py-0.5 text-[11px] font-semibold text-[#14362B]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#14362B]" aria-hidden="true" />
                            Active now
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {!isSystemThread && headerParticipant?.id && !headerParticipant?.isOfficialSystem && (
                    <div ref={headerMenuRef} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => setHeaderMenuOpen((prev) => !prev)}
                        aria-label="Conversation options"
                        aria-haspopup="menu"
                        aria-expanded={headerMenuOpen}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#4A5550] transition-colors hover:bg-white hover:text-[#14362B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20"
                      >
                        <span aria-hidden="true" className="text-sm font-bold leading-none tracking-widest">•••</span>
                      </button>
                      {headerMenuOpen && (
                        <div
                          role="menu"
                          className="absolute right-0 top-full z-30 mt-1 w-44 rounded-2xl border border-[#E8E4DA] bg-white py-1.5 shadow-sm"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setHeaderMenuOpen(false)
                              setReportTarget(headerParticipant)
                            }}
                            className="block w-full px-4 py-2 text-left text-xs font-medium text-[#14362B] transition-colors hover:bg-[#FAF8F3]"
                          >
                            Report user
                          </button>
                          {!isBlockedThread && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setHeaderMenuOpen(false)
                                setBlockError(null)
                                setBlockTarget(headerParticipant)
                              }}
                              className="block w-full px-4 py-2 text-left text-xs font-medium text-[#B83B1D] transition-colors hover:bg-[#FDECE8]"
                            >
                              Block user
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6">
                  {threadLoading ? (
                    <div className="space-y-3">
                      <div className="h-20 w-3/4 animate-pulse rounded-2xl bg-[#FAF8F3]" />
                      <div className="ml-auto h-14 w-2/3 animate-pulse rounded-2xl bg-[#FAF8F3]" />
                    </div>
                  ) : threadError ? (
                    renderErrorAlert(threadError)
                  ) : isDraftMode ? (
                    <div
                      data-testid="draft-chat-notice"
                      className="flex h-full flex-col items-center justify-center py-12 text-center"
                    >
                      <ParticipantAvatar participant={draftRecipient} />
                      <p className="mt-3 font-heading text-base font-bold text-[#14362B]">
                        {draftRecipient.fullName}
                      </p>
                      <p className="mt-1 max-w-sm text-sm text-[#4A5550]">
                        Send a message to start a chat request with{' '}
                        <strong className="text-[#14362B]">{draftRecipient.fullName}</strong>. Once they accept, the
                        conversation moves to your Chats.
                      </p>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-12 text-center text-sm text-[#4A5550]">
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
                                ? 'bg-[#14362B] text-white'
                                : 'border border-[#E8E4DA] bg-[#FAF8F3] text-[#14362B]'
                            }`}
                          >
                            <p className="whitespace-pre-line break-words">
                              {msg.body}
                            </p>
                          </div>
                          <span className="mt-1 px-1 text-[11px] text-[#4A5550]">
                            {formatMessageTime(msg.createdAt)}
                          </span>
                        </div>
                      )
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <div className="border-t border-[#E8E4DA] bg-[#FAF8F3] p-4">
                  {sendError && <div className="mb-3">{renderErrorAlert(sendError)}</div>}

                  {isSystemThread ? (
                    <div
                      data-testid="system-readonly-notice"
                      className="rounded-2xl border border-[#E8E4DA] bg-white px-4 py-3 text-sm text-[#4A5550]"
                    >
                      This is an official read-only announcement thread from the Tafera Team.
                      Need help or want to manage your preferences? Visit{' '}
                      <Link
                        to="/settings"
                        className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                      >
                        Settings
                      </Link>
                      .
                    </div>
                  ) : isBlockedThread ? (
                    <div
                      data-testid="blocked-thread-notice"
                      className="rounded-2xl border border-[#E8E4DA] bg-white px-4 py-3 text-sm text-[#4A5550]"
                    >
                      Messaging is disabled because this user is blocked. Manage blocked accounts in{' '}
                      <Link
                        to="/settings#privacy"
                        className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                      >
                        Settings → Privacy &amp; Safety
                      </Link>
                      .
                    </div>
                  ) : isIncomingPending ? (
                    <div
                      data-testid="incoming-request-actions"
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-white px-4 py-3.5 shadow-sm"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#14362B]">
                          Chat request from {headerParticipant?.fullName || 'this member'}
                        </p>
                        <p className="text-xs text-[#4A5550]">
                          Accept to reply and move this conversation to Chats, or decline to ignore.
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          disabled={Boolean(respondingAction)}
                          className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                          onClick={handleDeclineRequest}
                        >
                          {respondingAction === 'decline' ? 'Declining...' : 'Decline'}
                        </Button>
                        <Button
                          type="button"
                          variant="accent"
                          disabled={Boolean(respondingAction)}
                          className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
                          onClick={handleAcceptRequest}
                        >
                          {respondingAction === 'accept' ? 'Accepting...' : 'Accept'}
                        </Button>
                      </div>
                    </div>
                  ) : isOutgoingPending ? (
                    <div
                      data-testid="outgoing-request-notice"
                      className="rounded-2xl border border-[#8A5A00]/20 bg-[#FDF3DC] px-4 py-3 text-sm text-[#8A5A00]"
                    >
                      Chat request sent. You’ll be able to send more messages once{' '}
                      <strong className="text-[#14362B]">{headerParticipant?.fullName || 'this member'}</strong>{' '}
                      accepts your request.
                    </div>
                  ) : isDeclinedThread ? (
                    <div
                      data-testid="declined-request-notice"
                      className="rounded-2xl border border-[#E8E4DA] bg-white px-4 py-3 text-sm text-[#4A5550]"
                    >
                      This chat request was declined.
                    </div>
                  ) : isRecipientPaused ? (
                    <div
                      data-testid="recipient-messages-paused"
                      className="rounded-2xl border border-[#E8E4DA] bg-white px-4 py-3 text-sm text-[#4A5550]"
                    >
                      This member has paused private messages.
                      {!isDraftMode && ' Your existing chat history remains readable.'}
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
                          placeholder={
                            isDraftMode
                              ? `Write a message to ${headerParticipant?.fullName || 'this traveler'}...`
                              : `Message ${headerParticipant?.fullName || 'this traveler'}...`
                          }
                          className="min-h-[44px] flex-1 resize-none rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
                        />
                        <Button
                          type="submit"
                          variant="accent"
                          className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]"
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
                {threadLoading ? (
                  <div className="h-20 w-64 animate-pulse rounded-2xl bg-[#FAF8F3]" />
                ) : threadError ? (
                  <div className="max-w-md space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setThreadError(null)
                        setMobileShowThread(false)
                      }}
                      className="inline-flex items-center rounded-full border border-[#E8E4DA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white md:hidden"
                    >
                      ← Back to Inbox
                    </button>
                    {renderErrorAlert(threadError)}
                  </div>
                ) : (
                  <>
                    <h2 className="font-heading text-lg font-bold text-[#14362B]">
                      Select a conversation
                    </h2>
                    <p className="mt-1 max-w-sm text-sm text-[#4A5550]">
                      Choose a chat from the list, review incoming requests, or start a new private message.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* New Message Recipient Picker Modal */}
      {composeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/40 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-message-modal-title"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="new-message-modal-title"
                className="font-heading text-xl font-bold text-[#14362B]"
              >
                New Message
              </h2>
              <button
                type="button"
                onClick={closeComposeModal}
                aria-label="Close new message dialog"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-sm text-[#4A5550] hover:bg-[#FAF8F3] hover:text-[#14362B]"
              >
                ✕
              </button>
            </div>

            <div className="mt-4">
              <label htmlFor="recipient-search-input" className="sr-only">
                Search members to message
              </label>
              <input
                id="recipient-search-input"
                type="search"
                value={recipientQuery}
                onChange={(e) => setRecipientQuery(e.target.value)}
                placeholder="Search by name, @username, or Nigerian city..."
                className="w-full rounded-xl border border-[#E8E4DA] bg-white px-3.5 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
              />
            </div>

            {composeError && <div className="mt-3">{renderErrorAlert(composeError)}</div>}

            <div className="mt-4 max-h-72 overflow-y-auto divide-y divide-[#E8E4DA] rounded-2xl border border-[#E8E4DA]">
              {recipientsLoading ? (
                <p className="p-4 text-center text-sm text-[#4A5550]">
                  Loading travelers...
                </p>
              ) : recipientResults.length === 0 ? (
                <p className="p-4 text-center text-sm text-[#4A5550]">
                  No matching members found.
                </p>
              ) : (
                recipientResults.map((recipient) => {
                  const paused = recipient.allowPrivateMessages === false
                  return (
                    <button
                      key={recipient.id}
                      type="button"
                      onClick={() => handleChooseRecipient(recipient)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#FAF8F3]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ParticipantAvatar participant={recipient} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-[#14362B]">
                              {recipient.fullName}
                            </span>
                            <VerifiedBadges user={recipient} size="sm" />
                          </div>
                          <p className="truncate text-xs text-[#4A5550]">
                            {[
                              recipient.username ? `@${recipient.username}` : null,
                              recipient.city || recipient.state,
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Tafera community member'}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 rounded-full bg-[#E1EFE6] px-3 py-1 text-xs font-semibold text-[#14362B]">
                        {paused ? 'Messages paused' : 'Message'}
                      </span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}

      <ReportModal
        isOpen={Boolean(reportTarget)}
        targetType="user"
        targetId={reportTarget?.id}
        targetLabel={reportTarget?.fullName || 'user'}
        targetUserId={reportTarget?.id || null}
        targetUserName={reportTarget?.fullName || 'this user'}
        onClose={() => setReportTarget(null)}
        onUserBlocked={(blockedId) =>
          setBlockedUserIds((current) => ({ ...current, [blockedId]: true }))
        }
      />

      <BlockConfirmModal
        isOpen={Boolean(blockTarget)}
        userName={blockTarget?.fullName || 'this user'}
        busy={blockBusy}
        error={blockError}
        onConfirm={handleConfirmBlock}
        onCancel={() => {
          setBlockTarget(null)
          setBlockError(null)
        }}
      />
    </section>
  )
}
