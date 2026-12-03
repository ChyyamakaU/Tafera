import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import ErrorBoundary from './ErrorBoundary'

function BrokenChild() {
  throw new Error('Boom during render')
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ErrorBoundary', () => {
  it('catches runtime render errors and shows recovery UI with Reload page and Back to Feed', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onError = vi.fn()
    const onReload = vi.fn()

    render(
      <ErrorBoundary onError={onError} onReload={onReload}>
        <BrokenChild />
      </ErrorBoundary>,
    )

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Something unexpected happened' }),
    ).toBeInTheDocument()
    expect(onError).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Reload page' }))
    expect(onReload).toHaveBeenCalledTimes(1)

    expect(screen.getByRole('link', { name: 'Back to Feed' })).toHaveAttribute(
      'href',
      '/feed',
    )

    consoleErrorSpy.mockRestore()
  })
})
