import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import FeedbackModal from './FeedbackModal'
import { submitFeedback } from '../../services/feedback'

vi.mock('../../services/feedback', () => ({
  submitFeedback: vi.fn(),
}))

beforeEach(() => {
  vi.resetAllMocks()
})

afterEach(() => {
  cleanup()
})

describe('FeedbackModal', () => {
  it('validates minimum message length, submits category/message/pageUrl, and shows confirmation', async () => {
    vi.mocked(submitFeedback).mockResolvedValueOnce({
      id: 'fb-1',
      category: 'ux_polish',
      status: 'open',
    })
    const onClose = vi.fn()

    render(
      <FeedbackModal
        isOpen
        onClose={onClose}
        pageUrl="/feed?tab=discover"
      />,
    )

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByTestId('feedback-char-count')).toHaveTextContent('0 / 1500')

    // Too short triggers inline validation error
    fireEvent.change(screen.getByLabelText('Details'), {
      target: { value: 'Too short' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 10 characters/i)
    expect(submitFeedback).not.toHaveBeenCalled()

    // Valid feedback submission
    fireEvent.change(screen.getByLabelText('Category'), {
      target: { value: 'ux_polish' },
    })
    fireEvent.change(screen.getByLabelText('Details'), {
      target: { value: 'The spacing on mobile profile cards could be slightly tighter.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }))

    await waitFor(() =>
      expect(submitFeedback).toHaveBeenCalledWith({
        category: 'ux_polish',
        message: 'The spacing on mobile profile cards could be slightly tighter.',
        pageUrl: '/feed?tab=discover',
      }),
    )

    expect(await screen.findByTestId('feedback-confirmation')).toHaveTextContent(
      /Thank you for helping improve Tafera/i,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
