import { useContext } from 'react'
import { Link } from 'react-router-dom'
import { AuthContext } from '../contexts/AuthContext'

export default function NotFound() {
  const auth = useContext(AuthContext)
  const isAuthenticated = Boolean(auth?.isAuthenticated)
  const destination = isAuthenticated ? '/feed' : '/'
  const ctaLabel = isAuthenticated ? 'Back to Feed' : 'Back to Home'

  return (
    <main className="bg-[#FAF8F3]">
      <div className="app-container flex min-h-[calc(100svh-14rem)] max-w-2xl flex-col items-center justify-center py-12">
        <div className="w-full rounded-3xl border border-[#E8E4DA] bg-white p-8 text-center shadow-sm sm:p-12">
          <p className="inline-flex rounded-full bg-[#E1EFE6] px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.16em] text-[#14362B]">
            404 · Off the map
          </p>
          <h1 className="mt-4 font-heading text-3xl font-bold text-[#14362B] sm:text-4xl">
            Page not found
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[#4A5550] sm:text-base">
            Sorry, we couldn&rsquo;t find the page you&rsquo;re looking for. The link may be
            outdated or the page may have moved.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={destination}
              className="inline-flex items-center justify-center rounded-full bg-[#F26744] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F26744] focus-visible:ring-offset-2"
            >
              {ctaLabel}
            </Link>
            {isAuthenticated && (
              <Link
                to="/destinations"
                className="inline-flex items-center justify-center rounded-full border border-[#E8E4DA] bg-white px-5 py-2.5 text-sm font-medium text-[#14362B] transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
              >
                Explore Destinations
              </Link>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
