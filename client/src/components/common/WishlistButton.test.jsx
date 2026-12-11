import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import WishlistButton from './WishlistButton'
import { resetWishlistCache } from '../../hooks/useWishlistState'
import {
  fetchWishlists,
  removeWishlistItem,
  saveWishlistItem,
} from '../../services/wishlists'

vi.mock('../../services/wishlists', () => ({
  fetchWishlists: vi.fn(),
  saveWishlistItem: vi.fn(),
  removeWishlistItem: vi.fn(),
}))

const renderButton = (authValue, props = {}) =>
  render(
    <MemoryRouter initialEntries={['/destinations/obudu']}>
      <AuthContext.Provider value={authValue}>
        <Routes>
          <Route
            path="/destinations/obudu"
            element={
              <WishlistButton
                itemType="destination"
                itemId="dest-1"
                itemName="Obudu Mountain Resort"
                {...props}
              />
            }
          />
          <Route path="/login" element={<div>Login Page</div>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  )

describe('WishlistButton', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    resetWishlistCache()
    fetchWishlists.mockResolvedValue({
      destinations: [],
      trips: [],
      savedIds: { destination: [], trip: [] },
    })
    saveWishlistItem.mockResolvedValue({ created: true })
    removeWishlistItem.mockResolvedValue({ removed: true })
  })

  afterEach(() => {
    cleanup()
    resetWishlistCache()
  })

  it('toggles saved state optimistically for authenticated users', async () => {
    renderButton({
      isAuthenticated: true,
      isEmailVerified: true,
      user: { id: 'user-1' },
    })

    const btn = await screen.findByRole('button', {
      name: /Save Obudu Mountain Resort to Want to Go/i,
    })
    expect(btn).toHaveAttribute('aria-pressed', 'false')

    fireEvent.click(btn)

    await waitFor(() =>
      expect(saveWishlistItem).toHaveBeenCalledWith('destination', 'dest-1'),
    )
    expect(
      screen.getByRole('button', {
        name: /Remove Obudu Mountain Resort from Want to Go/i,
      }),
    ).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(
      screen.getByRole('button', {
        name: /Remove Obudu Mountain Resort from Want to Go/i,
      }),
    )

    await waitFor(() =>
      expect(removeWishlistItem).toHaveBeenCalledWith('destination', 'dest-1'),
    )
    expect(
      screen.getByRole('button', {
        name: /Save Obudu Mountain Resort to Want to Go/i,
      }),
    ).toHaveAttribute('aria-pressed', 'false')
  })

  it('redirects guests to /login instead of silently failing', async () => {
    renderButton({
      isAuthenticated: false,
      isEmailVerified: false,
      user: null,
    })

    const btn = screen.getByRole('button', {
      name: /Sign in to save Obudu Mountain Resort to Want to Go/i,
    })
    fireEvent.click(btn)

    expect(await screen.findByText('Login Page')).toBeInTheDocument()
    expect(saveWishlistItem).not.toHaveBeenCalled()
  })
})
