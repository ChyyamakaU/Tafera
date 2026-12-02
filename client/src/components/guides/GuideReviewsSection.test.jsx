import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import GuideReviewsSection from './GuideReviewsSection'
import {
  deleteMyGuideReview,
  fetchGuideReviews,
  saveGuideReview,
} from '../../services/guides'

vi.mock('../../services/guides', () => ({
  fetchGuideReviews: vi.fn(),
  saveGuideReview: vi.fn(),
  deleteMyGuideReview: vi.fn(),
}))

const renderSection = (authValue = {}, onSummaryChange = vi.fn()) =>
  render(
    <AuthContext.Provider
      value={{
        isAuthenticated: false,
        isEmailVerified: false,
        isLoading: false,
        user: null,
        ...authValue,
      }}
    >
      <MemoryRouter>
        <GuideReviewsSection
          guideUserId="guide-1"
          guideName="Tunde Bakare"
          onSummaryChange={onSummaryChange}
        />
      </MemoryRouter>
    </AuthContext.Provider>,
  )

describe('GuideReviewsSection', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('shows read-only reviews and sign-in CTA for logged-out visitors', async () => {
    vi.mocked(fetchGuideReviews).mockResolvedValueOnce({
      reviews: [
        {
          id: 'rev-1',
          guideUserId: 'guide-1',
          rating: 5,
          tripLocation: 'Obudu',
          comment: 'Fantastic mountain guide!',
          createdAt: '2026-11-25T10:00:00.000Z',
          reviewer: { id: 'u-2', fullName: 'Adaeze Nwosu', isIdentityVerified: true },
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, pages: 1 },
      averageRating: 5,
      reviewCount: 1,
      myReview: null,
    })

    renderSection({ isAuthenticated: false })

    expect(await screen.findByText('Fantastic mountain guide!')).toBeInTheDocument()
    expect(screen.getByTestId('guide-rating-summary')).toHaveTextContent('5.0 (1 review)')
    const guestCta = screen.getByTestId('guide-reviews-guest-cta')
    expect(guestCta).toHaveTextContent(/Sign in to inquire about a trip or share a review/i)
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      '/login?redirect=%2Fusers%2Fguide-1',
    )
    expect(screen.queryByRole('button', { name: 'Submit review' })).not.toBeInTheDocument()
  })

  it('lets an authenticated traveller create, update, and delete their review while refreshing the rating summary', async () => {
    const onSummaryChange = vi.fn()
    vi.mocked(fetchGuideReviews).mockResolvedValueOnce({
      reviews: [],
      pagination: { page: 1, limit: 20, total: 0, pages: 0 },
      averageRating: null,
      reviewCount: 0,
      myReview: null,
    })
    vi.mocked(saveGuideReview)
      .mockResolvedValueOnce({
        review: {
          id: 'rev-my-1',
          guideUserId: 'guide-1',
          rating: 5,
          tripLocation: 'Calabar',
          comment: 'Best carnival tour!',
          createdAt: '2026-12-01T10:00:00.000Z',
          reviewer: { id: 'viewer-1', fullName: 'Kemi Adeyemi' },
        },
        averageRating: 5,
        reviewCount: 1,
      })
      .mockResolvedValueOnce({
        review: {
          id: 'rev-my-1',
          guideUserId: 'guide-1',
          rating: 4,
          tripLocation: 'Calabar',
          comment: 'Updated: great tour and punctuality.',
          createdAt: '2026-12-01T10:00:00.000Z',
          reviewer: { id: 'viewer-1', fullName: 'Kemi Adeyemi' },
        },
        averageRating: 4,
        reviewCount: 1,
      })
    vi.mocked(deleteMyGuideReview).mockResolvedValueOnce({
      deleted: true,
      averageRating: null,
      reviewCount: 0,
    })

    renderSection(
      {
        isAuthenticated: true,
        isEmailVerified: true,
        user: { id: 'viewer-1', fullName: 'Kemi Adeyemi' },
      },
      onSummaryChange,
    )

    await screen.findByText('No traveller reviews yet.')

    // 1. Create 5-star review
    fireEvent.click(screen.getByRole('button', { name: 'Rate 5 stars' }))
    fireEvent.change(screen.getByLabelText(/Destination/i), {
      target: { value: 'Calabar' },
    })
    fireEvent.change(screen.getByLabelText(/^Review/i), {
      target: { value: 'Best carnival tour!' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Submit review' }))

    await waitFor(() =>
      expect(saveGuideReview).toHaveBeenCalledWith('guide-1', {
        rating: 5,
        tripLocation: 'Calabar',
        comment: 'Best carnival tour!',
      }),
    )
    await waitFor(() => {
      expect(within(screen.getByRole('list')).getByText('Best carnival tour!')).toBeInTheDocument()
    })
    expect(screen.getByTestId('guide-rating-summary')).toHaveTextContent('5.0 (1 review)')

    // 2. Edit/update existing review to 4 stars
    fireEvent.click(screen.getByRole('button', { name: 'Rate 4 stars' }))
    fireEvent.change(screen.getByLabelText(/^Review/i), {
      target: { value: 'Updated: great tour and punctuality.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Update review' }))

    await waitFor(() =>
      expect(saveGuideReview).toHaveBeenLastCalledWith('guide-1', {
        rating: 4,
        tripLocation: 'Calabar',
        comment: 'Updated: great tour and punctuality.',
      }),
    )
    expect(screen.getByTestId('guide-rating-summary')).toHaveTextContent('4.0 (1 review)')

    // 3. Delete review with confirmation
    fireEvent.click(screen.getByRole('button', { name: 'Delete review' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))

    await waitFor(() => expect(deleteMyGuideReview).toHaveBeenCalledWith('guide-1'))
    expect(await screen.findByText('No traveller reviews yet.')).toBeInTheDocument()
    expect(screen.getByTestId('guide-rating-summary')).toHaveTextContent('No reviews yet')
  })
})
