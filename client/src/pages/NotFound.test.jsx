import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'
import NotFound from './NotFound'

afterEach(() => {
  cleanup()
})

describe('NotFound page', () => {
  it('renders on unmatched routes with Back to Home link for logged-out visitors', () => {
    render(
      <AuthContext.Provider
        value={{ isAuthenticated: false, isEmailVerified: false, isLoading: false, user: null }}
      >
        <MemoryRouter initialEntries={['/some/unknown/page']}>
          <Routes>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Home' })).toHaveAttribute('href', '/')
  })

  it('links authenticated users back to /feed', () => {
    render(
      <AuthContext.Provider
        value={{
          isAuthenticated: true,
          isEmailVerified: true,
          isLoading: false,
          user: { id: 'u-1', fullName: 'Adaeze' },
        }}
      >
        <MemoryRouter initialEntries={['/nope']}>
          <Routes>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    expect(screen.getByRole('link', { name: 'Back to Feed' })).toHaveAttribute('href', '/feed')
  })
})
