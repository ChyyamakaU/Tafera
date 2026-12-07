import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '../common/Button'
import { getFollowers, getFollowing, unfollowUser } from '../../services/users'
import { getErrorMessage } from '../../services/errors'

const MODAL_TABS = [
  { key: 'followers', label: 'Followers', empty: 'No followers yet.' },
  { key: 'following', label: 'Following', empty: 'Not following anyone yet.' },
]

function formatFollowedDate(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString()
}

export default function FollowConnectionsModal({
  isOpen,
  type = 'followers',
  userId,
  profileName = 'Traveller',
  canUnfollow = false,
  onClose,
  onTypeChange,
  onFollowingChanged,
}) {
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [unfollowingId, setUnfollowingId] = useState(null)
  const requestVersionRef = useRef(0)

  const activeConfig =
    MODAL_TABS.find((tab) => tab.key === type) || MODAL_TABS[0]

  const loadList = useCallback(
    async ({ page = 1, append = false } = {}) => {
      if (!userId) return
      const version = ++requestVersionRef.current
      setError(null)
      if (append) {
        setLoadingMore(true)
      } else {
        setLoading(true)
      }

      try {
        const data =
          type === 'following'
            ? await getFollowing(userId, { page, limit: 20 })
            : await getFollowers(userId, { page, limit: 20 })

        if (requestVersionRef.current !== version) return

        const incoming =
          type === 'following' ? data?.following || [] : data?.followers || []

        setItems((current) =>
          append
            ? [
                ...current,
                ...incoming.filter(
                  (row) => !current.some((prev) => prev.user?.id === row.user?.id),
                ),
              ]
            : incoming,
        )
        setPagination(data?.pagination || null)
      } catch (err) {
        if (requestVersionRef.current !== version) return
        setError(getErrorMessage(err))
      } finally {
        if (requestVersionRef.current === version) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [type, userId],
  )

  useEffect(() => {
    if (!isOpen || !userId) return undefined
    setActionError(null)
    setItems([])
    setPagination(null)
    loadList({ page: 1, append: false })
    return undefined
  }, [isOpen, type, userId, loadList])

  useEffect(() => {
    if (!isOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleUnfollow = async (targetUser) => {
    if (!targetUser?.id || unfollowingId) return
    setUnfollowingId(targetUser.id)
    setActionError(null)
    try {
      await unfollowUser(targetUser.id)
      setItems((current) => current.filter((row) => row.user?.id !== targetUser.id))
      setPagination((current) =>
        current
          ? { ...current, total: Math.max(0, (current.total ?? 1) - 1) }
          : current,
      )
      onFollowingChanged?.(-1, targetUser.id)
    } catch (err) {
      if (err?.code === 'FOLLOW_NOT_FOUND' || err?.status === 404) {
        setItems((current) => current.filter((row) => row.user?.id !== targetUser.id))
        onFollowingChanged?.(-1, targetUser.id)
      } else {
        setActionError(getErrorMessage(err))
      }
    } finally {
      setUnfollowingId(null)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/45 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="follow-connections-modal-title"
    >
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[#E8E4DA] bg-white shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#E8E4DA] px-6 py-4">
          <div className="min-w-0">
            <h2
              id="follow-connections-modal-title"
              className="truncate font-heading text-xl font-semibold text-[#14362B]"
            >
              {activeConfig.label}
            </h2>
            <p className="truncate text-xs text-[#4A5550]">{profileName}</p>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClose}
            className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
          >
            Close
          </Button>
        </div>

        <div
          role="tablist"
          aria-label="Connections list"
          className="flex gap-2 border-b border-[#E8E4DA] bg-[#FAF8F3] px-5 py-2.5"
        >
          {MODAL_TABS.map((tab) => {
            const isSelected = tab.key === type
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onTypeChange?.(tab.key)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                  isSelected
                    ? 'bg-[#E1EFE6] text-[#14362B]'
                    : 'text-[#4A5550] hover:bg-white hover:text-[#14362B]'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {actionError && (
            <p
              role="alert"
              className="mb-4 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
            >
              {actionError}
            </p>
          )}

          {loading ? (
            <div className="space-y-3" aria-label={`Loading ${activeConfig.label.toLowerCase()}`}>
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="flex items-center gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]/70 p-3.5"
                >
                  <div className="h-10 w-10 shrink-0 animate-pulse rounded-full bg-[#ECE7DC]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-1/3 animate-pulse rounded-full bg-[#ECE7DC]" />
                    <div className="h-3 w-1/2 animate-pulse rounded-full bg-[#E5DFD2]" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div
              role="alert"
              className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] p-4 text-center text-sm text-[#B83B1D]"
            >
              <p>{error}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="mt-3 rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                onClick={() => loadList({ page: 1, append: false })}
              >
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[#E8E4DA] bg-[#FAF8F3]/70 px-4 py-10 text-center text-sm text-[#4A5550]">
              {activeConfig.empty}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-[#E8E4DA]">
                {items.map((item) => {
                  const person = item.user
                  if (!person) return null
                  const followedDate = formatFollowedDate(item.followedAt)
                  return (
                    <li
                      key={person.id}
                      className="flex items-center justify-between gap-3 py-3.5 first:pt-0 last:pb-0"
                    >
                      <Link
                        to={`/users/${person.id}`}
                        onClick={onClose}
                        className="group flex min-w-0 flex-1 items-center gap-3"
                      >
                        {person.profileImage ? (
                          <img
                            src={person.profileImage}
                            alt={`${person.fullName}'s profile picture`}
                            className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                          />
                        ) : (
                          <span
                            aria-hidden="true"
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E1EFE6] font-heading text-sm font-semibold text-[#14362B] ring-1 ring-[#E8E4DA]"
                          >
                            {(person.fullName || 'T').slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[#14362B] transition-colors group-hover:text-[#F26744]">
                            {person.fullName}
                          </p>
                          {person.username ? (
                            <p className="truncate text-xs text-[#4A5550]">
                              @{person.username}
                            </p>
                          ) : followedDate ? (
                            <p className="truncate text-xs text-[#4A5550]">
                              followed {followedDate}
                            </p>
                          ) : null}
                          {person.bio && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-[#4A5550]">
                              {person.bio}
                            </p>
                          )}
                        </div>
                      </Link>

                      {canUnfollow && type === 'following' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={unfollowingId === person.id}
                          onClick={() => handleUnfollow(person)}
                          className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                        >
                          {unfollowingId === person.id ? 'Unfollowing…' : 'Unfollow'}
                        </Button>
                      )}
                    </li>
                  )
                })}
              </ul>

              {pagination?.hasNextPage && (
                <div className="mt-5 flex justify-center">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loadingMore}
                    onClick={() =>
                      loadList({ page: (pagination.page || 1) + 1, append: true })
                    }
                    className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  >
                    {loadingMore ? 'Loading…' : `Load more ${activeConfig.label.toLowerCase()}`}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}
