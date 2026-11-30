import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { VerifiedBadges, VerifiedGuideBadge, VerifiedUserBadge } from './VerifiedBadge'

afterEach(() => {
  cleanup()
})

describe('VerifiedBadge components', () => {
  it('renders NO badge for email-only unverified members', () => {
    const { container } = render(
      <VerifiedBadges
        user={{
          id: 'u-1',
          emailVerified: true,
          isIdentityVerified: false,
          isVerifiedTourGuide: false,
        }}
      />,
    )
    expect(container.firstChild).toBeNull()
    expect(screen.queryByText('Verified Member')).not.toBeInTheDocument()
    expect(screen.queryByText('Verified Tour Guide')).not.toBeInTheDocument()
  })

  it('renders Verified Member badge ONLY when isIdentityVerified is true', () => {
    render(
      <VerifiedBadges
        user={{
          id: 'u-2',
          isIdentityVerified: true,
          isVerifiedTourGuide: false,
        }}
      />,
    )
    expect(screen.getByText('Verified Member')).toBeInTheDocument()
    expect(screen.queryByText('Verified Tour Guide')).not.toBeInTheDocument()
  })

  it('renders both Verified Member and Verified Tour Guide badges for approved tour guides', () => {
    render(
      <VerifiedBadges
        user={{
          id: 'u-3',
          isIdentityVerified: true,
          isVerifiedTourGuide: true,
        }}
      />,
    )
    expect(screen.getByText('Verified Member')).toBeInTheDocument()
    expect(screen.getByText('Verified Tour Guide')).toBeInTheDocument()
  })

  it('renders standalone badges directly', () => {
    render(
      <div>
        <VerifiedUserBadge compact />
        <VerifiedGuideBadge compact />
      </div>,
    )
    expect(screen.getByLabelText('Verified Member')).toBeInTheDocument()
    expect(screen.getByLabelText('Verified Tour Guide')).toBeInTheDocument()
  })
})
