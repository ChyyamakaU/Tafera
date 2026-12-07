import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { getFollowers, getFollowing } from '../services/users'

const LIST_CONFIG = {
  followers: {
    label: 'Followers',
    service: getFollowers,
    empty: 'No followers yet.',
  },
  following: {
    label: 'Following',
    service: getFollowing,
    empty: 'Not following anyone yet.',
  },
}

export default function FollowList() {
  const { userId, type: paramType } = useParams()
  const location = useLocation()
  const type = paramType || (location.pathname.endsWith('/following') ? 'following' : 'followers')
  const config = LIST_CONFIG[type] || LIST_CONFIG.followers

  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const loadList = async (page = 1) => {
    try {
      setError(null)
      const data = await config.service(userId, { page, limit: 20 })
      setItems(data.followers || data.following || [])
      setPagination(data.pagination || null)
    } catch (err) {
      setError(err.message || 'Failed to load the list.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!userId || !config) return
    loadList()
  }, [userId, config])

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F3] py-20">
        <div className="app-container max-w-2xl text-center">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-10 shadow-sm">
            <div className="mx-auto h-7 w-36 animate-pulse rounded-full bg-[#ECE7DC]" />
            <h2 className="mt-4 font-heading text-lg font-semibold text-[#14362B]">
              Loading {config.label.toLowerCase()}...
            </h2>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#FAF8F3] py-20">
        <div className="app-container max-w-xl text-center">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-8 shadow-sm">
            <p
              role="alert"
              className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
            >
              {error}
            </p>
            <div className="mt-6 flex justify-center">
              <Link asChild to={`/users/${userId}`}>
                <Button
                  variant="outline"
                  className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Back to profile
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#FAF8F3] py-8 sm:py-12">
      <div className="app-container max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <Link
            to={`/users/${userId}`}
            className="text-sm font-medium text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
          >
            ← Back to profile
          </Link>
          <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B] sm:text-3xl">
            {config.label}
          </h1>
        </div>

        <div className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm sm:p-6">
          {items.length > 0 ? (
            <ul className="divide-y divide-[#E8E4DA]">
              {items.map((item) => (
                <li key={item.user.id} className="flex items-center gap-4 py-4 first:pt-0 last:pb-0">
                  {item.user.profileImage ? (
                    <img
                      src={item.user.profileImage}
                      alt={`${item.user.fullName}'s profile picture`}
                      className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E1EFE6] font-heading text-sm font-semibold text-[#14362B] ring-1 ring-[#E8E4DA]"
                    >
                      {(item.user.fullName || 'T').slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0">
                    <Link
                      to={`/users/${item.user.id}`}
                      className="font-semibold text-[#14362B] transition-colors hover:text-[#F26744]"
                    >
                      {item.user.fullName}
                    </Link>
                    <p className="text-xs text-[#4A5550]">
                      followed{' '}
                      {item.followedAt
                        ? new Date(item.followedAt).toLocaleDateString()
                        : 'on their profile'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl border border-dashed border-[#E8E4DA] bg-[#FAF8F3] px-4 py-10 text-center text-sm text-[#4A5550]">
              {config.empty}
            </p>
          )}
        </div>

        <div className="mt-8 flex justify-end">
          <Link asChild to={`/users/${userId}`}>
            <Button
              variant="outline"
              className="rounded-full border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
            >
              Back to profile
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
