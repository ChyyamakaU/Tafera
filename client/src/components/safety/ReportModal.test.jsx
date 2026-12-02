import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ReportModal from './ReportModal'
import { blockUser, submitReport } from '../../services/safety'

vi.mock('../../services/safety', () => ({
  blockUser: vi.fn(),
  submitReport: vi.fn(),
}))

beforeEach(() => {
  vi.resetAllMocks()
  submitReport.mockResolvedValue({
    id: 'report-1',
    targetType: 'post',
    targetId: 'post-99',
    reason: 'scam_fraud',
    status: 'pending',
  })
  blockUser.mockResolvedValue({ blocked: true })
})

afterEach(() => {
  cleanup()
})

describe('ReportModal', () => {
  it('submits a report with selected reason, optional details, and optional Also block checkbox', async () => {
    const onClose = vi.fn()
    const onReported = vi.fn()
    const onUserBlocked = vi.fn()

    render(
      <ReportModal
        isOpen
        targetType="post"
        targetId="post-99"
        targetUserId="user-42"
        targetUserName="Suspicious Traveller"
        onClose={onClose}
        onReported={onReported}
        onUserBlocked={onUserBlocked}
      />,
    )

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText(/Scam, fraud, or deceptive travel offer/i))
    fireEvent.change(screen.getByLabelText(/Additional details/i), {
      target: { value: 'Asking for off-platform wire transfer' },
    })
    fireEvent.click(screen.getByRole('checkbox', { name: /Also block Suspicious Traveller/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Submit report' }))

    await waitFor(() =>
      expect(submitReport).toHaveBeenCalledWith({
        targetType: 'post',
        targetId: 'post-99',
        reason: 'scam_fraud',
        details: 'Asking for off-platform wire transfer',
      }),
    )
    await waitFor(() => expect(blockUser).toHaveBeenCalledWith('user-42'))
    expect(onUserBlocked).toHaveBeenCalledWith('user-42')
    expect(onReported).toHaveBeenCalled()
    expect(await screen.findByText('Report submitted')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onClose).toHaveBeenCalled()
  })
})
