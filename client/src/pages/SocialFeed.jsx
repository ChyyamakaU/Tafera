import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Button } from '../components/common/Button'
import { VerifiedBadges } from '../components/common/VerifiedBadge'
import OnlineIndicator from '../components/common/OnlineIndicator'
import ShareButton from '../components/common/ShareButton'
import ReportModal from '../components/safety/ReportModal'
import BlockConfirmModal from '../components/safety/BlockConfirmModal'
import { buildAuthLinkWithRedirect } from '../utils/safeRedirect'
import { useAuth } from '../contexts/AuthContext'
import {
  createPost,
  createPostComment,
  deletePost,
  deletePostComment,
  deletePostImage,
  fetchFeedPosts,
  fetchPost,
  fetchPostComments,
  fetchSavedPosts,
  likePost,
  savePost,
  unlikePost,
  unsavePost,
  updatePost,
  updatePostComment,
  updatePostImage,
  uploadPostImage,
} from '../services/posts'
import { getErrorMessage } from '../services/errors'
import { fetchFeaturedDestinations } from '../services/destinations'
import { fetchPublicTrips } from '../services/trips'
import { fetchDiscoverTravellers, followUser } from '../services/users'
import { blockUser } from '../services/safety'

const MAX_POST_IMAGES = 10
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const ACCEPTED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const createPreviewUrl = (file) =>
  typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function'
    ? URL.createObjectURL(file)
    : ''

const revokePreviewUrl = (url) => {
  if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url)
  }
}

const validateSelectedPhotos = (files, existingCount) => {
  const list = Array.from(files || [])
  if (list.length === 0) return { accepted: [], error: null }

  if (existingCount + list.length > MAX_POST_IMAGES) {
    return {
      accepted: [],
      error: `You can attach at most ${MAX_POST_IMAGES} photos to a post.`,
    }
  }

  for (const file of list) {
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_BYTES) {
      return {
        accepted: [],
        error: 'Choose JPEG, PNG or WebP images no larger than 5 MB each.',
      }
    }
  }

  return {
    accepted: list.map((file, index) => ({
      localId: `${Date.now()}-${index}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: createPreviewUrl(file),
      altText: '',
    })),
    error: null,
  }
}

const inputClass =
  'w-full rounded-xl border border-[#E8E4DA] bg-white px-4 py-2.5 text-sm text-[#14362B] placeholder:text-[#4A5550]/60 transition-colors focus:border-[#14362B] focus:outline-none focus:ring-2 focus:ring-[#14362B]/15'

const formatDate = (value) => {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date)
}

function Author({ author }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Link
        to={`/users/${author.id}`}
        className="font-semibold text-[#14362B] transition-colors hover:text-[#F26744] hover:underline"
      >
        {author.fullName}
      </Link>
      <VerifiedBadges user={author} compact />
    </span>
  )
}

function HeartIcon({ filled }) {
  return (
    <svg
      className="h-4 w-4 shrink-0"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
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
      className="h-4 w-4 shrink-0"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.75"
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

function MapPinIcon({ className = 'h-4 w-4 shrink-0' }) {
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

function FeedSkeleton({ label = 'Loading feed' }) {
  return (
    <div className="space-y-5" aria-label={label} aria-busy="true">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 animate-pulse rounded-full bg-[#E1EFE6]" />
            <div className="space-y-2">
              <div className="h-4 w-32 animate-pulse rounded bg-[#E5DFD2]" />
              <div className="h-3 w-24 animate-pulse rounded bg-[#ECE7DC]" />
            </div>
          </div>
          <div className="mt-4 space-y-2">
            <div className="h-3.5 w-full animate-pulse rounded bg-[#F4F0E8]" />
            <div className="h-3.5 w-5/6 animate-pulse rounded bg-[#F4F0E8]" />
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-[#F0ECE3] pt-4">
            <div className="flex gap-2.5">
              <div className="h-8 w-16 animate-pulse rounded-full bg-[#ECE7DC]" />
              <div className="h-8 w-16 animate-pulse rounded-full bg-[#ECE7DC]" />
            </div>
            <div className="h-8 w-32 animate-pulse rounded-full bg-[#F4F0E8]" />
          </div>
        </div>
      ))}
    </div>
  )
}

function PostCard({
  post,
  user,
  isAuthenticated,
  canWrite,
  onPostUpdated,
  onPostDeleted,
  onUnsaveFromSavedView,
  onSelectLocation,
  onReportPost,
  onRequestBlockUser,
  showFollowButton = false,
  followingPending = false,
  onFollowAuthor,
  isHighlighted = false,
  autoOpenComments = 0,
}) {
  const [expanded, setExpanded] = useState(false)
  const [detail, setDetail] = useState(post)
  const [comments, setComments] = useState([])
  const [commentPagination, setCommentPagination] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [commentLoading, setCommentLoading] = useState(false)
  const [error, setError] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(post.content)
  const [editLocation, setEditLocation] = useState(post.location || '')
  const [editAltTexts, setEditAltTexts] = useState({})
  const [editNewPhotos, setEditNewPhotos] = useState([])
  const [editImageError, setEditImageError] = useState(null)
  const [removingImageId, setRemovingImageId] = useState(null)
  const [commentText, setCommentText] = useState('')
  const [saving, setSaving] = useState(false)
  const [editingCommentId, setEditingCommentId] = useState(null)
  const [editingCommentText, setEditingCommentText] = useState('')
  const editNewPhotosRef = useRef([])
  editNewPhotosRef.current = editNewPhotos
  const [likeState, setLikeState] = useState(() => ({
    isLiked: Boolean(post.isLiked),
    likeCount: Number(post.likeCount) || 0,
  }))
  const [isSaved, setIsSaved] = useState(() => Boolean(post.isSaved))
  const [likePending, setLikePending] = useState(false)
  const [savePending, setSavePending] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)
  const isOwner = user?.id === post.author?.id

  useEffect(() => {
    if (!menuOpen) return undefined
    const handleOutside = (event) => {
      if (!menuRef.current?.contains(event.target)) setMenuOpen(false)
    }
    const handleEsc = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [menuOpen])

  useEffect(() => {
    setDetail(post)
  }, [post])

  useEffect(() => {
    if (!likePending) {
      setLikeState({
        isLiked: Boolean(post.isLiked),
        likeCount: Number(post.likeCount) || 0,
      })
    }
  }, [post.isLiked, post.likeCount, likePending])

  useEffect(() => {
    if (!savePending) {
      setIsSaved(Boolean(post.isSaved))
    }
  }, [post.isSaved, savePending])

  const toggleLike = async () => {
    if (!canWrite || likePending) return
    const previous = likeState
    const nextLiked = !previous.isLiked
    const optimistic = {
      isLiked: nextLiked,
      likeCount: Math.max(0, previous.likeCount + (nextLiked ? 1 : -1)),
    }
    setLikePending(true)
    setActionError(null)
    setLikeState(optimistic)
    onPostUpdated({ ...detail, ...optimistic })
    try {
      const result = nextLiked
        ? await likePost(post.id)
        : await unlikePost(post.id)
      const reconciled = {
        isLiked: Boolean(result?.liked ?? nextLiked),
        likeCount: Number(result?.likeCount ?? optimistic.likeCount) || 0,
      }
      setLikeState(reconciled)
      onPostUpdated({ ...detail, ...reconciled })
    } catch (err) {
      setLikeState(previous)
      onPostUpdated({ ...detail, ...previous })
      setActionError(getErrorMessage(err))
    } finally {
      setLikePending(false)
    }
  }

  const toggleSave = async () => {
    if (!canWrite || savePending) return
    const previousSaved = isSaved
    const nextSaved = !previousSaved
    setActionError(null)

    if (!nextSaved && onUnsaveFromSavedView) {
      onUnsaveFromSavedView(post)
      return
    }

    setSavePending(true)
    setIsSaved(nextSaved)
    onPostUpdated({ ...detail, isSaved: nextSaved })
    try {
      const result = nextSaved
        ? await savePost(post.id)
        : await unsavePost(post.id)
      const reconciledSaved = Boolean(result?.saved ?? nextSaved)
      setIsSaved(reconciledSaved)
      onPostUpdated({ ...detail, isSaved: reconciledSaved })
    } catch (err) {
      setIsSaved(previousSaved)
      onPostUpdated({ ...detail, isSaved: previousSaved })
      setActionError(getErrorMessage(err))
    } finally {
      setSavePending(false)
    }
  }

  const autoOpenedCommentsRef = useRef(0)

  const loadComments = useCallback(async (page = 1) => {
    setCommentLoading(true)
    setError(null)
    try {
      const result = await fetchPostComments(post.id, { page })
      setComments((current) =>
        page === 1 ? result.comments : [...current, ...result.comments],
      )
      setCommentPagination(result.pagination)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setCommentLoading(false)
    }
  }, [post.id])

  useEffect(() => {
    if (!autoOpenComments || autoOpenedCommentsRef.current === autoOpenComments) return
    autoOpenedCommentsRef.current = autoOpenComments
    setExpanded(true)
    loadComments(1)
  }, [autoOpenComments, loadComments])

  const toggleDetails = async () => {
    if (expanded) {
      setExpanded(false)
      return
    }
    setExpanded(true)
    setDetailLoading(true)
    setError(null)
    try {
      const latest = await fetchPost(post.id)
      setDetail(latest)
      setEditText(latest.content)
      const result = await fetchPostComments(post.id)
      setComments(result.comments)
      setCommentPagination(result.pagination)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setDetailLoading(false)
    }
  }

  useEffect(() => () => {
    for (const item of editNewPhotosRef.current) revokePreviewUrl(item.previewUrl)
  }, [])

  const clearEditNewPhotos = () => {
    for (const item of editNewPhotosRef.current) revokePreviewUrl(item.previewUrl)
    setEditNewPhotos([])
  }

  const openEditor = () => {
    const nextEditing = !editing
    if (nextEditing) {
      setEditText(detail.content)
      setEditLocation(detail.location || '')
      setEditAltTexts(
        Object.fromEntries(
          (detail.images || []).map((image) => [image.id, image.altText || '']),
        ),
      )
      setEditImageError(null)
    } else {
      clearEditNewPhotos()
      setEditImageError(null)
    }
    setEditing(nextEditing)
  }

  const handleRemoveExistingImage = async (imageId) => {
    setRemovingImageId(imageId)
    setEditImageError(null)
    try {
      await deletePostImage(post.id, imageId)
      const nextImages = (detail.images || []).filter((image) => image.id !== imageId)
      const updated = { ...detail, images: nextImages }
      setDetail(updated)
      onPostUpdated(updated)
      setEditAltTexts((current) => {
        const next = { ...current }
        delete next[imageId]
        return next
      })
    } catch (err) {
      setEditImageError(getErrorMessage(err))
    } finally {
      setRemovingImageId(null)
    }
  }

  const savePost = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setEditImageError(null)
    try {
      const nextLocation = editLocation.trim()
      const prevLocation = (detail.location || '').trim()
      const updatePayload = { content: editText.trim() }
      if (nextLocation !== prevLocation) {
        updatePayload.location = nextLocation || null
      }
      let updated = await updatePost(post.id, updatePayload)
      const currentImages = Array.isArray(updated.images) ? [...updated.images] : [...(detail.images || [])]
      const updatedImages = []

      for (const image of currentImages) {
        const nextAlt = (editAltTexts[image.id] ?? image.altText ?? '').trim()
        const prevAlt = (image.altText ?? '').trim()
        if (nextAlt !== prevAlt) {
          const savedImage = await updatePostImage(post.id, image.id, {
            altText: nextAlt || null,
          })
          updatedImages.push({ ...image, ...savedImage })
        } else {
          updatedImages.push(image)
        }
      }

      const uploadedImages = []
      const failedUploads = []
      for (const item of editNewPhotos) {
        try {
          const createdImage = await uploadPostImage(post.id, item.file, item.altText.trim())
          uploadedImages.push(createdImage)
        } catch (uploadErr) {
          failedUploads.push(getErrorMessage(uploadErr))
        }
      }

      updated = {
        ...updated,
        images: [...updatedImages, ...uploadedImages],
      }
      setDetail(updated)
      onPostUpdated(updated)
      clearEditNewPhotos()
      if (failedUploads.length > 0) {
        setEditImageError(`Post changes were saved, but ${failedUploads.length} photo(s) failed to upload: ${failedUploads[0]}`)
      } else {
        setEditing(false)
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const removePost = async () => {
    if (!window.confirm('Delete this post? This also deletes its comments.')) return
    setSaving(true)
    setError(null)
    try {
      await deletePost(post.id)
      onPostDeleted(post.id)
    } catch (err) {
      setError(getErrorMessage(err))
      setSaving(false)
    }
  }

  const submitComment = async (event) => {
    event.preventDefault()
    if (!commentText.trim()) return
    setSaving(true)
    setError(null)
    try {
      const comment = await createPostComment(post.id, commentText.trim())
      setComments((current) => [...current, comment])
      setCommentText('')
      setCommentPagination((current) => current && {
        ...current,
        total: current.total + 1,
      })
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const saveComment = async (event, commentId) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const updated = await updatePostComment(
        post.id,
        commentId,
        editingCommentText.trim(),
      )
      setComments((current) => current.map((comment) =>
        comment.id === commentId ? updated : comment,
      ))
      setEditingCommentId(null)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const removeComment = async (commentId) => {
    if (!window.confirm('Delete this comment?')) return
    setSaving(true)
    setError(null)
    try {
      await deletePostComment(post.id, commentId)
      setComments((current) => current.filter((comment) => comment.id !== commentId))
      setCommentPagination((current) => current && ({
        ...current,
        total: Math.max(0, current.total - 1),
      }))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <article
      data-post-id={post.id}
      className={`rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm transition-all duration-300 sm:p-6 ${isHighlighted ? 'ring-2 ring-emerald-500/60' : ''}`}
    >
      <header className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative inline-flex shrink-0">
            {post.author?.profileImage ? (
              <img
                src={post.author.profileImage}
                alt=""
                className="h-11 w-11 rounded-full object-cover ring-1 ring-[#E8E4DA]"
              />
            ) : (
              <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E1EFE6] text-sm font-semibold text-[#14362B]">
                {post.author?.fullName?.slice(0, 1) || '?'}
              </span>
            )}
            <OnlineIndicator isOnline={Boolean(post.author?.isOnline)} />
          </span>
          <div className="min-w-0">
            <Author author={post.author} />
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="text-xs text-[#4A5550]">
                <time dateTime={post.createdAt}>{formatDate(post.createdAt)}</time>
                {post.updatedAt !== post.createdAt && ' · edited'}
              </p>
              {detail.location && (
                <button
                  type="button"
                  onClick={() => onSelectLocation?.(detail.location)}
                  aria-label={`Filter stories by location ${detail.location}`}
                  className="inline-flex items-center gap-1 rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#14362B] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20"
                >
                  <MapPinIcon className="h-3 w-3 shrink-0" />
                  <span className="max-w-[12rem] truncate">{detail.location}</span>
                </button>
              )}
            </div>
          </div>
        </div>
        {isOwner && canWrite ? (
          <div className="flex shrink-0 gap-1.5">
            <Button
              variant="outline"
              size="sm"
              className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              disabled={saving}
              onClick={openEditor}
            >
              {editing ? 'Cancel' : 'Edit'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
              disabled={saving}
              onClick={removePost}
            >
              Delete
            </Button>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-1.5">
            {showFollowButton && canWrite && !isOwner && post.author?.id && !post.isFollowingAuthor && (
              <button
                type="button"
                disabled={followingPending}
                onClick={() => onFollowAuthor?.(post.author.id)}
                aria-label={`Follow ${post.author.fullName}`}
                className="shrink-0 rounded-full border border-[#14362B]/20 bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#14362B] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 disabled:opacity-50"
              >
                {followingPending ? 'Following...' : 'Follow'}
              </button>
            )}
            {isAuthenticated && !isOwner && post.author?.id && post.author?.username !== 'tafera' && (
              <div ref={menuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((prev) => !prev)}
                  aria-label="More options"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#4A5550] transition-colors hover:bg-[#FAF8F3] hover:text-[#14362B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20"
                >
                  <span aria-hidden="true" className="text-sm font-bold leading-none tracking-widest">•••</span>
                </button>
                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 top-full z-30 mt-1.5 w-44 overflow-hidden rounded-2xl border border-[#E8E4DA] bg-white py-1.5 shadow-md"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        onReportPost?.(post)
                      }}
                      className="block w-full px-4 py-2 text-left text-xs font-medium text-[#14362B] transition-colors hover:bg-[#FAF8F3]"
                    >
                      Report post
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        onRequestBlockUser?.(post.author)
                      }}
                      className="block w-full px-4 py-2 text-left text-xs font-semibold text-[#B83B1D] transition-colors hover:bg-[#FDECE8]"
                    >
                      Block user
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {editing ? (
        <form className="mt-4 space-y-3.5" onSubmit={savePost}>
          <label className="sr-only" htmlFor={`edit-post-${post.id}`}>Edit post</label>
          <textarea id={`edit-post-${post.id}`} className={inputClass} rows="4" maxLength="5000" required value={editText} onChange={(event) => setEditText(event.target.value)} />
          <div className="relative flex items-center">
            <label className="sr-only" htmlFor={`edit-post-location-${post.id}`}>Edit destination</label>
            <span className="pointer-events-none absolute left-3.5 text-[#4A5550]">
              <MapPinIcon className="h-4 w-4 shrink-0" />
            </span>
            <input
              id={`edit-post-location-${post.id}`}
              type="text"
              maxLength="100"
              placeholder="Add destination (e.g., Lagos, Obudu, Zanzibar)"
              value={editLocation}
              onChange={(event) => setEditLocation(event.target.value)}
              className={`${inputClass} pl-10 text-sm`}
            />
          </div>

          {editImageError && (
            <div role="alert" className="rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] p-3 text-xs text-[#B83B1D]">
              {editImageError}
            </div>
          )}

          {(detail.images?.length > 0 || editNewPhotos.length > 0) && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-[#4A5550]">
                Photos ({(detail.images?.length || 0) + editNewPhotos.length}/{MAX_POST_IMAGES})
              </p>
              <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {(detail.images || []).map((image, index) => (
                  <li key={image.id} className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-3">
                    <div className="flex items-start gap-2.5">
                      <img src={image.imageUrl} alt={editAltTexts[image.id] || image.altText || `Post photo ${index + 1}`} className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <label className="sr-only" htmlFor={`edit-alt-${image.id}`}>Alt text for photo {index + 1}</label>
                        <input
                          id={`edit-alt-${image.id}`}
                          type="text"
                          maxLength="255"
                          placeholder="Alt text (optional)"
                          value={editAltTexts[image.id] ?? ''}
                          onChange={(event) => setEditAltTexts((current) => ({ ...current, [image.id]: event.target.value }))}
                          className="w-full rounded-lg border border-[#E8E4DA] bg-white px-2.5 py-1 text-xs text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-1 focus:ring-[#14362B]/20"
                        />
                        <button
                          type="button"
                          disabled={removingImageId === image.id || saving}
                          onClick={() => handleRemoveExistingImage(image.id)}
                          className="text-xs font-semibold text-[#B83B1D] hover:underline disabled:opacity-50"
                        >
                          {removingImageId === image.id ? 'Removing...' : 'Remove photo'}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
                {editNewPhotos.map((item, index) => (
                  <li key={item.localId} className="rounded-2xl border border-dashed border-[#D8D2C5] bg-[#FAF8F3] p-3">
                    <div className="flex items-start gap-2.5">
                      {item.previewUrl ? (
                        <img src={item.previewUrl} alt={item.altText || `New photo ${index + 1}`} className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                      ) : (
                        <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white text-xs text-[#4A5550]">Photo</span>
                      )}
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <label className="sr-only" htmlFor={`edit-new-alt-${item.localId}`}>Alt text for new photo {index + 1}</label>
                        <input
                          id={`edit-new-alt-${item.localId}`}
                          type="text"
                          maxLength="255"
                          placeholder="Alt text (optional)"
                          value={item.altText}
                          onChange={(event) => setEditNewPhotos((current) => current.map((entry) => entry.localId === item.localId ? { ...entry, altText: event.target.value } : entry))}
                          className="w-full rounded-lg border border-[#E8E4DA] bg-white px-2.5 py-1 text-xs text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-1 focus:ring-[#14362B]/20"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => {
                            revokePreviewUrl(item.previewUrl)
                            setEditNewPhotos((current) => current.filter((entry) => entry.localId !== item.localId))
                          }}
                          className="text-xs font-semibold text-[#B83B1D] hover:underline"
                        >
                          Remove queued photo
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(detail.images?.length || 0) + editNewPhotos.length < MAX_POST_IMAGES && (
            <div className="rounded-2xl border-2 border-dashed border-[#D8D2C5] bg-[#FAF8F3] p-3.5">
              <label className="block text-xs font-semibold text-[#14362B]">
                Add photos <span className="font-normal text-[#4A5550]">(up to {MAX_POST_IMAGES} total, JPEG/PNG/WebP, max 5 MB each)</span>
                <input
                  aria-label="Add photos to post"
                  className="mt-2 block w-full text-xs font-normal text-[#4A5550] file:mr-3 file:rounded-full file:border file:border-[#E8E4DA] file:bg-white file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-[#14362B] hover:file:bg-[#14362B] hover:file:text-white"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  disabled={saving}
                  onChange={(event) => {
                    const { accepted, error: validationError } = validateSelectedPhotos(
                      event.target.files,
                      (detail.images?.length || 0) + editNewPhotos.length,
                    )
                    event.target.value = ''
                    if (validationError) {
                      setEditImageError(validationError)
                      return
                    }
                    setEditImageError(null)
                    setEditNewPhotos((current) => [...current, ...accepted])
                  }}
                />
              </label>
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <Button
              type="submit"
              variant="accent"
              className="bg-[#F26744] px-5 text-white shadow-sm hover:bg-[#DF5633]"
              disabled={saving || !editText.trim()}
            >
              {saving ? 'Saving...' : 'Save changes'}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              onClick={openEditor}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <p className="mt-4 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[#14362B]">{detail.content}</p>
      )}

      {!editing && detail.images?.length > 0 && (
        <div className={`mt-4 grid gap-2.5 ${detail.images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {detail.images.map((image) => (
            <img
              key={image.id}
              src={image.imageUrl}
              alt={image.altText || 'Travel photo shared with this post'}
              className="max-h-96 w-full rounded-2xl border border-[#E8E4DA] object-cover"
              loading="lazy"
            />
          ))}
        </div>
      )}

      {detail.destination && (
        <Link
          to={`/destinations/${detail.destination.slug}`}
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold text-[#14362B] transition-colors hover:bg-[#14362B] hover:text-white"
        >
          <MapPinIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{detail.destination.name}</span>
        </Link>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#F0ECE3] pt-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleLike}
            disabled={!canWrite || likePending}
            aria-pressed={canWrite ? likeState.isLiked : undefined}
            aria-label={
              canWrite
                ? likeState.isLiked
                  ? 'Unlike post'
                  : 'Like post'
                : isAuthenticated
                  ? 'Verify your email to like posts'
                  : 'Sign in to like posts'
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F26744]/30 disabled:cursor-not-allowed disabled:opacity-60 ${
              likeState.isLiked
                ? 'border-[#F26744]/40 bg-[#FDECE8] text-[#F26744]'
                : 'border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#F26744]/40 hover:text-[#F26744]'
            }`}
          >
            <HeartIcon filled={likeState.isLiked} />
            <span>{likeState.likeCount}</span>
          </button>

          <button
            type="button"
            onClick={toggleSave}
            disabled={!canWrite || savePending}
            aria-pressed={canWrite ? isSaved : undefined}
            aria-label={
              canWrite
                ? isSaved
                  ? 'Remove saved post'
                  : 'Save post'
                : isAuthenticated
                  ? 'Verify your email to save posts'
                  : 'Sign in to save posts'
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 disabled:cursor-not-allowed disabled:opacity-60 ${
              isSaved
                ? 'border-[#14362B]/20 bg-[#E1EFE6] text-[#14362B]'
                : 'border-[#E8E4DA] bg-white text-[#4A5550] hover:border-[#14362B]/30 hover:text-[#14362B]'
            }`}
          >
            <BookmarkIcon filled={isSaved} />
            <span>{isSaved ? 'Saved' : 'Save'}</span>
          </button>

          <ShareButton
            url={`/share/posts/${encodeURIComponent(detail.id)}`}
            title={
              detail.location
                ? `${detail.author?.fullName || 'Traveller'} in ${detail.location} — Tafera`
                : `${detail.author?.fullName || 'Traveller'} on Tafera`
            }
            text={String(detail.content || '').slice(0, 140)}
            ariaLabel={`Share ${detail.author?.fullName || 'this'} post`}
          />

          <span className="ml-1 text-xs font-medium text-[#4A5550]">
            {expanded ? `${commentPagination?.total ?? comments.length} comments` : 'Comments'}
          </span>
        </div>

        <Button
          variant="outline"
          size="sm"
          className="border-[#E8E4DA] bg-[#FAF8F3] text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
          onClick={toggleDetails}
        >
          {expanded ? 'Hide details' : 'View post and comments'}
        </Button>
      </div>

      {actionError && (
        <div role="alert" className="mt-3 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] p-3 text-xs text-[#B83B1D]">
          {actionError}
        </div>
      )}

      {expanded && (
        <section className="mt-5 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4 sm:p-5" aria-label={`Details and comments for ${post.author?.fullName}'s post`}>
          {detailLoading && <p className="text-sm text-[#4A5550]">Loading post and comments...</p>}
          {error && <div role="alert" className="mb-3 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] p-3 text-sm text-[#B83B1D]">{error}</div>}
          {!detailLoading && (
            <>
              <h3 className="mb-3 font-heading text-base font-semibold text-[#14362B]">Comments ({commentPagination?.total ?? comments.length})</h3>
              {comments.length === 0 ? (
                <p className="mb-4 text-sm text-[#4A5550]">No comments yet.</p>
              ) : (
                <ul className="space-y-3">
                  {comments.map((comment) => (
                    <li key={comment.id} className="rounded-2xl border border-[#E8E4DA] bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <Author author={comment.author} />
                          <time className="ml-2 text-xs text-[#4A5550]" dateTime={comment.createdAt}>{formatDate(comment.createdAt)}</time>
                        </div>
                        {user?.id === comment.author?.id && canWrite && !editingCommentId && (
                          <div className="flex gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-[#4A5550] hover:bg-[#FAF8F3] hover:text-[#14362B]"
                              onClick={() => { setEditingCommentId(comment.id); setEditingCommentText(comment.content) }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-[#B83B1D] hover:bg-[#FDECE8] hover:text-[#B83B1D]"
                              disabled={saving}
                              onClick={() => removeComment(comment.id)}
                            >
                              Delete
                            </Button>
                          </div>
                        )}
                      </div>
                      {editingCommentId === comment.id ? (
                        <form className="mt-2.5 space-y-2.5" onSubmit={(event) => saveComment(event, comment.id)}>
                          <label className="sr-only" htmlFor={`edit-comment-${comment.id}`}>Edit comment</label>
                          <textarea id={`edit-comment-${comment.id}`} className={inputClass} rows="2" maxLength="1000" required value={editingCommentText} onChange={(event) => setEditingCommentText(event.target.value)} />
                          <div className="flex gap-2">
                            <Button
                              type="submit"
                              size="sm"
                              variant="accent"
                              className="bg-[#F26744] text-white hover:bg-[#DF5633]"
                              disabled={saving || !editingCommentText.trim()}
                            >
                              Save
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                              onClick={() => setEditingCommentId(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#4A5550]">{comment.content}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {commentPagination?.hasNextPage && (
                <Button
                  className="mt-3 border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  size="sm"
                  variant="outline"
                  disabled={commentLoading}
                  onClick={() => loadComments(commentPagination.page + 1)}
                >
                  {commentLoading ? 'Loading...' : 'Load more comments'}
                </Button>
              )}
              {canWrite ? (
                <form className="mt-4 space-y-2.5" onSubmit={submitComment}>
                  <label className="sr-only" htmlFor={`new-comment-${post.id}`}>Write a comment</label>
                  <textarea id={`new-comment-${post.id}`} className={inputClass} rows="2" maxLength="1000" placeholder="Write a comment..." value={commentText} onChange={(event) => setCommentText(event.target.value)} required />
                  <Button
                    type="submit"
                    size="sm"
                    variant="accent"
                    className="bg-[#F26744] px-5 text-white shadow-sm hover:bg-[#DF5633]"
                    disabled={saving || !commentText.trim()}
                  >
                    {saving ? 'Posting...' : 'Comment'}
                  </Button>
                </form>
              ) : (
                <p className="mt-4 text-sm text-[#4A5550]">Verify your email to join the conversation.</p>
              )}
            </>
          )}
        </section>
      )}
    </article>
  )
}

export default function SocialFeed() {
  const { user, isAuthenticated, isEmailVerified, isLoading: authLoading } = useAuth()
  const navigate = useNavigate()
  const routerLocation = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const canWrite = isAuthenticated && isEmailVerified
  const targetPostId = searchParams.get('post')?.trim() || ''
  const shouldOpenComments = searchParams.get('openComments') === '1'

  // Redirect newly verified members who haven't completed onboarding yet once to /onboarding.
  useEffect(() => {
    if (canWrite && user?.onboardingCompleted === false) {
      const currentTarget = routerLocation.search
        ? `${routerLocation.pathname}${routerLocation.search}`
        : null
      navigate(buildAuthLinkWithRedirect('/onboarding', currentTarget), {
        replace: true,
      })
    }
  }, [
    canWrite,
    user?.onboardingCompleted,
    navigate,
    routerLocation.pathname,
    routerLocation.search,
  ])
  const activeLocation = searchParams.get('location')?.trim() || ''
  const rawTab = searchParams.get('tab')
  const activeTab =
    canWrite && !targetPostId && rawTab === 'saved'
      ? 'saved'
      : rawTab === 'discover' || (activeLocation && rawTab !== 'following')
        ? 'discover'
        : 'following'
  const feedTab = activeTab === 'discover' ? 'discover' : 'following'

  const [posts, setPosts] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const [highlightedPostId, setHighlightedPostId] = useState(null)
  const [autoOpenTarget, setAutoOpenTarget] = useState(null)
  const [followingUserIds, setFollowingUserIds] = useState({})
  const [reportTarget, setReportTarget] = useState(null)
  const [blockTarget, setBlockTarget] = useState(null)
  const [blockBusy, setBlockBusy] = useState(false)
  const [blockError, setBlockError] = useState(null)
  const feedRequestId = useRef(0)
  const highlightTimerRef = useRef(null)
  const postsRef = useRef(posts)
  postsRef.current = posts

  const [savedPosts, setSavedPosts] = useState([])
  const [savedPagination, setSavedPagination] = useState(null)
  const [savedPage, setSavedPage] = useState(1)
  const [savedLoading, setSavedLoading] = useState(false)
  const [savedLoadingMore, setSavedLoadingMore] = useState(false)
  const [savedError, setSavedError] = useState(null)
  const savedRequestId = useRef(0)

  const [composerOpen, setComposerOpen] = useState(false)
  const [content, setContent] = useState('')
  const [location, setLocation] = useState('')
  const [postPhotos, setPostPhotos] = useState([])
  const [uploadStatus, setUploadStatus] = useState('')
  const [posting, setPosting] = useState(false)
  const [discovery, setDiscovery] = useState({ destinations: [], groups: [], travellers: [] })
  const postPhotosRef = useRef([])
  postPhotosRef.current = postPhotos
  const composerTextareaRef = useRef(null)
  const composerFileInputRef = useRef(null)
  const pendingPhotoPickRef = useRef(false)

  const openComposer = useCallback(({ triggerPhotoPicker = false } = {}) => {
    pendingPhotoPickRef.current = triggerPhotoPicker
    setError(null)
    setComposerOpen(true)
  }, [])

  const closeComposer = useCallback(() => {
    if (posting) return
    pendingPhotoPickRef.current = false
    setComposerOpen(false)
  }, [posting])

  useEffect(() => {
    if (!composerOpen) return undefined

    if (pendingPhotoPickRef.current) {
      pendingPhotoPickRef.current = false
      composerFileInputRef.current?.click()
    } else {
      composerTextareaRef.current?.focus()
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !posting) {
        setComposerOpen(false)
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [composerOpen, posting])

  useEffect(() => () => {
    for (const item of postPhotosRef.current) revokePreviewUrl(item.previewUrl)
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
  }, [])

  useEffect(() => {
    if (!isAuthenticated) {
      setDiscovery({ destinations: [], groups: [], travellers: [] })
      return
    }
    let active = true
    Promise.allSettled([
      fetchFeaturedDestinations(3),
      fetchPublicTrips({ page: 1, limit: 6 }),
      fetchDiscoverTravellers(20),
    ]).then(([destinationsResult, groupsResult, travellersResult]) => {
      if (!active) return
      setDiscovery({
        destinations: destinationsResult.status === 'fulfilled' ? destinationsResult.value : [],
        groups: groupsResult.status === 'fulfilled'
          ? (groupsResult.value.trips || []).filter((trip) => trip.tripType === 'group').slice(0, 3)
          : [],
        travellers: travellersResult.status === 'fulfilled' ? travellersResult.value : [],
      })
    })
    return () => { active = false }
  }, [isAuthenticated])

  const loadFeed = useCallback(async (requestedPage = 1, append = false, requestedTab = feedTab, requestedLocation = activeLocation) => {
    if (!isAuthenticated) {
      setPosts([])
      setPagination(null)
      setLoading(false)
      return
    }
    const requestId = ++feedRequestId.current
    if (append) setLoadingMore(true)
    else setLoading(true)
    setError(null)
    try {
      const params = { tab: requestedTab, page: requestedPage }
      if (requestedLocation) params.location = requestedLocation
      const result = await fetchFeedPosts(params)
      if (requestId !== feedRequestId.current) return
      setPosts((current) => {
        if (!append) return result.posts
        const byId = new Map(current.map((post) => [post.id, post]))
        for (const post of result.posts) byId.set(post.id, post)
        return [...byId.values()].sort((a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        )
      })
      setPagination(result.pagination)
      setPage(requestedPage)
    } catch (err) {
      if (requestId !== feedRequestId.current) return
      setError(getErrorMessage(err))
    } finally {
      if (requestId === feedRequestId.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }, [isAuthenticated, feedTab, activeLocation])

  const loadSavedPosts = useCallback(async (requestedPage = 1, append = false) => {
    if (!canWrite) {
      setSavedPosts([])
      setSavedPagination(null)
      setSavedLoading(false)
      return
    }
    const requestId = ++savedRequestId.current
    if (append) setSavedLoadingMore(true)
    else setSavedLoading(true)
    setSavedError(null)
    try {
      const result = await fetchSavedPosts({ page: requestedPage, limit: 20 })
      if (requestId !== savedRequestId.current) return
      setSavedPosts((current) => {
        if (!append) return result.posts
        const byId = new Map(current.map((item) => [item.id, item]))
        for (const item of result.posts) byId.set(item.id, item)
        return [...byId.values()]
      })
      setSavedPagination(result.pagination)
      setSavedPage(requestedPage)
    } catch (err) {
      if (requestId !== savedRequestId.current) return
      setSavedError(getErrorMessage(err))
    } finally {
      if (requestId === savedRequestId.current) {
        setSavedLoading(false)
        setSavedLoadingMore(false)
      }
    }
  }, [canWrite])

  useEffect(() => {
    if (!authLoading && activeTab !== 'saved') {
      loadFeed(1, false, feedTab, activeLocation)
    }
  }, [authLoading, activeTab, feedTab, activeLocation, loadFeed])

  useEffect(() => {
    if (!authLoading && activeTab === 'saved') {
      loadSavedPosts(1, false)
    }
  }, [authLoading, activeTab, loadSavedPosts])

  useEffect(() => {
    if (authLoading || loading || !isAuthenticated || !targetPostId) return undefined
    let active = true

    const focusTargetPost = async () => {
      let resolved = postsRef.current.some((item) => item.id === targetPostId)
      if (!resolved) {
        try {
          const fetched = await fetchPost(targetPostId)
          if (!active) return
          if (fetched?.id) {
            setPosts((current) => [fetched, ...current.filter((item) => item.id !== fetched.id)])
            resolved = true
          }
        } catch {
          // If the post is unavailable or deleted, leave the rest of the feed intact.
        }
      }
      if (!active) return
      if (resolved) {
        setHighlightedPostId(targetPostId)
        if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current)
        highlightTimerRef.current = setTimeout(() => {
          setHighlightedPostId((current) => (current === targetPostId ? null : current))
        }, 2500)
        if (shouldOpenComments) {
          setAutoOpenTarget((current) => ({
            postId: targetPostId,
            nonce: (current?.nonce || 0) + 1,
          }))
        }
      }
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev)
        next.delete('post')
        next.delete('openComments')
        if (next.get('tab') === 'saved') next.delete('tab')
        return next
      }, { replace: true })
    }

    focusTargetPost()
    return () => { active = false }
  }, [authLoading, loading, isAuthenticated, targetPostId, shouldOpenComments, setSearchParams])

  useEffect(() => {
    if (!highlightedPostId) return
    const articles = document.querySelectorAll('article[data-post-id]')
    for (const article of articles) {
      if (article.getAttribute('data-post-id') === highlightedPostId) {
        if (typeof article.scrollIntoView === 'function') {
          article.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }
        break
      }
    }
  }, [highlightedPostId, posts.length])

  const selectTab = (nextTab) => {
    const nextParams = new URLSearchParams(searchParams)
    if (nextTab === 'saved' || nextTab === 'discover') nextParams.set('tab', nextTab)
    else nextParams.delete('tab')
    if (nextTab !== 'discover') nextParams.delete('location')
    setSearchParams(nextParams, { replace: true })
  }

  const selectLocationFilter = (nextLocation) => {
    const trimmed = (nextLocation || '').trim()
    const nextParams = new URLSearchParams(searchParams)
    if (trimmed) {
      nextParams.set('tab', 'discover')
      nextParams.set('location', trimmed)
    } else {
      nextParams.delete('location')
    }
    setSearchParams(nextParams, { replace: true })
  }

  const handleFollowTraveller = async (targetUserId) => {
    if (!canWrite || !targetUserId || targetUserId === user?.id || followingUserIds[targetUserId]) {
      return
    }
    setFollowingUserIds((current) => ({ ...current, [targetUserId]: true }))
    setError(null)
    try {
      await followUser(targetUserId)
      setPosts((current) =>
        current.map((item) =>
          item.author?.id === targetUserId
            ? { ...item, isFollowingAuthor: true }
            : item,
        ),
      )
      setDiscovery((current) => ({
        ...current,
        travellers: (current.travellers || []).filter((person) => person.id !== targetUserId),
      }))
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setFollowingUserIds((current) => {
        const next = { ...current }
        delete next[targetUserId]
        return next
      })
    }
  }

  const removeBlockedUserContent = (blockedUserId) => {
    setPosts((current) => current.filter((item) => item.author?.id !== blockedUserId))
    setSavedPosts((current) => current.filter((item) => item.author?.id !== blockedUserId))
    setDiscovery((current) => ({
      ...current,
      travellers: (current.travellers || []).filter((person) => person.id !== blockedUserId),
    }))
  }

  const handleConfirmBlock = async () => {
    if (!blockTarget?.id || blockBusy) return
    setBlockBusy(true)
    setBlockError(null)
    try {
      await blockUser(blockTarget.id)
      removeBlockedUserContent(blockTarget.id)
      setBlockTarget(null)
    } catch (err) {
      setBlockError(getErrorMessage(err))
    } finally {
      setBlockBusy(false)
    }
  }

  const submitPost = async (event) => {
    event.preventDefault()
    if (!content.trim()) return
    setPosting(true)
    setError(null)
    setUploadStatus('')
    try {
      const trimmedLocation = location.trim()
      const createPayload = { content: content.trim() }
      if (trimmedLocation) createPayload.location = trimmedLocation
      let post = await createPost(createPayload)
      setPosts((current) => [post, ...current.filter((item) => item.id !== post.id)])
      if (postPhotos.length > 0) {
        const failed = []
        let uploadedCount = 0
        for (let index = 0; index < postPhotos.length; index += 1) {
          const item = postPhotos[index]
          setUploadStatus(`Uploading photo ${index + 1} of ${postPhotos.length}...`)
          try {
            await uploadPostImage(post.id, item.file, item.altText.trim())
            uploadedCount += 1
          } catch (photoError) {
            failed.push(getErrorMessage(photoError))
          }
        }
        if (uploadedCount > 0) {
          try {
            post = await fetchPost(post.id)
          } catch {
            // Keep the created post visible even if refetch fails.
          }
        }
        if (failed.length > 0) {
          setError(`Your post was published, but ${failed.length} photo(s) could not be uploaded: ${failed[0]}`)
        }
      }
      // The following feed excludes authors the user does not follow (including
      // potentially the current user); show the successful post immediately.
      setPosts((current) => [post, ...current.filter((item) => item.id !== post.id)])
      setContent('')
      setLocation('')
      for (const item of postPhotos) revokePreviewUrl(item.previewUrl)
      setPostPhotos([])
      setComposerOpen(false)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setUploadStatus('')
      setPosting(false)
    }
  }

  const updateInFeed = (updated) => {
    setPosts((current) => current.map((post) => post.id === updated.id ? updated : post))
    setSavedPosts((current) => current.map((post) => post.id === updated.id ? updated : post))
  }

  const handleUnsaveFromSavedView = async (targetPost) => {
    const previousIndex = savedPosts.findIndex((item) => item.id === targetPost.id)
    setSavedError(null)
    setSavedPosts((current) => current.filter((item) => item.id !== targetPost.id))
    setPosts((current) =>
      current.map((item) => item.id === targetPost.id ? { ...item, isSaved: false } : item),
    )
    try {
      await unsavePost(targetPost.id)
    } catch (err) {
      setSavedPosts((current) => {
        if (current.some((item) => item.id === targetPost.id)) return current
        const next = [...current]
        const insertAt = previousIndex >= 0 ? Math.min(previousIndex, next.length) : 0
        next.splice(insertAt, 0, { ...targetPost, isSaved: true })
        return next
      })
      setPosts((current) =>
        current.map((item) => item.id === targetPost.id ? { ...item, isSaved: true } : item),
      )
      setSavedError(getErrorMessage(err))
    }
  }

  if (authLoading) {
    return (
      <div className="min-h-svh bg-[#FAF8F3] py-12">
        <div className="app-container text-center text-sm text-[#4A5550] sm:py-16">
          Checking your session...
        </div>
      </div>
    )
  }

  return (
    <div className={`app-container grid grid-cols-1 gap-6 bg-[#FAF8F3] py-4 sm:py-6 lg:gap-8 ${isAuthenticated ? 'lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px]' : ''}`}>
      <div className="min-w-0">
      <header className="mb-6 sm:mb-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 font-nav text-xs font-semibold uppercase tracking-widest text-[#14362B]">
              Traveller stories
            </p>
            <h1 className="mt-3 font-heading text-3xl font-semibold tracking-tight text-[#14362B] sm:text-4xl">Social Feed</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#4A5550] sm:text-base">
              Share your journeys, meet travellers, and follow their stories.
            </p>
          </div>
          {isAuthenticated && (
            <div
              role="tablist"
              aria-label="Feed views"
              className="inline-flex rounded-full border border-[#E8E4DA] bg-white p-1.5 shadow-sm"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'following'}
                onClick={() => selectTab('following')}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 ${
                  activeTab === 'following'
                    ? 'bg-[#14362B] text-white shadow-sm'
                    : 'text-[#4A5550] hover:text-[#14362B]'
                }`}
              >
                Following
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'discover'}
                onClick={() => selectTab('discover')}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 ${
                  activeTab === 'discover'
                    ? 'bg-[#14362B] text-white shadow-sm'
                    : 'text-[#4A5550] hover:text-[#14362B]'
                }`}
              >
                Discover
              </button>
              {canWrite && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'saved'}
                  onClick={() => selectTab('saved')}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 ${
                    activeTab === 'saved'
                      ? 'bg-[#14362B] text-white shadow-sm'
                      : 'text-[#4A5550] hover:text-[#14362B]'
                  }`}
                >
                  Saved
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {!isAuthenticated && (
        <div className="mb-6 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm">
          <p className="text-[#14362B]">Sign in to see posts from people you follow.</p>
          <Link to="/login" className="mt-4 inline-block">
            <Button variant="accent" className="bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]">
              Sign in
            </Button>
          </Link>
        </div>
      )}

      {activeTab === 'saved' ? (
        <section aria-label="Saved posts">
          {savedError && (
            <div role="alert" className="mb-5 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] p-4 text-sm text-[#B83B1D]">
              <p>{savedError}</p>
              {!savedLoading && savedPosts.length === 0 && (
                <Button
                  className="mt-3 border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  size="sm"
                  variant="outline"
                  onClick={() => loadSavedPosts(1, false)}
                >
                  Try again
                </Button>
              )}
            </div>
          )}

          {savedLoading ? (
            <FeedSkeleton label="Loading saved posts" />
          ) : savedPosts.length === 0 && !savedError ? (
            <div className="rounded-3xl border border-[#E8E4DA] bg-white px-6 py-14 text-center shadow-sm">
              <span
                aria-hidden="true"
                className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] text-[#F5C761] shadow-sm"
              >
                <BookmarkIcon filled={false} />
              </span>
              <h2 className="font-heading text-xl font-semibold text-[#14362B]">No saved posts yet</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#4A5550]">
                Bookmark travel updates from your feed to revisit them here.
              </p>
              <Button
                className="mt-5 border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                size="sm"
                variant="outline"
                onClick={() => selectTab('following')}
              >
                Browse feed
              </Button>
            </div>
          ) : (
            <div className="space-y-5">
              {savedPosts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  user={user}
                  isAuthenticated={isAuthenticated}
                  canWrite={canWrite}
                  onPostUpdated={updateInFeed}
                  onPostDeleted={(id) => {
                    setPosts((current) => current.filter((item) => item.id !== id))
                    setSavedPosts((current) => current.filter((item) => item.id !== id))
                  }}
                  onUnsaveFromSavedView={handleUnsaveFromSavedView}
                  onSelectLocation={selectLocationFilter}
                  onReportPost={(target) => setReportTarget(target)}
                  onRequestBlockUser={(author) => {
                    setBlockError(null)
                    setBlockTarget(author)
                  }}
                />
              ))}
              {savedPagination?.hasNextPage && (
                <div className="flex justify-center pt-2">
                  <Button
                    variant="outline"
                    className="border-[#E8E4DA] bg-white px-6 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                    disabled={savedLoadingMore}
                    onClick={() => loadSavedPosts(savedPage + 1, true)}
                  >
                    {savedLoadingMore ? 'Loading...' : 'Load more saved posts'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </section>
      ) : (
        <>
          {canWrite ? (
            <div
              data-testid="collapsed-post-composer"
              className="mb-5 flex items-center gap-3 rounded-2xl border border-[#E8E4DA] bg-white px-4 py-3 shadow-sm sm:mb-6"
            >
              {user?.profileImage ? (
                <img
                  src={user.profileImage}
                  alt={user.fullName || 'Your avatar'}
                  className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E1EFE6] text-sm font-bold text-[#14362B]"
                >
                  {(user?.fullName || 'T').slice(0, 1).toUpperCase()}
                </span>
              )}
              <button
                type="button"
                onClick={() => openComposer({ triggerPhotoPicker: false })}
                className="flex-1 truncate rounded-full border border-[#E8E4DA] bg-[#FAF8F3] px-4 py-2.5 text-left text-sm text-[#4A5550] transition-colors hover:border-[#14362B]/30 hover:bg-[#F3EFE6] hover:text-[#14362B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20"
              >
                Share a travel moment, photo, or tip...
              </button>
              <button
                type="button"
                onClick={() => openComposer({ triggerPhotoPicker: true })}
                aria-label="Add photo to new post"
                title="Add photo"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#E8E4DA] bg-[#FAF8F3] text-[#14362B] transition-colors hover:border-[#14362B]/30 hover:bg-[#E1EFE6] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <rect x="3" y="5" width="18" height="14" rx="2.5" />
                  <circle cx="9" cy="10.5" r="1.5" />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 16.5l-4.5-4.5a1.5 1.5 0 00-2.12 0L8 18.5"
                  />
                </svg>
              </button>
            </div>
          ) : isAuthenticated ? (
            <div className="mb-6 rounded-2xl border border-[#E8E4DA] bg-white p-5 text-sm text-[#4A5550] shadow-sm">
              Verify your email to create posts and comments.{' '}
              <Link to="/verify-email" className="font-semibold text-[#14362B] hover:text-[#F26744] hover:underline">Verify email</Link>
            </div>
          ) : null}

          {canWrite && composerOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="composer-modal-title"
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#14362B]/45 p-4 backdrop-blur-xs"
              onClick={(event) => {
                if (event.target === event.currentTarget) closeComposer()
              }}
            >
              <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-xl sm:p-7">
                <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#F0ECE3] pb-4">
                  <div className="flex items-center gap-3">
                    {user?.profileImage ? (
                      <img
                        src={user.profileImage}
                        alt={user.fullName || 'Your avatar'}
                        className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-[#E8E4DA]"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E1EFE6] text-sm font-bold text-[#14362B]"
                      >
                        {(user?.fullName || 'T').slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div>
                      <h2
                        id="composer-modal-title"
                        className="font-heading text-lg font-semibold text-[#14362B]"
                      >
                        Create post
                      </h2>
                      <p className="text-xs text-[#4A5550]">
                        {user?.fullName || 'Tafera Traveller'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeComposer}
                    disabled={posting}
                    aria-label="Close composer"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#4A5550] transition-colors hover:bg-[#FAF8F3] hover:text-[#14362B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 disabled:opacity-50"
                  >
                    ✕
                  </button>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="mb-4 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] p-3.5 text-sm text-[#B83B1D]"
                  >
                    <p>{error}</p>
                  </div>
                )}

                <form onSubmit={submitPost}>
                  <label htmlFor="new-post" className="sr-only">
                    Share a travel update
                  </label>
                  <textarea
                    ref={composerTextareaRef}
                    id="new-post"
                    className={inputClass}
                    rows="4"
                    maxLength="5000"
                    placeholder="What are you exploring?"
                    value={content}
                    onChange={(event) => setContent(event.target.value)}
                    required
                  />
                  <div className="mt-3.5">
                    <label htmlFor="new-post-location" className="sr-only">Add destination</label>
                    <div className="relative flex items-center">
                      <span className="pointer-events-none absolute left-3.5 text-[#4A5550]">
                        <MapPinIcon className="h-4 w-4 shrink-0" />
                      </span>
                      <input
                        id="new-post-location"
                        type="text"
                        maxLength="100"
                        placeholder="Add destination (e.g., Lagos, Obudu, Zanzibar)"
                        value={location}
                        onChange={(event) => setLocation(event.target.value)}
                        className={`${inputClass} pl-10 text-sm`}
                      />
                    </div>
                  </div>
                  <div className="mt-3.5 rounded-2xl border-2 border-dashed border-[#D8D2C5] bg-[#FAF8F3] p-4 transition-colors hover:border-[#14362B]/35">
                    <label className="block text-sm font-semibold text-[#14362B]">
                      Attach travel photos{' '}
                      <span className="font-normal text-[#4A5550]">(up to {MAX_POST_IMAGES}, JPEG, PNG or WebP, max 5 MB each)</span>
                      <input
                        ref={composerFileInputRef}
                        className="mt-2.5 block w-full text-xs font-normal text-[#4A5550] file:mr-3 file:rounded-full file:border file:border-[#E8E4DA] file:bg-white file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#14362B] file:transition-colors hover:file:border-[#14362B] hover:file:bg-[#14362B] hover:file:text-white"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={posting || postPhotos.length >= MAX_POST_IMAGES}
                        onChange={(event) => {
                          const { accepted, error: validationError } = validateSelectedPhotos(
                            event.target.files,
                            postPhotos.length,
                          )
                          event.target.value = ''
                          if (validationError) {
                            setError(validationError)
                            return
                          }
                          setPostPhotos((current) => [...current, ...accepted])
                          setError(null)
                        }}
                      />
                    </label>
                  </div>
                  {postPhotos.length > 0 && (
                    <div className="mt-4 space-y-2.5">
                      <p className="text-xs font-semibold text-[#4A5550]">
                        {postPhotos.length}/{MAX_POST_IMAGES} photos selected
                      </p>
                      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {postPhotos.map((item, index) => (
                          <li key={item.localId} className="rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-3">
                            <div className="flex items-start gap-2.5">
                              {item.previewUrl ? (
                                <img src={item.previewUrl} alt={item.altText || `Selected photo ${index + 1} preview`} className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                              ) : (
                                <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-white text-xs text-[#4A5550]">Photo</span>
                              )}
                              <div className="min-w-0 flex-1 space-y-1.5">
                                <label className="sr-only" htmlFor={`new-photo-alt-${item.localId}`}>Alt text for selected photo {index + 1}</label>
                                <input
                                  id={`new-photo-alt-${item.localId}`}
                                  type="text"
                                  maxLength="255"
                                  placeholder="Describe this photo (optional)"
                                  value={item.altText}
                                  onChange={(event) => setPostPhotos((current) => current.map((entry) => entry.localId === item.localId ? { ...entry, altText: event.target.value } : entry))}
                                  className="w-full rounded-lg border border-[#E8E4DA] bg-white px-2.5 py-1 text-xs text-[#14362B] placeholder:text-[#4A5550]/60 focus:border-[#14362B] focus:outline-none focus:ring-1 focus:ring-[#14362B]/20"
                                />
                                <button
                                  type="button"
                                  aria-label={`Remove photo ${index + 1}`}
                                  className="text-xs font-semibold text-[#B83B1D] hover:underline"
                                  onClick={() => {
                                    revokePreviewUrl(item.previewUrl)
                                    setPostPhotos((current) => current.filter((entry) => entry.localId !== item.localId))
                                  }}
                                >
                                  Remove photo
                                </button>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#F0ECE3] pt-4">
                    <span className="text-xs text-[#4A5550]">{uploadStatus || 'Up to 5,000 characters'}</span>
                    <div className="flex items-center gap-2.5">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={closeComposer}
                        disabled={posting}
                        className="border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B]/40 hover:bg-[#FAF8F3]"
                      >
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        variant="accent"
                        className="bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
                        disabled={posting || !content.trim()}
                      >
                        {posting ? (uploadStatus || 'Publishing...') : 'Publish post'}
                      </Button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          )}

          {activeLocation && (
            <div
              data-testid="active-location-filter"
              className="mb-5 flex items-center justify-between gap-3 rounded-2xl border border-[#14362B]/15 bg-[#E1EFE6] px-4 py-2.5 text-sm text-[#14362B]"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold">
                <MapPinIcon className="h-4 w-4 shrink-0 text-[#14362B]" />
                <span className="truncate">
                  Showing stories in &quot;{activeLocation}&quot;
                </span>
              </span>
              <button
                type="button"
                onClick={() => selectLocationFilter('')}
                aria-label="Clear location filter"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#14362B] transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20"
              >
                ✕
              </button>
            </div>
          )}

          {error && !composerOpen && (
            <div role="alert" className="mb-5 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] p-4 text-sm text-[#B83B1D]">
              <p>{error}</p>
              {isAuthenticated && !loading && posts.length === 0 && (
                <Button
                  className="mt-3 border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                  size="sm"
                  variant="outline"
                  onClick={() => loadFeed()}
                >
                  Try again
                </Button>
              )}
            </div>
          )}

          {loading ? (
            <FeedSkeleton label="Loading feed" />
          ) : posts.length === 0 && !error ? (
            isAuthenticated && (
              activeTab === 'discover' ? (
                <div className="rounded-3xl border border-[#E8E4DA] bg-white px-6 py-14 text-center shadow-sm">
                  <span
                    aria-hidden="true"
                    className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] text-[#F5C761] shadow-sm"
                  >
                    <MapPinIcon className="h-5 w-5" />
                  </span>
                  <h2 className="font-heading text-xl font-semibold text-[#14362B]">
                    {activeLocation ? `No stories in "${activeLocation}" yet` : 'No community stories yet'}
                  </h2>
                  <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#4A5550]">
                    {activeLocation
                      ? 'Try clearing the destination filter or share the first story from this place.'
                      : 'Be the first to share a travel update with the Tafera community.'}
                  </p>
                  {activeLocation && (
                    <Button
                      className="mt-5 border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                      size="sm"
                      variant="outline"
                      onClick={() => selectLocationFilter('')}
                    >
                      Clear filter
                    </Button>
                  )}
                </div>
              ) : (
                <div className="rounded-3xl border border-[#E8E4DA] bg-white px-6 py-14 text-center shadow-sm">
                  <span
                    aria-hidden="true"
                    className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#14362B] text-[#F5C761] shadow-sm"
                  >
                    <MapPinIcon className="h-5 w-5" />
                  </span>
                  <h2 className="font-heading text-xl font-semibold text-[#14362B]">Your Following feed is quiet</h2>
                  <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-[#4A5550]">
                    Your Following feed is quiet — follow travellers or explore public stories from the community.
                  </p>
                  <Button
                    className="mt-5 bg-[#F26744] px-6 text-white shadow-sm hover:bg-[#DF5633]"
                    size="sm"
                    variant="accent"
                    onClick={() => selectTab('discover')}
                  >
                    Explore Discover
                  </Button>
                </div>
              )
            )
          ) : (
            <div className="space-y-5">
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  user={user}
                  isAuthenticated={isAuthenticated}
                  canWrite={canWrite}
                  showFollowButton={activeTab === 'discover'}
                  followingPending={Boolean(post.author?.id && followingUserIds[post.author.id])}
                  onFollowAuthor={handleFollowTraveller}
                  onSelectLocation={selectLocationFilter}
                  onReportPost={(target) => setReportTarget(target)}
                  onRequestBlockUser={(author) => {
                    setBlockError(null)
                    setBlockTarget(author)
                  }}
                  isHighlighted={highlightedPostId === post.id}
                  autoOpenComments={autoOpenTarget?.postId === post.id ? autoOpenTarget.nonce : 0}
                  onPostUpdated={updateInFeed}
                  onPostDeleted={(id) => {
                    setPosts((current) => current.filter((item) => item.id !== id))
                    setSavedPosts((current) => current.filter((item) => item.id !== id))
                  }}
                />
              ))}
              {pagination?.hasNextPage && (
                <div className="flex justify-center pt-2">
                  <Button
                    variant="outline"
                    className="border-[#E8E4DA] bg-white px-6 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
                    disabled={loadingMore}
                    onClick={() => loadFeed(page + 1, true, feedTab, activeLocation)}
                  >
                    {loadingMore ? 'Loading...' : 'Load more posts'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
      </div>
      {isAuthenticated && <aside className="space-y-5 lg:sticky lg:top-20 lg:self-start" aria-label="Discover travel community">
        <section className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-semibold text-[#14362B]">Travellers to discover</h2>
            <button
              type="button"
              onClick={() => selectTab('discover')}
              className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline"
            >
              Stories
            </button>
          </div>
          {(() => {
            const seen = new Set([user?.id])
            const people = (discovery.travellers || [])
              .filter((person) => {
                if (!person?.id || seen.has(person.id)) return false
                if (person.username === 'tafera') return false
                seen.add(person.id)
                return true
              })
              .sort((a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline)))
            return people.length ? (
              <div
                data-testid="discover-travellers-list"
                className="max-h-56 overflow-y-auto overscroll-contain pr-1"
              >
                <ul className="space-y-3">
                  {people.map((person) => (
                    <li key={person.id} className="flex min-w-0 items-center gap-2.5">
                      <Link
                        to={`/users/${person.id}`}
                        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl py-0.5 hover:underline"
                      >
                        <span className="relative inline-flex shrink-0">
                          <span
                            aria-hidden="true"
                            className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[#E1EFE6] text-xs font-semibold text-[#14362B] ring-1 ring-[#E8E4DA]"
                          >
                            {person.profileImage ? (
                              <img className="h-full w-full object-cover" src={person.profileImage} alt="" />
                            ) : (
                              person.fullName?.slice(0, 1) || '?'
                            )}
                          </span>
                          <OnlineIndicator isOnline={Boolean(person.isOnline)} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-[#14362B]">
                              {person.fullName}
                            </span>
                            <VerifiedBadges user={person} compact />
                          </span>
                          {(person.city || person.state) && (
                            <span className="block truncate text-xs text-[#4A5550]">
                              {[person.city, person.state].filter(Boolean).join(', ')}
                            </span>
                          )}
                        </span>
                      </Link>
                      {canWrite && (
                        <button
                          type="button"
                          disabled={Boolean(followingUserIds[person.id])}
                          onClick={() => handleFollowTraveller(person.id)}
                          aria-label={`Follow ${person.fullName}`}
                          className="shrink-0 rounded-full border border-[#14362B]/20 bg-[#E1EFE6] px-3 py-1 text-[11px] font-semibold text-[#14362B] transition-colors hover:bg-[#14362B] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 disabled:opacity-50"
                        >
                          {followingUserIds[person.id] ? '...' : 'Follow'}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-sm text-[#4A5550]">You&apos;re all caught up — check back as new travellers join Tafera.</p>
            )
          })()}
          <p className="mt-3.5 text-xs text-[#4A5550]">Open a profile to learn more or follow their journeys directly.</p>
        </section>
        <section className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-semibold text-[#14362B]">Popular destinations</h2>
            <Link to="/destinations" className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline">Explore</Link>
          </div>
          {discovery.destinations.length ? (
            <ul className="space-y-3">
              {discovery.destinations.map((destination) => (
                <li key={destination.id}>
                  <Link to={`/destinations/${destination.slug}`} className="group flex items-center gap-3 rounded-xl p-1 transition-colors hover:bg-[#FAF8F3]">
                    {destination.coverImage?.imageUrl ? (
                      <img className="h-12 w-14 shrink-0 rounded-xl object-cover" src={destination.coverImage.imageUrl} alt={destination.coverImage.altText || ''} loading="lazy" />
                    ) : (
                      <span aria-hidden="true" className="h-12 w-14 shrink-0 rounded-xl bg-gradient-to-br from-[#14362B] to-[#6E9883]" />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[#14362B] transition-colors group-hover:text-[#F26744]">{destination.name}</span>
                      <span className="block truncate text-xs text-[#4A5550]">{destination.location || destination.country}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#4A5550]">No featured destinations are available right now.</p>
          )}
        </section>
        <section className="rounded-3xl border border-[#E8E4DA] bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-heading text-lg font-semibold text-[#14362B]">Group trips</h2>
            <Link to="/group-travel" className="text-xs font-semibold text-[#14362B] hover:text-[#F26744] hover:underline">See all</Link>
          </div>
          {discovery.groups.length ? (
            <ul className="space-y-2.5">
              {discovery.groups.map((trip) => (
                <li key={trip.id}>
                  <Link
                    to={`/trips/${trip.id}`}
                    className="block rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-3.5 transition-colors hover:border-[#14362B]/30 hover:bg-[#E1EFE6]/50"
                  >
                    <span className="block truncate text-sm font-semibold text-[#14362B]">{trip.title}</span>
                    <span className="mt-1 block text-xs text-[#4A5550]">{trip.startDate} – {trip.endDate}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[#4A5550]">No published group trips to discover yet.</p>
          )}
        </section>
      </aside>}
      <ReportModal
        isOpen={Boolean(reportTarget)}
        targetType="post"
        targetId={reportTarget?.id}
        targetUserId={reportTarget?.author?.id || null}
        targetUserName={reportTarget?.author?.fullName || 'this user'}
        onClose={() => setReportTarget(null)}
        onUserBlocked={(blockedId) => removeBlockedUserContent(blockedId)}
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
    </div>
  )
}
