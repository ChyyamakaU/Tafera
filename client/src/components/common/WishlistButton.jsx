import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { useWishlistState } from '../../hooks/useWishlistState'

function BookmarkIcon({ filled, className = 'h-4 w-4' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.25 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0z" />
    </svg>
  )
}

export default function WishlistButton({
  itemType,
  itemId,
  itemName = 'this item',
  variant = 'pill',
  className = '',
  onChange,
}) {
  const navigate = useNavigate()
  const { isAuthenticated } = useAuth()
  const { isSaved, toggleWishlist } = useWishlistState()
  const [busy, setBusy] = useState(false)

  const saved = isSaved(itemType, itemId)

  const handleClick = async (event) => {
    event.preventDefault()
    event.stopPropagation()

    if (!isAuthenticated) {
      navigate('/login')
      return
    }
    if (busy || !itemId) return

    setBusy(true)
    try {
      const nextSaved = await toggleWishlist(itemType, itemId)
      onChange?.(nextSaved)
    } catch {
      // Optimistic state rolled back automatically by useWishlistState.
    } finally {
      setBusy(false)
    }
  }

  const label = !isAuthenticated
    ? `Sign in to save ${itemName} to Want to Go`
    : saved
      ? `Remove ${itemName} from Want to Go`
      : `Save ${itemName} to Want to Go`

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={busy}
        aria-pressed={saved}
        aria-label={label}
        title={label}
        className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-colors disabled:opacity-50 ${
          saved
            ? 'border-[#14362B] bg-[#14362B] text-[#FAF8F3] shadow-sm hover:bg-[#1E4D3E]'
            : 'border-[#E8E4DA] bg-white/95 text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#E1EFE6]'
        } ${className}`}
      >
        <BookmarkIcon filled={saved} className="h-4 w-4" />
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={busy}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors disabled:opacity-50 ${
        saved
          ? 'border-[#14362B] bg-[#14362B] text-[#FAF8F3] shadow-sm hover:bg-[#1E4D3E]'
          : 'border-[#E8E4DA] bg-white text-[#14362B] shadow-sm hover:border-[#14362B] hover:bg-[#E1EFE6]'
      } ${className}`}
    >
      <BookmarkIcon filled={saved} className="h-4 w-4" />
      <span>{saved ? 'Saved · Want to Go' : 'Want to Go'}</span>
    </button>
  )
}
