import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import IdentityVerificationSection from './IdentityVerificationSection'
import {
  fetchMyIdentityVerification,
  submitIdentityVerification,
} from '../../services/identityVerification'

vi.mock('../../services/identityVerification', () => ({
  fetchMyIdentityVerification: vi.fn(),
  submitIdentityVerification: vi.fn(),
}))

afterEach(() => {
  cleanup()
})

beforeEach(() => {
  vi.resetAllMocks()
})

describe('IdentityVerificationSection', () => {
  it('allows an unverified member to submit 11-digit NIN and selfie photo', async () => {
    fetchMyIdentityVerification.mockResolvedValue({
      status: 'unverified',
      isIdentityVerified: false,
    })
    submitIdentityVerification.mockResolvedValue({
      status: 'pending',
      isIdentityVerified: false,
      maskedNin: '*******5678',
    })

    render(<IdentityVerificationSection />)

    const ninInput = await screen.findByLabelText('National Identification Number (11-digit NIN)')
    expect(
      screen.getByText(/Your NIN and selfie are used solely to verify your identity/i),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy')
    fireEvent.change(ninInput, { target: { value: '12345675678' } })

    const selfie = new File(['jpg'], 'selfie.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText('Selfie Verification Photo'), {
      target: { files: [selfie] },
    })

    fireEvent.click(screen.getByRole('button', { name: 'Submit NIN & Selfie for Verification' }))

    await waitFor(() =>
      expect(submitIdentityVerification).toHaveBeenCalledWith({
        nin: '12345675678',
        selfie,
      }),
    )

    expect(await screen.findByText('Pending Review')).toBeInTheDocument()
  })

  it('displays Verified Member badge when user identity is approved', async () => {
    fetchMyIdentityVerification.mockResolvedValue({
      status: 'verified',
      isIdentityVerified: true,
      maskedNin: '*******9999',
    })

    render(<IdentityVerificationSection />)
    expect(await screen.findByLabelText('Verified Member')).toBeInTheDocument()
    expect(screen.getByText(/Verified NIN: \*\*\*\*\*\*\*9999/)).toBeInTheDocument()
  })
})
