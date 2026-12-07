import { useEffect, useRef, useState } from 'react'

function ShareIcon({ className = 'h-4 w-4 shrink-0' }) {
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
        d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z"
      />
    </svg>
  )
}

function CheckIcon({ className = 'h-4 w-4 shrink-0' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
    </svg>
  )
}

const resolveAbsoluteUrl = (rawUrl) => {
  if (!rawUrl) {
    return typeof window !== 'undefined' ? window.location.href : ''
  }
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl
  if (typeof window !== 'undefined' && window.location?.origin) {
    try {
      return new URL(rawUrl, window.location.origin).toString()
    } catch {
      return rawUrl
    }
  }
  return rawUrl
}

const copyWithFallback = async (value) => {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    await navigator.clipboard.writeText(value)
    return true
  }

  if (typeof document !== 'undefined') {
    const textarea = document.createElement('textarea')
    textarea.value = value
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    try {
      const ok = document.execCommand('copy')
      return Boolean(ok)
    } finally {
      document.body.removeChild(textarea)
    }
  }

  return false
}

export default function ShareButton({
  url,
  title = 'Tafera',
  text = '',
  label = 'Share',
  ariaLabel,
  size = 'sm',
  className = '',
}) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const showCopiedFeedback = () => {
    setCopied(true)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setCopied(false)
    }, 2000)
  }

  const handleShare = async () => {
    const shareUrl = resolveAbsoluteUrl(url)
    if (!shareUrl) return

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title,
          ...(text ? { text } : {}),
          url: shareUrl,
        })
        return
      } catch (err) {
        if (err?.name === 'AbortError') {
          return
        }
        // Fall through to clipboard copy if native share is unavailable or fails
      }
    }

    try {
      const ok = await copyWithFallback(shareUrl)
      if (ok) showCopiedFeedback()
    } catch {
      // Ignore clipboard permission errors silently
    }
  }

  const sizeClass =
    size === 'md'
      ? 'px-4 py-2 text-sm'
      : 'px-3 py-1.5 text-xs'

  return (
    <button
      type="button"
      onClick={handleShare}
      aria-label={copied ? 'Link copied' : ariaLabel || label}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full border font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 ${sizeClass} ${
        copied
          ? 'border-[#14362B]/20 bg-[#E1EFE6] text-[#14362B]'
          : 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B] hover:bg-[#14362B] hover:text-white'
      } ${className}`}
    >
      {copied ? <CheckIcon /> : <ShareIcon />}
      <span aria-live="polite">{copied ? 'Copied' : label}</span>
    </button>
  )
}
