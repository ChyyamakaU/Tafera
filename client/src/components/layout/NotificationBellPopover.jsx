import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { VerifiedBadges } from '../common/VerifiedBadge'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notifications'

export function getNotificationTarget(item) {
  if (!item) return '/notifications'
  const isPostComment = item.type === 'post_comment' || item.type === 'comment'
  const isPostLike = item.type === 'post_like' || item.type === 'like'

  if ((item.referenceType === 'post' || isPostComment || isPostLike) && item.referenceId) {
    const postId = encodeURIComponent(item.referenceId)
    return isPostComment
      ? `/feed?post=${postId}&openComments=1`
      : `/feed?post=${postId}`
  }
  if (item.referenceType === 'trip' && item.referenceId) {
    return `/trips/${encodeURIComponent(item.referenceId)}`
  }
  if (item.actor?.id) {
    return `/users/${encodeURIComponent(item.actor.id)}`
  }
  return '/notifications'
}

function formatRelativeTime(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  const diffMs = Date.now() - date.getTime()
  const diffMinutes = Math.floor(diffMs / 60000)
  if (diffMinutes < 1) return 'Just now'
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours}h ago`
  const diffDays = Math.floor(diffHours / 24)
  if (diffDays < 7) return `${diffDays}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function ActorAvatar({ actor }) {
  const initial = (actor?.fullName || actor?.username || 'T')
    .trim()
    .slice(0, 1)
    .toUpperCase() || 'T'

  if (actor?.profileImage) {
    return (
      <img
        src={actor.profileImage}
        alt={actor.fullName || 'Traveller'}
        className="h-9 w-9 shrink-0 rounded-full border border-[#E8E4DA] object-cover"
      />
    )
  }

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E8E4DA] bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
    >
      {initial}
    </span>
  )
}

export default function NotificationBellPopover({
  unreadCount = 0,
  onUnreadCountChange,
}) {
  const location = useLocation()
  const navigate = useNavigate()
  const containerRef = useRef(null)
  const markingIdsRef = useRef(new Set())

  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [markingAll, setMarkingAll] = useState(false)

  const loadRecent = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchNotifications({ page: 1, limit: 10 })
      setItems(result?.notifications || [])
    } catch (err) {
      setError(err?.message || 'Unable to load notifications.')
    } finally {
      setLoading(false)
    }
  }, [])

  const togglePopover = () => {
    setOpen((prev) => {
      const next = !prev
      if (next) {
        loadRecent()
      }
      return next
    })
  }

  // Close on route change
  useEffect(() => {
    setOpen(false)
  }, [location.pathname, location.search])

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return undefined

    const handlePointerDown = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const handleNotificationClick = async (event, item) => {
    event.preventDefault()
    const target = getNotificationTarget(item)

    if (!item.isRead && !markingIdsRef.current.has(item.id)) {
      markingIdsRef.current.add(item.id)
      const nextCount = Math.max(0, unreadCount - 1)
      setItems((current) =>
        current.map((row) =>
          row.id === item.id ? { ...row, isRead: true } : row,
        ),
      )
      if (onUnreadCountChange) onUnreadCountChange(nextCount)
      window.dispatchEvent(
        new CustomEvent('tafera:notifications-updated', {
          detail: { delta: -1 },
        }),
      )
      try {
        await markNotificationRead(item.id)
      } catch {
        // Optimistic badge sync will reconcile on next refresh.
      } finally {
        markingIdsRef.current.delete(item.id)
      }
    }

    setOpen(false)
    navigate(target)
  }

  const handleMarkAllRead = async () => {
    if (markingAll) return
    setMarkingAll(true)
    setError(null)
    try {
      await markAllNotificationsRead()
      setItems((current) => current.map((row) => ({ ...row, isRead: true })))
      if (onUnreadCountChange) onUnreadCountChange(0)
      window.dispatchEvent(
        new CustomEvent('tafera:notifications-updated', {
          detail: { unreadCount: 0 },
        }),
      )
    } catch (err) {
      setError(err?.message || 'Unable to mark notifications as read.')
    } finally {
      setMarkingAll(false)
    }
  }

  const hasUnreadInPopover =
    unreadCount > 0 || items.some((row) => !row.isRead)

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={togglePopover}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Notifications"
        className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E8E4DA] bg-white p-2 text-[#14362B] transition-colors hover:border-[#14362B]/30 hover:bg-[#FAF8F3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20"
      >
        <svg
          className="h-4 w-4 sm:h-[18px] sm:w-[18px]"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
          />
        </svg>
        {unreadCount > 0 && (
          <span
            data-testid="header-notification-badge"
            aria-hidden="true"
            className="absolute -right-1 -top-1 inline-flex min-w-[1.125rem] items-center justify-center rounded-full bg-[#F26744] px-1 py-0.5 text-[10px] font-bold leading-none text-white"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="fixed left-3 right-3 top-16 z-[65] overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-sm md:absolute md:left-auto md:right-0 md:top-full md:mt-2 md:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E8E4DA] bg-[#FAF8F3] px-5 py-3.5">
            <h2 className="font-heading text-sm font-bold text-[#14362B]">
              Notifications
            </h2>
            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={!hasUnreadInPopover || markingAll}
              className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              {markingAll ? 'Updating...' : 'Mark all read'}
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto overscroll-contain">
            {error && (
              <p
                role="alert"
                className="m-3 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-3.5 py-2.5 text-xs text-[#B83B1D]"
              >
                {error}
              </p>
            )}
            {loading ? (
              <div className="space-y-2 p-4">
                {[1, 2, 3].map((row) => (
                  <div
                    key={row}
                    className="h-12 animate-pulse rounded-2xl bg-[#FAF8F3]"
                  />
                ))}
              </div>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-[#4A5550]">
                You&apos;re all caught up! New likes, comments, and follows will appear here.
              </p>
            ) : (
              <ul className="divide-y divide-[#E8E4DA]">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className={item.isRead ? '' : 'bg-[#E1EFE6]/45'}
                  >
                    <Link
                      to={getNotificationTarget(item)}
                      onClick={(event) => handleNotificationClick(event, item)}
                      className="flex items-start gap-3 px-4 py-3.5 transition-colors hover:bg-[#FAF8F3]"
                    >
                      <ActorAvatar actor={item.actor} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm leading-snug text-[#14362B]">
                            {item.message}
                          </p>
                          {!item.isRead && (
                            <span
                              aria-label="Unread"
                              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[#F26744]"
                            />
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-[#4A5550]">
                          {item.actor && <VerifiedBadges user={item.actor} compact />}
                          <span>{formatRelativeTime(item.createdAt)}</span>
                        </div>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-[#E8E4DA] bg-[#FAF8F3] px-4 py-3 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
