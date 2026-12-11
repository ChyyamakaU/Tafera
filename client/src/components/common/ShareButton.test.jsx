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

  it('opens an editorial popover with WhatsApp, Copy Link, and X actions and shows Soft Sage copied feedback', async () => {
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

    const tripUrl = 'https://tafera.ng/trips/trip-1'
    const waText = `Join "Obudu Weekend" on Tafera! Mar 14 – Mar 17, 2027 · 4 spots left\n${tripUrl}`

    render(
      <ShareButton
        url={tripUrl}
        title="Obudu Weekend — Group Trip on Tafera"
        text='Join "Obudu Weekend" on Tafera!'
        whatsappText={waText}
        xText='Join "Obudu Weekend" on Tafera!'
      />,
    )

    const trigger = screen.getByRole('button', { name: 'Share' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menu', { name: 'Share options' })).toBeInTheDocument()

    // WhatsApp link
    const whatsappLink = screen.getByRole('menuitem', { name: /Share to WhatsApp/i })
    expect(whatsappLink).toHaveAttribute('target', '_blank')
    expect(whatsappLink).toHaveAttribute('rel', 'noopener noreferrer')
    expect(whatsappLink.getAttribute('href')).toBe(
      `https://wa.me/?text=${encodeURIComponent(waText)}`,
    )

    // X link
    const xLink = screen.getByRole('menuitem', { name: /Share on X/i })
    expect(xLink).toHaveAttribute('target', '_blank')
    expect(xLink).toHaveAttribute('rel', 'noopener noreferrer')
    const xParsed = new URL(xLink.getAttribute('href'))
    expect(xParsed.origin + xParsed.pathname).toBe('https://twitter.com/intent/tweet')
    expect(xParsed.searchParams.get('url')).toBe(tripUrl)

    // Copy Link with Soft Sage temporary confirmation
    const copyItem = screen.getByRole('menuitem', { name: /Copy Link/i })
    await act(async () => {
      fireEvent.click(copyItem)
    })

    expect(writeTextMock).toHaveBeenCalledWith(tripUrl)
    expect(screen.getAllByText('Link copied').length).toBeGreaterThanOrEqual(1)

    await act(async () => {
      vi.advanceTimersByTime(2100)
    })
    expect(screen.getByText('Share')).toBeInTheDocument()

    // Escape closes popover
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu', { name: 'Share options' })).not.toBeInTheDocument()
  })

  it('offers native navigator.share inside the popover when supported and ignores AbortError', async () => {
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
        url="https://tafera.ng/destinations/obudu"
        title="Obudu Mountain Resort — Tafera"
        text="Explore Obudu Mountain Resort on Tafera"
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    const nativeOption = screen.getByRole('menuitem', { name: /More share options/i })

    await act(async () => {
      fireEvent.click(nativeOption)
    })

    expect(shareMock).toHaveBeenCalledWith({
      title: 'Obudu Mountain Resort — Tafera',
      text: 'Explore Obudu Mountain Resort on Tafera',
      url: 'https://tafera.ng/destinations/obudu',
    })
    expect(writeTextMock).not.toHaveBeenCalled()

    // Reopen and trigger AbortError -> does not fall back to clipboard
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: /More share options/i }))
    })
    expect(writeTextMock).not.toHaveBeenCalled()
  })
})
