import { useEffect, useRef, useState } from 'react'
import {
  buildWhatsAppShareUrl,
  buildXShareUrl,
  resolveCanonicalShareUrl,
} from '../../utils/shareLinks'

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

function WhatsAppIcon({ className = 'h-4 w-4 shrink-0' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.03 2C6.5 2 2.02 6.48 2.02 12c0 1.77.46 3.49 1.34 5.01L2 22l5.13-1.34A9.97 9.97 0 0012.03 22C17.55 22 22 17.52 22 12S17.55 2 12.03 2zm5.82 14.12c-.25.7-1.45 1.34-2 1.42-.52.08-1.18.11-1.91-.12-.44-.14-1.01-.33-1.74-.65-3.06-1.32-5.06-4.41-5.21-4.62-.15-.2-1.24-1.65-1.24-3.15s.78-2.23 1.06-2.54c.28-.3.61-.38.81-.38.2 0 .41 0 .58.01.19.01.44-.07.69.53.25.6.86 2.1.94 2.25.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.4-.46.53-.15.15-.31.32-.13.62.18.3.78 1.29 1.68 2.09 1.15 1.03 2.13 1.35 2.43 1.5.3.15.48.13.66-.08.18-.2.76-.88.96-1.18.2-.3.4-.25.68-.15.28.1 1.77.83 2.07.98.3.15.5.23.58.35.08.13.08.73-.17 1.43z" />
    </svg>
  )
}

function CopyLinkIcon({ className = 'h-4 w-4 shrink-0' }) {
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
        d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m13.35-.622l1.757-1.757a4.5 4.5 0 00-6.364-6.364l-4.5 4.5a4.5 4.5 0 001.242 7.244"
      />
    </svg>
  )
}

function XIcon({ className = 'h-3.5 w-3.5 shrink-0' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  )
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
  whatsappText = '',
  xText = '',
  label = 'Share',
  ariaLabel,
  size = 'sm',
  align = 'right',
  className = '',
}) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const containerRef = useRef(null)
  const timerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!open) return undefined

    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const shareUrl = resolveCanonicalShareUrl(url)
  const resolvedWhatsAppMessage =
    whatsappText ||
    (text ? `${text}\n${shareUrl}` : `${title}\n${shareUrl}`).trim()
  const whatsAppHref = buildWhatsAppShareUrl(resolvedWhatsAppMessage)
  const xHref = buildXShareUrl({
    text: xText || text || title,
    url: shareUrl,
  })
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const showCopiedFeedback = () => {
    setCopied(true)
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      setCopied(false)
    }, 2000)
  }

  const handleCopyLink = async () => {
    if (!shareUrl) return
    try {
      const ok = await copyWithFallback(shareUrl)
      if (ok) showCopiedFeedback()
    } catch {
      // Ignore clipboard permission errors cleanly
    }
  }

  const handleNativeShare = async () => {
    if (!shareUrl || !canNativeShare) return
    try {
      await navigator.share({
        title,
        ...(text ? { text } : {}),
        url: shareUrl,
      })
      setOpen(false)
    } catch (err) {
      if (err?.name === 'AbortError') return
      await handleCopyLink()
    }
  }

  const sizeClass =
    size === 'md' ? 'min-h-11 px-4 py-2 text-sm' : 'px-3.5 py-1.5 text-xs'
  const alignClass = align === 'left' ? 'left-0' : 'right-0'

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={copied ? 'Link copied' : ariaLabel || label}
        className={`inline-flex items-center justify-center gap-1.5 rounded-full border font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#14362B]/20 ${sizeClass} ${
          copied
            ? 'border-[#14362B]/20 bg-[#E1EFE6] text-[#14362B]'
            : 'border-[#E8E4DA] bg-white text-[#14362B] hover:border-[#14362B]/30 hover:bg-[#FAF8F3]'
        } ${className}`}
      >
        {copied ? <CheckIcon /> : <ShareIcon />}
        <span aria-live="polite">{copied ? 'Link copied' : label}</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Share options"
          className={`absolute ${alignClass} z-40 mt-2 w-56 rounded-2xl border border-[#E8E4DA] bg-white p-1.5 shadow-lg`}
        >
          <a
            role="menuitem"
            href={whatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#14362B] transition-colors hover:bg-[#FAF8F3]"
          >
            <WhatsAppIcon className="h-4 w-4 shrink-0 text-[#14362B]" />
            <span>Share to WhatsApp</span>
          </a>

          <button
            type="button"
            role="menuitem"
            onClick={handleCopyLink}
            className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition-colors ${
              copied
                ? 'bg-[#E1EFE6] text-[#14362B]'
                : 'text-[#14362B] hover:bg-[#FAF8F3]'
            }`}
          >
            {copied ? (
              <CheckIcon className="h-4 w-4 shrink-0 text-[#14362B]" />
            ) : (
              <CopyLinkIcon className="h-4 w-4 shrink-0 text-[#4A5550]" />
            )}
            <span aria-live="polite">{copied ? 'Link copied' : 'Copy Link'}</span>
          </button>

          <a
            role="menuitem"
            href={xHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#14362B] transition-colors hover:bg-[#FAF8F3]"
          >
            <XIcon className="h-3.5 w-3.5 shrink-0 text-[#4A5550]" />
            <span>Share on X</span>
          </a>

          {canNativeShare && (
            <button
              type="button"
              role="menuitem"
              onClick={handleNativeShare}
              className="mt-0.5 flex w-full items-center gap-2.5 border-t border-[#E8E4DA] px-3 py-2.5 text-left text-sm font-medium text-[#4A5550] transition-colors hover:bg-[#FAF8F3] hover:text-[#14362B]"
            >
              <ShareIcon className="h-4 w-4 shrink-0" />
              <span>More share options</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
