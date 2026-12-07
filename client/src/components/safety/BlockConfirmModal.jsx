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
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#14362B]/55 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel?.()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="block-confirm-title"
        className="w-full max-w-sm rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-xl sm:p-7"
      >
        <h2
          id="block-confirm-title"
          className="font-heading text-xl font-semibold tracking-tight text-[#14362B]"
        >
          Block {userName}?
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-[#4A5550]">
          Blocking {userName} hides their posts, profile, and messages from you — and hides
          yours from them. Any mutual follows will be removed. You can unblock them anytime in
          Settings → Privacy &amp; Safety.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-3.5 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-xs text-[#B83B1D]"
          >
            {error}
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2.5">
          <Button
            type="button"
            variant="ghost"
            onClick={onCancel}
            disabled={busy}
            className="text-[#4A5550] hover:bg-[#FAF8F3] hover:text-[#14362B]"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="bg-[#B83B1D] text-white shadow-sm hover:bg-[#9A2F16]"
          >
            {busy ? 'Blocking...' : 'Block user'}
          </Button>
        </div>
      </div>
    </div>
  )
}
