import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import TripInquiryModal from './TripInquiryModal'
import { notifyMessagesUpdated, startConversation } from '../../services/messages'

vi.mock('../../services/messages', () => ({
  startConversation: vi.fn(),
  notifyMessagesUpdated: vi.fn(),
}))

function LocationProbe() {
  const location = useLocation()
  return (
    <span data-testid="inquiry-route">
      {location.pathname}
      {location.search}
    </span>
  )
}

describe('TripInquiryModal', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('pre-fills guide location, formats structured inquiry message, calls startConversation, and navigates to inbox', async () => {
    vi.mocked(startConversation).mockResolvedValueOnce({
      conversation: { id: 'conv-guide-99' },
      message: { id: 'msg-1' },
    })
    const onClose = vi.fn()

    render(
      <MemoryRouter initialEntries={['/users/guide-1']}>
        <TripInquiryModal
          isOpen
          guide={{
            id: 'guide-1',
            fullName: 'Tunde Bakare',
            city: 'Calabar',
            state: 'Cross River',
          }}
          onClose={onClose}
        />
        <LocationProbe />
      </MemoryRouter>,
    )

    const destinationInput = screen.getByLabelText('Destination')
    expect(destinationInput).toHaveValue('Calabar, Cross River')

    fireEvent.change(destinationInput, { target: { value: 'Obudu Mountain Resort' } })
    fireEvent.change(screen.getByLabelText('Preferred dates / duration'), {
      target: { value: 'Dec 18–21 (3 days)' },
    })
    fireEvent.change(screen.getByLabelText('Group size'), {
      target: { value: '4' },
    })
    fireEvent.change(screen.getByLabelText(/Trip notes/i), {
      target: { value: 'Interested in waterfall hikes and local cuisine.' },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Send trip inquiry' }))

    await waitFor(() => {
      expect(startConversation).toHaveBeenCalledWith({
        recipientId: 'guide-1',
        body: [
          'Trip Inquiry',
          'Destination: Obudu Mountain Resort',
          'Preferred dates / duration: Dec 18–21 (3 days)',
          'Group size: 4 travellers',
          'Notes: Interested in waterfall hikes and local cuisine.',
        ].join('\n'),
      })
    })

    await waitFor(() => {
      expect(notifyMessagesUpdated).toHaveBeenCalledTimes(1)
      expect(onClose).toHaveBeenCalledTimes(1)
      expect(screen.getByTestId('inquiry-route')).toHaveTextContent(
        '/inbox?conversation=conv-guide-99',
      )
    })
  })
})
