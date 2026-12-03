import { useContext } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'

export default function NotFound() {
  const auth = useContext(AuthContext)
  const isAuthenticated = Boolean(auth?.isAuthenticated)
  const destination = isAuthenticated ? '/feed' : '/'
  const ctaLabel = isAuthenticated ? 'Back to Feed' : 'Back to Home'

  return (
    <main className="app-container flex min-h-[calc(100svh-14rem)] max-w-2xl flex-col items-center justify-center py-12">
      <div className="w-full rounded-2xl border border-tafera-border bg-tafera-surface p-8 text-center shadow-soft sm:p-12">
        <p className="inline-flex rounded-full bg-tafera-primary/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-tafera-primary">
          404 · Off the map
        </p>
        <h1 className="mt-4 font-heading text-3xl font-bold text-tafera-text sm:text-4xl">
          Page not found
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-tafera-text-muted sm:text-base">
          Sorry, we couldn&rsquo;t find the page you&rsquo;re looking for. The link may be
          outdated or the page may have moved.
        </p>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            to={destination}
            className="inline-flex items-center justify-center rounded-md bg-tafera-primary px-5 py-2.5 text-sm font-semibold text-tafera-on-primary transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-tafera-primary focus-visible:ring-offset-2"
          >
            {ctaLabel}
          </Link>
          {isAuthenticated && (
            <Link
              to="/destinations"
              className="inline-flex items-center justify-center rounded-md border border-tafera-border bg-tafera-card px-5 py-2.5 text-sm font-medium text-tafera-text transition-colors hover:border-tafera-primary hover:text-tafera-primary"
            >
              Explore Destinations
            </Link>
          )}
        </div>
      </div>
    </main>
  )
}
