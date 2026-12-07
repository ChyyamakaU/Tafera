import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import OnlineIndicator from '../components/common/OnlineIndicator'
import ShareButton from '../components/common/ShareButton'
import {
  createPostComment,
  fetchPost,
  fetchPostComments,
  likePost,
  savePost,
  unlikePost,
  unsavePost,
} from '../services/posts'
import { getErrorMessage } from '../services/errors'
import { buildAuthLinkWithRedirect } from '../utils/safeRedirect'

function HeartIcon({ filled }) {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
      />
    </svg>
  )
}

function BookmarkIcon({ filled }) {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0111.186 0z"
      />
    </svg>
  )
}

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

function formatDateTime(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export default function PostDetail() {
  const { postId } = useParams()
  const { isAuthenticated, isEmailVerified } = useAuth()
  const canWrite = Boolean(isAuthenticated && isEmailVerified)

  const [post, setPost] = useState(null)
  const [comments, setComments] = useState([])
  const [commentTotal, setCommentTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [likePending, setLikePending] = useState(false)
  const [savePending, setSavePending] = useState(false)
  const [actionError, setActionError] = useState(null)

  const [commentText, setCommentText] = useState('')
  const [commentSaving, setCommentSaving] = useState(false)
  const [commentError, setCommentError] = useState(null)

  const loadPostDetail = useCallback(async () => {
    if (!postId) return
    setLoading(true)
    setError(null)
    try {
      const [loadedPost, commentsData] = await Promise.all([
        fetchPost(postId),
        fetchPostComments(postId, { page: 1, limit: 50 }).catch(() => ({
          comments: [],
          pagination: { total: 0 },
        })),
      ])
      setPost(loadedPost)
      const list = commentsData?.comments || []
      setComments(list)
      setCommentTotal(commentsData?.pagination?.total ?? list.length)
    } catch (err) {
      setError(getErrorMessage(err))
      setPost(null)
    } finally {
      setLoading(false)
    }
  }, [postId])

  useEffect(() => {
    loadPostDetail()
  }, [loadPostDetail])

  const handleToggleLike = async () => {
    if (!canWrite || !post || likePending) return
    setLikePending(true)
    setActionError(null)
    const wasLiked = Boolean(post.isLiked)
    const prevCount = Number(post.likeCount) || 0
    setPost((prev) =>
      prev
        ? {
            ...prev,
            isLiked: !wasLiked,
            likeCount: Math.max(0, prevCount + (wasLiked ? -1 : 1)),
          }
        : prev,
    )
    try {
      const result = wasLiked ? await unlikePost(post.id) : await likePost(post.id)
      setPost((prev) =>
        prev
          ? {
              ...prev,
              isLiked:
                typeof result?.isLiked === 'boolean' ? result.isLiked : !wasLiked,
              likeCount:
                typeof result?.likeCount === 'number'
                  ? result.likeCount
                  : prev.likeCount,
            }
          : prev,
      )
    } catch (err) {
      setPost((prev) =>
        prev ? { ...prev, isLiked: wasLiked, likeCount: prevCount } : prev,
      )
      setActionError(getErrorMessage(err))
    } finally {
      setLikePending(false)
    }
  }

  const handleToggleSave = async () => {
    if (!canWrite || !post || savePending) return
    setSavePending(true)
    setActionError(null)
    const wasSaved = Boolean(post.isSaved)
    setPost((prev) => (prev ? { ...prev, isSaved: !wasSaved } : prev))
    try {
      const result = wasSaved ? await unsavePost(post.id) : await savePost(post.id)
      setPost((prev) =>
        prev
          ? {
              ...prev,
              isSaved:
                typeof result?.isSaved === 'boolean' ? result.isSaved : !wasSaved,
            }
          : prev,
      )
    } catch (err) {
      setPost((prev) => (prev ? { ...prev, isSaved: wasSaved } : prev))
      setActionError(getErrorMessage(err))
    } finally {
      setSavePending(false)
    }
  }

  const handleCommentSubmit = async (event) => {
    event.preventDefault()
    if (!canWrite || !post || commentSaving) return
    const trimmed = commentText.trim()
    if (!trimmed) return

    setCommentSaving(true)
    setCommentError(null)
    try {
      const created = await createPostComment(post.id, trimmed)
      setComments((prev) => [...prev, created])
      setCommentTotal((count) => count + 1)
      setCommentText('')
    } catch (err) {
      setCommentError(getErrorMessage(err))
    } finally {
      setCommentSaving(false)
    }
  }

  if (loading) {
    return (
      <main className="min-h-svh bg-[#FAF8F3] py-12">
        <div className="app-container max-w-3xl">
          <div
            className="space-y-4 rounded-3xl border border-[#E8E4DA] bg-white p-7 shadow-sm"
            aria-label="Loading travel story"
          >
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 animate-pulse rounded-full bg-[#E1EFE6]" />
              <div className="space-y-2">
                <div className="h-4 w-36 animate-pulse rounded bg-[#E5DFD2]" />
                <div className="h-3 w-24 animate-pulse rounded bg-[#ECE7DC]" />
              </div>
            </div>
            <div className="h-24 w-full animate-pulse rounded-2xl bg-[#F4F0E8]" />
          </div>
        </div>
      </main>
    )
  }

  if (error || !post) {
    return (
      <main className="min-h-svh bg-[#FAF8F3] py-14">
        <div className="app-container max-w-3xl">
          <div className="rounded-3xl border border-[#E8E4DA] bg-white p-10 text-center shadow-sm">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-[#14362B]">
              Story unavailable
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#4A5550]">
              {error || 'This travel story could not be found or is no longer available.'}
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link to={isAuthenticated ? '/social' : '/'}>
                <Button
                  variant="accent"
                  className="bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  {isAuthenticated ? 'Back to feed' : 'Explore Tafera'}
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </main>
    )
  }

  const currentPath = `/posts/${post.id}`
  const registerHref = buildAuthLinkWithRedirect('/register', currentPath)
  const loginHref = buildAuthLinkWithRedirect('/login', currentPath)
  const authorName = post.author?.fullName || 'Tafera traveller'
  const shareTitle = post.location
    ? `${authorName} in ${post.location} — Tafera`
    : `${authorName} on Tafera`
  const shareText = String(post.content || '').slice(0, 140)
  const shareUrl = `/share/posts/${encodeURIComponent(post.id)}`

  return (
    <main className="min-h-svh bg-[#FAF8F3] py-10 sm:py-14">
      <div className="app-container max-w-3xl">
        <div className="mb-6">
          <Link
            to={isAuthenticated ? '/social' : '/'}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E4DA] bg-white px-4 py-2 text-sm font-medium text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
          >
            <span aria-hidden="true">&larr;</span>
            <span>{isAuthenticated ? 'Back to feed' : 'Explore Tafera'}</span>
          </Link>
        </div>

        <article className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {post.author?.id ? (
                <Link
                  to={`/users/${post.author.id}`}
                  className="relative inline-flex shrink-0"
                >
                  {post.author.profileImage ? (
                    <img
                      src={post.author.profileImage}
                      alt={`${authorName} profile photo`}
                      className="h-11 w-11 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                    />
                  ) : (
                    <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E1EFE6] text-sm font-semibold text-[#14362B]">
                      {authorName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <OnlineIndicator
                    isOnline={Boolean(post.author.isOnline)}
                    ringClass="ring-white"
                  />
                </Link>
              ) : null}

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  {post.author?.id ? (
                    <Link
                      to={`/users/${post.author.id}`}
                      className="font-heading text-base font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
                    >
                      {authorName}
                    </Link>
                  ) : (
                    <span className="font-heading text-base font-semibold text-[#14362B]">
                      {authorName}
                    </span>
                  )}
                  <VerifiedBadges user={post.author} compact />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#4A5550]">
                  {post.author?.username && <span>@{post.author.username}</span>}
                  {post.createdAt && <span>{formatDateTime(post.createdAt)}</span>}
                </div>
              </div>
            </div>

            {post.location && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold text-[#14362B]">
                <MapPinIcon />
                <span>{post.location}</span>
              </span>
            )}
          </header>

          <p className="mt-6 whitespace-pre-wrap break-words text-base leading-relaxed text-[#14362B]">
            {post.content}
          </p>

          {post.images?.length > 0 && (
            <div
              className={`mt-5 grid gap-3 ${
                post.images.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
              }`}
            >
              {post.images.map((image, idx) => (
                <img
                  key={image.id || idx}
                  src={image.imageUrl}
                  alt={image.altText || `Travel photo ${idx + 1} from ${authorName}`}
                  className="max-h-[32rem] w-full rounded-2xl border border-[#E8E4DA] object-cover"
                />
              ))}
            </div>
          )}

          {post.destination && (
            <div className="mt-5">
              <Link
                to={`/destinations/${post.destination.slug}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#14362B] hover:text-white"
              >
                <MapPinIcon />
                <span>{post.destination.name}</span>
              </Link>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0ECE3] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleLike}
                disabled={!canWrite || likePending}
                aria-pressed={canWrite ? Boolean(post.isLiked) : undefined}
                aria-label={
                  canWrite
                    ? post.isLiked
                      ? 'Unlike post'
                      : 'Like post'
                    : isAuthenticated
                      ? 'Verify your email to like posts'
                      : 'Sign in to like posts'
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F26744]/30 disabled:cursor-not-allowed disabled:opacity-60 ${
                  post.isLiked
                    ? 'border-[#F26744]/40 bg-[#FDECE8] text-[#F26744]'
                    : 'border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#F26744]/40 hover:text-[#F26744]'
                }`}
              >
                <HeartIcon filled={Boolean(post.isLiked)} />
                <span>{Number(post.likeCount) || 0}</span>
              </button>

              <button
                type="button"
                onClick={handleToggleSave}
                disabled={!canWrite || savePending}
                aria-pressed={canWrite ? Boolean(post.isSaved) : undefined}
                aria-label={
                  canWrite
                    ? post.isSaved
                      ? 'Remove saved post'
                      : 'Save post'
                    : isAuthenticated
                      ? 'Verify your email to save posts'
                      : 'Sign in to save posts'
                }
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 disabled:cursor-not-allowed disabled:opacity-60 ${
                  post.isSaved
                    ? 'border-[#14362B]/20 bg-[#E1EFE6] text-[#14362B]'
                    : 'border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#14362B]/30 hover:text-[#14362B]'
                }`}
              >
                <BookmarkIcon filled={Boolean(post.isSaved)} />
                <span>{post.isSaved ? 'Saved' : 'Save'}</span>
              </button>

              <ShareButton
                url={shareUrl}
                title={shareTitle}
                text={shareText}
                ariaLabel="Share post link"
              />
            </div>

            <span className="text-xs font-medium text-[#4A5550]">
              {commentTotal} {commentTotal === 1 ? 'comment' : 'comments'}
            </span>
          </div>

          {actionError && (
            <div
              role="alert"
              className="mt-4 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] p-3 text-xs text-[#B83B1D]"
            >
              {actionError}
            </div>
          )}
        </article>

        {!isAuthenticated && (
          <section
            data-testid="post-guest-cta"
            aria-label="Join Tafera"
            className="mt-6 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:flex sm:items-center sm:justify-between sm:gap-5 sm:p-7"
          >
            <div>
              <p className="font-heading text-lg font-semibold text-[#14362B]">
                Join Tafera to like, comment, save stories, or message travellers
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4A5550]">
                Create a free account or sign in to connect with Nigeria&apos;s travel community.
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2.5 sm:mt-0 sm:shrink-0">
              <Link to={registerHref}>
                <Button
                  variant="accent"
                  className="bg-[#F26744] px-5 text-white shadow-sm hover:bg-[#DF5633]"
                >
                  Create account
                </Button>
              </Link>
              <Link to={loginHref}>
                <Button
                  variant="outline"
                  className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                >
                  Sign in
                </Button>
              </Link>
            </div>
          </section>
        )}

        <section
          aria-label="Comments"
          className="mt-6 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-7"
        >
          <h2 className="font-heading text-xl font-semibold text-[#14362B]">
            Comments ({commentTotal})
          </h2>

          {canWrite ? (
            <form onSubmit={handleCommentSubmit} className="mt-4 space-y-3">
              <label htmlFor="post-detail-comment" className="sr-only">
                Write a comment
              </label>
              <textarea
                id="post-detail-comment"
                rows="2"
                maxLength="1000"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add a thoughtful comment..."
                className="w-full rounded-xl border border-[#E8E4DA] bg-white px-4 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15"
              />
              {commentError && (
                <p role="alert" className="rounded-xl border border-[#F26744]/30 bg-[#FDECE8] px-3 py-2 text-xs text-[#B83B1D]">
                  {commentError}
                </p>
              )}
              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="accent"
                  className="bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
                  disabled={commentSaving || !commentText.trim()}
                >
                  {commentSaving ? 'Posting...' : 'Post comment'}
                </Button>
              </div>
            </form>
          ) : isAuthenticated ? (
            <p className="mt-3 text-sm text-[#4A5550]">
              Verify your email address to join the conversation.
            </p>
          ) : null}

          {comments.length === 0 ? (
            <p className="mt-5 rounded-2xl border border-dashed border-[#D8D2C5] bg-[#FAF8F3] px-5 py-6 text-center text-sm text-[#4A5550]">
              No comments yet.
            </p>
          ) : (
            <ul className="mt-5 space-y-3">
              {comments.map((comment) => {
                const commenterName = comment.author?.fullName || 'Traveller'
                return (
                  <li
                    key={comment.id}
                    className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {comment.author?.id ? (
                          <Link
                            to={`/users/${comment.author.id}`}
                            className="text-sm font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
                          >
                            {commenterName}
                          </Link>
                        ) : (
                          <span className="text-sm font-semibold text-[#14362B]">
                            {commenterName}
                          </span>
                        )}
                        <VerifiedBadges user={comment.author} compact />
                      </div>
                      {comment.createdAt && (
                        <span className="text-xs text-[#4A5550]">
                          {formatDateTime(comment.createdAt)}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#4A5550]">
                      {comment.content}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
