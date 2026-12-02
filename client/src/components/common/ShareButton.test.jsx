import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import ShareButton from './ShareButton'

describe('ShareButton', () => {
  const originalShare = navigator.share
  const originalClipboard = navigator.clipboard

  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    Object.defineProperty(navigator, 'share', {
      value: originalShare,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
      writable: true,
    })
  })

  it('uses navigator.share when available and ignores AbortError cleanly', async () => {
    const shareMock = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(Object.assign(new Error('Dismissed'), { name: 'AbortError' }))
    const writeTextMock = vi.fn()

    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    })

    render(
      <ShareButton
        url="https://tafera.ng/share/posts/post-1"
        title="Ada in Obudu — Tafera"
        text="Mist rolling over the ranch"
      />,
    )

    const button = screen.getByRole('button', { name: 'Share' })
    await act(async () => {
      fireEvent.click(button)
    })

    expect(shareMock).toHaveBeenCalledWith({
      title: 'Ada in Obudu — Tafera',
      text: 'Mist rolling over the ranch',
      url: 'https://tafera.ng/share/posts/post-1',
    })
    expect(writeTextMock).not.toHaveBeenCalled()

    // Second click triggers AbortError -> does NOT fall back to clipboard
    await act(async () => {
      fireEvent.click(button)
    })
    expect(writeTextMock).not.toHaveBeenCalled()
    expect(screen.getByText('Share')).toBeInTheDocument()
  })

  it('falls back to clipboard copy with inline Copied feedback that resets after 2 seconds', async () => {
    vi.useFakeTimers()
    const writeTextMock = vi.fn().mockResolvedValue(undefined)

    Object.defineProperty(navigator, 'share', {
      value: undefined,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
      writable: true,
    })

    render(
      <ShareButton
        url="/share/users/user-1"
        title="Ada on Tafera"
      />,
    )

    const button = screen.getByRole('button', { name: 'Share' })
    await act(async () => {
      fireEvent.click(button)
    })

    expect(writeTextMock).toHaveBeenCalledTimes(1)
    expect(writeTextMock.mock.calls[0][0]).toMatch(/\/share\/users\/user-1$/)
    expect(screen.getByText('Copied')).toBeInTheDocument()

    await act(async () => {
      vi.advanceTimersByTime(2100)
    })
    expect(screen.getByText('Share')).toBeInTheDocument()
  })
})
