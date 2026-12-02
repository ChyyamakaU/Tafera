import { useEffect } from 'react'
import { Button } from '../common/Button'

export default function BlockConfirmModal({
  isOpen,
  userName = 'this user',
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onCancel?.()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [isOpen, busy, onCancel])

  if (!isOpen) return null

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="block-confirm-title"
        className="w-full max-w-sm rounded-2xl border border-tafera-border bg-tafera-card p-5 shadow-card sm:p-6"
      >
        <h2
          id="block-confirm-title"
          className="font-heading text-lg font-bold text-tafera-text"
        >
          Block {userName}?
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-tafera-text-muted">
          Blocking {userName} hides their posts, profile, and messages from you — and hides
          yours from them. Any mutual follows will be removed. You can unblock them anytime in
          Settings → Privacy &amp; Safety.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-tafera-text"
          >
            {error}
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            {busy ? 'Blocking...' : 'Block user'}
          </Button>
        </div>
      </div>
    </div>
  )
}
