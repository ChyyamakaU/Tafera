import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import { getFollowers, getFollowing } from '../services/users'
import {
  fetchConversations,
  fetchConversationMessages,
  startConversation,
  sendDirectMessage,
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

  const [conversations, setConversations] = useState([])
  const [totalUnreadCount, setTotalUnreadCount] = useState(0)
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState(null)

  const [activeConversationId, setActiveConversationId] = useState(null)
  const [mobileShowThread, setMobileShowThread] = useState(false)
  const [activeConversation, setActiveConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [threadLoading, setThreadLoading] = useState(false)
  const [threadError, setThreadError] = useState(null)

  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(null)

  const [composeOpen, setComposeOpen] = useState(false)
  const [recipientQuery, setRecipientQuery] = useState('')
  const [recipientResults, setRecipientResults] = useState([])
  const [connectionRecipients, setConnectionRecipients] = useState([])
  const [recipientsLoading, setRecipientsLoading] = useState(false)
  const [composeError, setComposeError] = useState(null)
  const [startingRecipientId, setStartingRecipientId] = useState(null)

  const messagesEndRef = useRef(null)
  const handledTargetUserRef = useRef(null)

  const loadConversations = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setListLoading(true)
      setListError(null)
    }
    try {
      const data = await fetchConversations()
      const list = data?.conversations || []
      const unread = Number(data?.totalUnreadCount) || 0
      setConversations(list)
      setTotalUnreadCount(unread)
      notifyMessagesUpdated({ unreadCount: unread })
      return list
    } catch (err) {
      if (!silent) {
        setListError(err?.message || 'Unable to load your conversations.')
      }
      return []
    } finally {
      if (!silent) setListLoading(false)
    }
  }, [])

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
        setActiveConversation(data?.conversation || null)
        setMessages(data?.messages || [])

        setConversations((prev) => {
          let nextTotal = 0
          const updated = prev.map((item) => {
            const nextItem =
              item.id === conversationId ? { ...item, unreadCount: 0 } : item
            nextTotal += Number(nextItem.unreadCount) || 0
            return nextItem
          })
          setTotalUnreadCount(nextTotal)
          notifyMessagesUpdated({ unreadCount: nextTotal })
          return updated
        })
      } catch (err) {
        setThreadError(err?.message || 'Unable to load this conversation.')
      } finally {
        setThreadLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    let active = true
    loadConversations().then((list) => {
      if (!active) return
      if (!targetUserParam && list.length > 0 && !activeConversationId) {
        openConversation(list[0].id, { openMobile: false })
      }
    })
    return () => {
      active = false
    }
    // Initial load only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!targetUserParam || handledTargetUserRef.current === targetUserParam) {
      return
    }
    handledTargetUserRef.current = targetUserParam

    let active = true
    ;(async () => {
      setThreadLoading(true)
      setThreadError(null)
      setSendError(null)
      try {
        const data = await startConversation({ recipientId: targetUserParam })
        if (!active) return
        const conv = data?.conversation
        if (conv?.id) {
          setConversations((prev) => {
            const exists = prev.some((c) => c.id === conv.id)
            return exists ? prev : [conv, ...prev]
          })
          await openConversation(conv.id, { openMobile: true })
        }
        const nextParams = new URLSearchParams(searchParams)
        nextParams.delete('user')
        setSearchParams(nextParams, { replace: true })
      } catch (err) {
        if (!active) return
        setThreadError(
          err?.code === 'VERIFIED_MEMBERS_ONLY'
            ? {
                code: 'VERIFIED_MEMBERS_ONLY',
                message:
                  err.message ||
                  'This member only accepts messages from identity-verified members.',
              }
            : err?.message || 'Unable to start conversation with this member.',
        )
        setMobileShowThread(true)
      } finally {
        if (active) setThreadLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [targetUserParam, openConversation, searchParams, setSearchParams])

  useEffect(() => {
    if (messagesEndRef.current && typeof messagesEndRef.current.scrollIntoView === 'function') {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages.length, activeConversationId])

  // Load followers & following when opening New Message modal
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

  const selectedSummary = useMemo(
    () =>
      activeConversation ||
      conversations.find((c) => c.id === activeConversationId) ||
      null,
    [activeConversation, conversations, activeConversationId],
  )

  const handleSelectRecipient = async (recipient) => {
    if (!recipient?.id || startingRecipientId) return
    setStartingRecipientId(recipient.id)
    setComposeError(null)
    try {
      const data = await startConversation({ recipientId: recipient.id })
      const conv = data?.conversation
      if (conv?.id) {
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === conv.id)
          return exists ? prev : [conv, ...prev]
        })
        setComposeOpen(false)
        setRecipientQuery('')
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
          : err?.message || 'Unable to start a conversation with this member.',
      )
    } finally {
      setStartingRecipientId(null)
    }
  }

  const handleSendMessage = async (event) => {
    event.preventDefault()
    const body = draft.trim()
    if (!body || !activeConversationId || sending) return
    if (selectedSummary?.isSystemConversation) return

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
            to="/profile#identity-verification"
            className="mt-1.5 inline-block text-xs font-semibold text-tafera-primary hover:underline"
          >
            Complete NIN &amp; Selfie verification →
          </Link>
        )}
      </div>
    )
  }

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
              Private direct messages with fellow travelers, verified guides, and official Tafera updates.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              setComposeError(null)
              setComposeOpen(true)
            }}
          >
            New Message
          </Button>
        </div>

        <div className="overflow-hidden rounded-xl border border-tafera-border bg-tafera-card shadow-soft md:grid md:min-h-[560px] md:grid-cols-[320px_minmax(0,1fr)]">
          {/* Left Pane: Conversation List */}
          <aside
            aria-label="Conversations"
            className={`flex flex-col border-tafera-border md:border-r ${
              mobileShowThread ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="border-b border-tafera-border bg-tafera-surface/60 px-4 py-3">
              <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-tafera-text-muted">
                Messages ({conversations.length})
              </h2>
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
            ) : conversations.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                <p className="font-heading text-base font-semibold text-tafera-text">
                  No messages yet
                </p>
                <p className="mt-1 text-sm text-tafera-text-muted">
                  Start a conversation with a traveler or tour guide across Nigeria.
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
                {conversations.map((conv) => {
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
                          isSelected
                            ? 'bg-tafera-surface'
                            : 'hover:bg-tafera-surface/60'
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
                              {conv.lastMessagePreview || 'Start the conversation...'}
                            </p>
                            {hasUnread && (
                              <span
                                className="inline-flex min-w-5 shrink-0 items-center justify-center rounded-full bg-tafera-accent px-1.5 py-0.5 text-[10px] font-bold text-tafera-on-accent"
                                aria-label={`${conv.unreadCount} unread in thread`}
                              >
                                {conv.unreadCount > 99 ? '99+' : conv.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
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
                      No messages in this thread yet. Say hello below!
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
                  {selectedSummary.isSystemConversation ? (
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
                  ) : (
                    <form onSubmit={handleSendMessage} className="space-y-2">
                      {sendError && renderErrorAlert(sendError)}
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
                      Choose a message thread from the list or start a new private message with someone in the Tafera community.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* New Message Modal */}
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
                New Message
              </h2>
              <button
                type="button"
                onClick={() => {
                  setComposeOpen(false)
                  setComposeError(null)
                }}
                aria-label="Close new message dialog"
                className="rounded-md px-2 py-1 text-sm text-tafera-text-muted hover:bg-tafera-surface hover:text-tafera-text"
              >
                ✕
              </button>
            </div>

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
                recipientResults.map((recipient) => (
                  <button
                    key={recipient.id}
                    type="button"
                    disabled={startingRecipientId === recipient.id}
                    onClick={() => handleSelectRecipient(recipient)}
                    className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-tafera-surface disabled:opacity-60"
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
                      {startingRecipientId === recipient.id ? 'Opening...' : 'Message'}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
