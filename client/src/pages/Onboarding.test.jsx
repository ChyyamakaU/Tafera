import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import Onboarding from './Onboarding'
import {
  fetchOnboardingSuggestions,
  updateProfile,
  uploadProfileImage,
} from '../services/profile'
import { followUser, unfollowUser } from '../services/users'

vi.mock('../services/profile', () => ({
  fetchOnboardingSuggestions: vi.fn(),
  updateProfile: vi.fn(),
  uploadProfileImage: vi.fn(),
  completeOnboarding: vi.fn(),
}))

vi.mock('../services/users', () => ({
  followUser: vi.fn(),
  unfollowUser: vi.fn(),
}))

function LocationProbe() {
  const location = useLocation()
  return (
    <span data-testid="onboarding-location">
      {location.pathname}
      {location.search}
    </span>
  )
}

const renderOnboarding = ({
  initialEntry = '/onboarding',
  user = {
    id: 'user-1',
    fullName: 'Adaeze Nwosu',
    emailVerified: true,
    onboardingCompleted: false,
  },
  completeOnboarding = vi.fn().mockResolvedValue({ ...user, onboardingCompleted: true }),
  updateUser = vi.fn(),
} = {}) =>
  render(
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: true,
        isEmailVerified: true,
        isLoading: false,
        completeOnboarding,
        updateUser,
      }}
    >
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(fetchOnboardingSuggestions).mockResolvedValue([
    {
      id: 'guide-1',
      fullName: 'Tunde Bakare',
      city: 'Calabar',
      state: 'Cross River',
      bio: 'Obudu trail guide',
      isVerifiedTourGuide: true,
      isIdentityVerified: true,
      isOnline: true,
    },
    {
      id: 'trav-2',
      fullName: 'Kemi Adeyemi',
      city: 'Lagos',
      state: 'Lagos',
      bio: 'Weekend beach explorer',
      isVerifiedTourGuide: false,
      isIdentityVerified: true,
      isOnline: false,
    },
  ])
  vi.mocked(updateProfile).mockResolvedValue({
    id: 'user-1',
    fullName: 'Adaeze Nwosu',
    bio: 'Love hiking Obudu',
    city: 'Abuja',
    state: 'FCT',
  })
  vi.mocked(followUser).mockResolvedValue({ followingId: 'guide-1' })
  vi.mocked(unfollowUser).mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
})

describe('Onboarding 2-step flow', () => {
  it('saves Step 1 profile details, toggles Follow in Step 2, completes onboarding, and redirects to safe ?redirect=', async () => {
    const completeOnboarding = vi.fn().mockResolvedValue({ onboardingCompleted: true })
    const updateUser = vi.fn()

    renderOnboarding({
      initialEntry: '/onboarding?redirect=%2Fposts%2Fpost-42',
      completeOnboarding,
      updateUser,
    })

    expect(screen.getByTestId('onboarding-step-label')).toHaveTextContent('Step 1 of 2')

    fireEvent.change(screen.getByLabelText(/Short bio/i), {
      target: { value: 'Love hiking Obudu' },
    })
    fireEvent.change(screen.getByLabelText(/State \/ territory/i), {
      target: { value: 'Federal Capital Territory' },
    })
    expect(screen.getByLabelText('State capital')).toHaveValue('Abuja')
    expect(screen.getByLabelText('State capital')).toHaveAttribute('readonly')
    expect(screen.getByLabelText(/City/i)).toHaveValue('Abuja')

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

    await waitFor(() =>
      expect(updateProfile).toHaveBeenCalledWith({
        bio: 'Love hiking Obudu',
        city: 'Abuja',
        state: 'Federal Capital Territory',
      }),
    )
    expect(updateUser).toHaveBeenCalledTimes(1)

    // Step 2 loads suggestions
    expect(await screen.findByText('Tunde Bakare')).toBeInTheDocument()
    expect(screen.getByTestId('onboarding-step-label')).toHaveTextContent('Step 2 of 2')

    fireEvent.click(screen.getByRole('button', { name: 'Follow Tunde Bakare' }))
    await waitFor(() => expect(followUser).toHaveBeenCalledWith('guide-1'))
    expect(screen.getByTestId('onboarding-following-count')).toHaveTextContent(
      'Following 1 traveller',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Finish & explore feed' }))
    await waitFor(() => expect(completeOnboarding).toHaveBeenCalledTimes(1))
    expect(await screen.findByTestId('onboarding-location')).toHaveTextContent('/posts/post-42')
  })

  it('allows skipping Step 1 without saving and skipping onboarding cleanly to /feed (blocking unsafe redirects)', async () => {
    const completeOnboarding = vi.fn().mockResolvedValue({ onboardingCompleted: true })
    renderOnboarding({
      initialEntry: '/onboarding?redirect=%2F%2Fevil.com',
      completeOnboarding,
    })

    fireEvent.click(screen.getByRole('button', { name: 'Skip' }))
    expect(updateProfile).not.toHaveBeenCalled()
    expect(await screen.findByTestId('onboarding-step-label')).toHaveTextContent('Step 2 of 2')

    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))
    await waitFor(() => expect(completeOnboarding).toHaveBeenCalledTimes(1))
    expect(await screen.findByTestId('onboarding-location')).toHaveTextContent('/feed')
  })

  it('bypasses /onboarding immediately when user.onboardingCompleted is already true', async () => {
    renderOnboarding({
      user: {
        id: 'user-1',
        fullName: 'Existing Member',
        emailVerified: true,
        onboardingCompleted: true,
      },
    })

    expect(await screen.findByTestId('onboarding-location')).toHaveTextContent('/feed')
    expect(uploadProfileImage).not.toHaveBeenCalled()
  })
})
