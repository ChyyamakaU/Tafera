import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import OnlineIndicator from '../components/common/OnlineIndicator'
import { useAuth } from '../contexts/AuthContext'
import { fetchPopularDestinations, searchCommunity } from '../services/search'
import { followUser, unfollowUser } from '../services/users'
import { getErrorMessage } from '../services/errors'

const SEARCH_TABS = [
  { key: 'all', label: 'All' },
  { key: 'travellers', label: 'Travellers' },
  { key: 'posts', label: 'Posts & Destinations' },
  { key: 'guides', label: 'Tour Guides' },
]

const VALID_TABS = new Set(SEARCH_TABS.map((tab) => tab.key))

function MapPinIcon({ className = 'h-3.5 w-3.5 shrink-0' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z"
      />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
      />
    </svg>
  )
}

function SearchSkeleton() {
  return (
    <div className="space-y-3" aria-label="Searching Tafera" aria-busy="true">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 animate-pulse rounded-full bg-[#E8E4DA]/70" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-40 animate-pulse rounded bg-[#E8E4DA]/70" />
              <div className="h-3 w-28 animate-pulse rounded bg-[#E8E4DA]/50" />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

const formatShortDate = (value) => {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

const formatNaira = (amount) => {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return null
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(Number(amount))
}

export default function Search() {
  const { user, isAuthenticated, isEmailVerified } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const canFollow = isAuthenticated && isEmailVerified

  const urlQuery = searchParams.get('q') || ''
  const rawTab = (searchParams.get('tab') || 'all').toLowerCase()
  const activeTab = VALID_TABS.has(rawTab) ? rawTab : 'all'

  const [inputValue, setInputValue] = useState(urlQuery)
  const [results, setResults] = useState({
    travellers: [],
    posts: [],
    guides: [],
  })
  const [popularDestinations, setPopularDestinations] = useState([])
  const [popularLoading, setPopularLoading] = useState(true)
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [error, setError] = useState(null)
  const [followBusyIds, setFollowBusyIds] = useState({})
  const searchRequestId = useRef(0)

  // Keep input in sync on browser back/forward navigation.
  useEffect(() => {
    setInputValue(urlQuery)
  }, [urlQuery])

  // Debounce input changes into the URL query parameter (~300ms).
  useEffect(() => {
    const trimmedInput = inputValue.trim()
    const trimmedUrl = urlQuery.trim()
    if (trimmedInput === trimmedUrl) return undefined

    const timer = setTimeout(() => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (trimmedInput) next.set('q', trimmedInput)
          else next.delete('q')
          return next
        },
        { replace: true },
      )
    }, 300)

    return () => clearTimeout(timer)
  }, [inputValue, urlQuery, setSearchParams])

  // Load popular destinations once for the empty-query discovery state.
  useEffect(() => {
    let active = true
    setPopularLoading(true)
    fetchPopularDestinations(10)
      .then((destinations) => {
        if (active) setPopularDestinations(destinations)
      })
      .catch(() => {
        // Non-fatal: empty query still renders cleanly.
      })
      .finally(() => {
        if (active) setPopularLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  // Run unified search whenever the synced URL query has >= 2 characters.
  useEffect(() => {
    const trimmed = urlQuery.trim()
    if (trimmed.length < 2) {
      searchRequestId.current += 1
      setSearching(false)
      setHasSearched(false)
      setError(null)
      setResults({ travellers: [], posts: [], guides: [] })
      return undefined
    }

    const requestId = ++searchRequestId.current
    setSearching(true)
    setError(null)

    searchCommunity({ q: trimmed, type: 'all', limit: 20 })
      .then((data) => {
        if (requestId !== searchRequestId.current) return
        setResults({
          travellers: data.travellers || [],
          posts: data.posts || [],
          guides: data.guides || [],
        })
        setHasSearched(true)
      })
      .catch((err) => {
        if (requestId !== searchRequestId.current) return
        setError(getErrorMessage(err))
      })
      .finally(() => {
        if (requestId === searchRequestId.current) {
          setSearching(false)
        }
      })

    return undefined
  }, [urlQuery])

  const selectTab = (nextTab) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (nextTab === 'all') next.delete('tab')
        else next.set('tab', nextTab)
        return next
      },
      { replace: true },
    )
  }

  const clearSearch = () => {
    setInputValue('')
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        next.delete('q')
        return next
      },
      { replace: true },
    )
  }

  const handleToggleFollow = async (traveller) => {
    if (!canFollow || !traveller?.id || traveller.id === user?.id || followBusyIds[traveller.id]) {
      return
    }
    const wasFollowing = Boolean(traveller.isFollowing)
    const nextFollowing = !wasFollowing

    setFollowBusyIds((current) => ({ ...current, [traveller.id]: true }))
    setError(null)
    setResults((current) => ({
      ...current,
      travellers: current.travellers.map((item) =>
        item.id === traveller.id ? { ...item, isFollowing: nextFollowing } : item,
      ),
    }))

    try {
      if (nextFollowing) {
        await followUser(traveller.id)
      } else {
        await unfollowUser(traveller.id)
      }
    } catch (err) {
      setResults((current) => ({
        ...current,
        travellers: current.travellers.map((item) =>
          item.id === traveller.id ? { ...item, isFollowing: wasFollowing } : item,
        ),
      }))
      setError(getErrorMessage(err))
    } finally {
      setFollowBusyIds((current) => {
        const next = { ...current }
        delete next[traveller.id]
        return next
      })
    }
  }

  const trimmedQuery = urlQuery.trim()
  const totalCount =
    results.travellers.length + results.posts.length + results.guides.length

  const tabCounts = {
    all: totalCount,
    travellers: results.travellers.length,
    posts: results.posts.length,
    guides: results.guides.length,
  }

  const showTravellers = activeTab === 'all' || activeTab === 'travellers'
  const showPosts = activeTab === 'all' || activeTab === 'posts'
  const showGuides = activeTab === 'all' || activeTab === 'guides'

  const activeTabEmpty =
    hasSearched &&
    !searching &&
    ((activeTab === 'all' && totalCount === 0) ||
      (activeTab === 'travellers' && results.travellers.length === 0) ||
      (activeTab === 'posts' && results.posts.length === 0) ||
      (activeTab === 'guides' && results.guides.length === 0))

  return (
    <main className="bg-[#FAF8F3]">
      <div className="app-container max-w-4xl py-8 sm:py-12">
        <header className="mb-6">
          <h1 className="font-heading text-2xl font-bold text-[#14362B] sm:text-3xl">
            Search Tafera
          </h1>
          <p className="mt-1 text-sm text-[#4A5550] sm:text-base">
            Find fellow travellers, destination stories, and verified local tour guides.
          </p>
        </header>

        <div className="relative mb-5">
          <label htmlFor="community-search-input" className="sr-only">
            Search travellers, posts, destinations, and tour guides
          </label>
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#4A5550]">
            <svg
              className="h-5 w-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
          </span>
          <input
            id="community-search-input"
            type="search"
            autoFocus
            maxLength={100}
            value={inputValue}
            onChange={(event) => setInputValue(event.target.value)}
            placeholder="Search travellers, destinations, stories, or tour guides..."
            className="w-full rounded-xl border border-[#E8E4DA] bg-white py-3 pl-11 pr-10 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 shadow-sm focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15 sm:text-base"
          />
          {inputValue && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Clear search"
              className="absolute inset-y-0 right-2.5 my-auto inline-flex h-7 w-7 items-center justify-center rounded-full text-[#4A5550] transition-colors hover:bg-[#FAF8F3] hover:text-[#14362B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20"
            >
              ✕
            </button>
          )}
        </div>

        {trimmedQuery.length >= 2 && (
          <div
            role="tablist"
            aria-label="Search categories"
            className="mb-6 flex overflow-x-auto border-b border-[#E8E4DA]"
          >
            {SEARCH_TABS.map((tab) => {
              const selected = activeTab === tab.key
              const count = hasSearched ? tabCounts[tab.key] : null
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => selectTab(tab.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
                    selected
                      ? 'border-[#14362B] text-[#14362B]'
                      : 'border-transparent text-[#4A5550] hover:text-[#14362B]'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof count === 'number' && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        selected
                          ? 'bg-[#E1EFE6] text-[#14362B]'
                          : 'bg-white text-[#4A5550] border border-[#E8E4DA]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
          >
            {error}
          </div>
        )}

        {trimmedQuery.length < 2 ? (
          <section aria-label="Popular destinations" className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-7">
            {inputValue.trim().length === 1 && (
              <p className="mb-4 text-xs font-medium text-[#4A5550]">
                Type at least 2 characters to search across travellers, stories, and guides.
              </p>
            )}
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-bold text-[#14362B]">
                Popular Destinations
              </h2>
              <Link
                to="/feed?tab=discover"
                className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
              >
                Explore Discover
              </Link>
            </div>
            {popularLoading ? (
              <div className="flex flex-wrap gap-2" aria-label="Loading popular destinations">
                {[1, 2, 3, 4, 5].map((item) => (
                  <span
                    key={item}
                    className="h-8 w-28 animate-pulse rounded-full bg-[#E8E4DA]/60"
                  />
                ))}
              </div>
            ) : popularDestinations.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {popularDestinations.map((dest) => (
                  <Link
                    key={dest.location}
                    to={`/feed?tab=discover&location=${encodeURIComponent(dest.location)}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-3.5 py-1.5 text-sm font-medium text-[#14362B] transition-colors hover:border-[#14362B] hover:bg-[#E1EFE6]"
                  >
                    <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-[#14362B]" />
                    <span>{dest.location}</span>
                    <span className="text-xs text-[#4A5550]">
                      {dest.postCount} {dest.postCount === 1 ? 'story' : 'stories'}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#4A5550]">
                Tag destinations in your travel updates to surface trending places here.
              </p>
            )}
          </section>
        ) : searching ? (
          <SearchSkeleton />
        ) : activeTabEmpty ? (
          <div className="rounded-3xl border border-dashed border-[#E8E4DA] bg-white px-6 py-12 text-center shadow-sm">
            <h2 className="font-heading text-lg font-bold text-[#14362B]">
              No results found for &quot;{trimmedQuery}&quot;
            </h2>
            <p className="mt-2 text-sm text-[#4A5550]">
              Try a different name, destination, or specialty, or explore community stories on Discover.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <Button
                size="sm"
                variant="outline"
                className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                onClick={clearSearch}
              >
                Clear search
              </Button>
              <Link to="/feed?tab=discover">
                <Button size="sm" variant="accent" className="bg-[#F26744] text-white shadow-sm hover:bg-[#DF5633]">
                  Explore Discover
                </Button>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            {showTravellers && results.travellers.length > 0 && (
              <section aria-label="Travellers results">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-heading text-lg font-bold text-[#14362B]">
                    Travellers
                  </h2>
                  {activeTab === 'all' && results.travellers.length > 4 && (
                    <button
                      type="button"
                      onClick={() => selectTab('travellers')}
                      className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                    >
                      See all ({results.travellers.length})
                    </button>
                  )}
                </div>
                <ul className="space-y-3">
                  {(activeTab === 'all'
                    ? results.travellers.slice(0, 5)
                    : results.travellers
                  ).map((person) => {
                    const isSelf = person.id === user?.id
                    const busy = Boolean(followBusyIds[person.id])
                    return (
                      <li
                        key={person.id}
                        className="flex items-center justify-between gap-3 rounded-3xl border border-[#E8E4DA] bg-white p-4 shadow-sm sm:p-5"
                      >
                        <Link
                          to={`/users/${person.id}`}
                          className="flex min-w-0 flex-1 items-center gap-3 hover:underline"
                        >
                          <span className="relative inline-flex shrink-0">
                            {person.profileImage ? (
                              <img
                                src={person.profileImage}
                                alt=""
                                className="h-11 w-11 rounded-full border border-[#E8E4DA] object-cover"
                              />
                            ) : (
                              <span
                                aria-hidden="true"
                                className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E1EFE6] font-semibold text-[#14362B]"
                              >
                                {person.fullName?.slice(0, 1) || '?'}
                              </span>
                            )}
                            <OnlineIndicator isOnline={Boolean(person.isOnline)} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate font-semibold text-[#14362B]">
                                {person.fullName}
                              </span>
                              <VerifiedBadges user={person} compact />
                            </span>
                            <span className="block truncate text-xs text-[#4A5550]">
                              {[
                                person.username ? `@${person.username}` : null,
                                [person.city, person.state].filter(Boolean).join(', ') || null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                            {person.bio && (
                              <span className="mt-0.5 line-clamp-1 block text-xs text-[#4A5550]">
                                {person.bio}
                              </span>
                            )}
                          </span>
                        </Link>
                        {canFollow && !isSelf && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleToggleFollow(person)}
                            aria-label={
                              person.isFollowing
                                ? `Unfollow ${person.fullName}`
                                : `Follow ${person.fullName}`
                            }
                            className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 disabled:opacity-50 ${
                              person.isFollowing
                                ? 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#F26744]/40 hover:bg-[#FDECE8] hover:text-[#B83B1D]'
                                : 'border-[#14362B]/20 bg-[#E1EFE6] text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
                            }`}
                          >
                            {person.isFollowing ? 'Following' : 'Follow'}
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            {showPosts && results.posts.length > 0 && (
              <section aria-label="Posts and destinations results">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-heading text-lg font-bold text-[#14362B]">
                    Posts &amp; Destinations
                  </h2>
                  {activeTab === 'all' && results.posts.length > 4 && (
                    <button
                      type="button"
                      onClick={() => selectTab('posts')}
                      className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                    >
                      See all ({results.posts.length})
                    </button>
                  )}
                </div>
                <ul className="space-y-3">
                  {(activeTab === 'all' ? results.posts.slice(0, 5) : results.posts).map(
                    (post) => (
                      <li
                        key={post.id}
                        className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="relative inline-flex shrink-0">
                              {post.author?.profileImage ? (
                                <img
                                  src={post.author.profileImage}
                                  alt=""
                                  className="h-8 w-8 rounded-full border border-[#E8E4DA] object-cover"
                                />
                              ) : (
                                <span
                                  aria-hidden="true"
                                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E1EFE6] text-xs font-semibold text-[#14362B]"
                                >
                                  {post.author?.fullName?.slice(0, 1) || '?'}
                                </span>
                              )}
                              <OnlineIndicator isOnline={Boolean(post.author?.isOnline)} />
                            </span>
                            <div className="min-w-0">
                              <span className="flex flex-wrap items-center gap-1.5 text-sm">
                                {post.author?.id ? (
                                  <Link
                                    to={`/users/${post.author.id}`}
                                    className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                                  >
                                    {post.author.fullName}
                                  </Link>
                                ) : (
                                  <span className="font-semibold text-[#14362B]">Traveller</span>
                                )}
                                <VerifiedBadges user={post.author} compact />
                              </span>
                              {post.createdAt && (
                                <p className="text-xs text-[#4A5550]">
                                  {formatShortDate(post.createdAt)}
                                </p>
                              )}
                            </div>
                          </div>

                          {post.location && (
                            <Link
                              to={`/feed?tab=discover&location=${encodeURIComponent(post.location)}`}
                              className="inline-flex items-center gap-1 rounded-full bg-[#E1EFE6] px-3 py-0.5 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#14362B] hover:text-white"
                            >
                              <MapPinIcon className="h-3 w-3 shrink-0" />
                              <span>{post.location}</span>
                            </Link>
                          )}
                        </div>

                        <Link
                          to={`/feed?post=${encodeURIComponent(post.id)}`}
                          className="mt-3 block text-sm leading-relaxed text-[#14362B] hover:text-[#F26744]"
                        >
                          <p className="line-clamp-3 whitespace-pre-wrap break-words">
                            {post.content}
                          </p>
                        </Link>

                        <div className="mt-3 flex items-center justify-between border-t border-[#E8E4DA] pt-3 text-xs text-[#4A5550]">
                          <span>
                            {Number(post.likeCount) || 0}{' '}
                            {Number(post.likeCount) === 1 ? 'like' : 'likes'}
                          </span>
                          <Link
                            to={`/feed?post=${encodeURIComponent(post.id)}`}
                            className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                          >
                            View story
                          </Link>
                        </div>
                      </li>
                    ),
                  )}
                </ul>
              </section>
            )}

            {showGuides && results.guides.length > 0 && (
              <section aria-label="Verified tour guides results">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-heading text-lg font-bold text-[#14362B]">
                    Verified Tour Guides
                  </h2>
                  {activeTab === 'all' && results.guides.length > 4 && (
                    <button
                      type="button"
                      onClick={() => selectTab('guides')}
                      className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                    >
                      See all ({results.guides.length})
                    </button>
                  )}
                </div>
                <ul className="space-y-3">
                  {(activeTab === 'all' ? results.guides.slice(0, 5) : results.guides).map(
                    (guide) => {
                      const rate = formatNaira(guide.dailyRate)
                      const guideAvg =
                        guide.guideRating?.averageRating ?? guide.averageRating ?? null
                      const guideReviewCount =
                        Number(guide.guideRating?.reviewCount ?? guide.reviewCount) || 0
                      return (
                        <li
                          key={guide.id}
                          className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <Link
                              to={`/users/${guide.userId}`}
                              className="flex min-w-0 flex-1 items-start gap-3 hover:underline"
                            >
                              <span className="relative inline-flex shrink-0">
                                {guide.user?.profileImage ? (
                                  <img
                                    src={guide.user.profileImage}
                                    alt=""
                                    className="h-11 w-11 rounded-full border border-[#E8E4DA] object-cover"
                                  />
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E1EFE6] font-semibold text-[#14362B]"
                                  >
                                    {guide.user?.fullName?.slice(0, 1) || '?'}
                                  </span>
                                )}
                                <OnlineIndicator isOnline={Boolean(guide.user?.isOnline)} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate font-semibold text-[#14362B]">
                                    {guide.user?.fullName || 'Verified Guide'}
                                  </span>
                                  <VerifiedBadges
                                    user={{
                                      isIdentityVerified: true,
                                      isVerifiedTourGuide: true,
                                    }}
                                    compact
                                  />
                                  {guideReviewCount > 0 && guideAvg !== null && (
                                    <span
                                      data-testid="guide-card-rating"
                                      className="inline-flex items-center gap-1 rounded-full bg-[#FDF3DC] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5A00]"
                                    >
                                      <span aria-hidden="true">★</span>
                                      <span>
                                        {Number(guideAvg).toFixed(1)} ({guideReviewCount})
                                      </span>
                                    </span>
                                  )}
                                </span>
                                <span className="mt-0.5 block text-xs text-[#4A5550]">
                                  {[guide.city, guide.state].filter(Boolean).join(', ')}
                                  {rate ? ` · ${rate}/day` : ''}
                                </span>
                                {guide.bio && (
                                  <span className="mt-1.5 line-clamp-2 block text-xs text-[#4A5550]">
                                    {guide.bio}
                                  </span>
                                )}
                                {guide.specialties?.length > 0 && (
                                  <span className="mt-2 flex flex-wrap gap-1.5">
                                    {guide.specialties.slice(0, 4).map((spec) => (
                                      <span
                                        key={spec}
                                        className="rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-[11px] font-medium text-[#14362B]"
                                      >
                                        {spec}
                                      </span>
                                    ))}
                                  </span>
                                )}
                              </span>
                            </Link>
                            <Link
                              to="/tour-guides"
                              className="shrink-0 rounded-full border border-[#E8E4DA] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#14362B] transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                            >
                              Directory
                            </Link>
                          </div>
                        </li>
                      )
                    },
                  )}
                </ul>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
