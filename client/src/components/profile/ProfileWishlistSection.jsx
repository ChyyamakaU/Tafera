import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { syncWishlistSavedIds } from '../../hooks/useWishlistState'
import { fetchWishlists, removeWishlistItem } from '../../services/wishlists'
import { getBudgetTierMeta } from '../../utils/destinationMetadata'
import { formatTripBudget } from '../../utils/tripFormatting'
import { getErrorMessage } from '../../services/errors'

export default function ProfileWishlistSection() {
  const { user, isAuthenticated } = useAuth()
  const [destinations, setDestinations] = useState([])
  const [trips, setTrips] = useState([])
  const [activeTab, setActiveTab] = useState('destinations')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [removingKey, setRemovingKey] = useState(null)

  const loadWishlists = useCallback(async () => {
    if (!isAuthenticated) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const result = await fetchWishlists()
      setDestinations(result.destinations || [])
      setTrips(result.trips || [])
      if (user?.id) {
        syncWishlistSavedIds(user.id, result.savedIds)
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [isAuthenticated, user?.id])

  useEffect(() => {
    loadWishlists()
  }, [loadWishlists])

  const handleRemove = async (itemType, itemId) => {
    const key = `${itemType}-${itemId}`
    setRemovingKey(key)
    setError(null)
    try {
      await removeWishlistItem(itemType, itemId)
      const nextDestinations =
        itemType === 'destination'
          ? destinations.filter((item) => item.id !== itemId)
          : destinations
      const nextTrips =
        itemType === 'trip'
          ? trips.filter((item) => item.id !== itemId)
          : trips
      setDestinations(nextDestinations)
      setTrips(nextTrips)
      if (user?.id) {
        syncWishlistSavedIds(user.id, {
          destination: nextDestinations.map((item) => item.id),
          trip: nextTrips.map((item) => item.id),
        })
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setRemovingKey(null)
    }
  }

  const totalCount = destinations.length + trips.length

  return (
    <section
      aria-labelledby="profile-wishlist-heading"
      className="mt-8 rounded-3xl border border-[#E8E4DA] bg-white p-6 shadow-sm sm:p-8"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E8E4DA] pb-5">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#E1EFE6] px-3.5 py-1 font-nav text-[11px] font-semibold uppercase tracking-widest text-[#14362B]">
            Want to Go
          </span>
          <h2
            id="profile-wishlist-heading"
            className="mt-2.5 font-heading text-2xl font-semibold tracking-tight text-[#14362B]"
          >
            Saved destinations &amp; trips
          </h2>
          <p className="mt-1 text-sm text-[#4A5550]">
            Places and group adventures you have bookmarked for future journeys.
          </p>
        </div>

        <div
          className="inline-flex rounded-full border border-[#E8E4DA] bg-[#FAF8F3] p-1"
          role="tablist"
          aria-label="Want to Go filter"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'destinations'}
            onClick={() => setActiveTab('destinations')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'destinations'
                ? 'bg-[#14362B] text-[#FAF8F3] shadow-sm'
                : 'text-[#4A5550] hover:text-[#14362B]'
            }`}
          >
            Destinations ({destinations.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'trips'}
            onClick={() => setActiveTab('trips')}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'trips'
                ? 'bg-[#14362B] text-[#FAF8F3] shadow-sm'
                : 'text-[#4A5550] hover:text-[#14362B]'
            }`}
          >
            Group Trips ({trips.length})
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F26744]/30 bg-[#FDECE8] px-4 py-3 text-sm text-[#B83B1D]"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadWishlists}
            className="font-semibold text-[#14362B] underline hover:text-[#F26744]"
          >
            Try again
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2" aria-label="Loading Want to Go list">
          {[1, 2].map((item) => (
            <div
              key={item}
              className="h-24 animate-pulse rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3]"
            />
          ))}
        </div>
      ) : activeTab === 'destinations' ? (
        destinations.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-[#D8D2C5] bg-[#FAF8F3] px-6 py-8 text-center">
            <p className="text-sm font-medium text-[#14362B]">
              {totalCount === 0
                ? 'Your Want to Go list is empty.'
                : 'No saved destinations yet.'}
            </p>
            <p className="mt-1 text-xs text-[#4A5550]">
              Bookmark destinations as you explore Nigeria to keep track of places to visit next.
            </p>
            <Link
              to="/destinations"
              className="mt-4 inline-flex items-center justify-center rounded-full bg-[#F26744] px-5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
            >
              Explore destinations
            </Link>
          </div>
        ) : (
          <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {destinations.map((dest) => {
              const budgetMeta = getBudgetTierMeta(dest.budgetTier)
              const busy = removingKey === `destination-${dest.id}`
              return (
                <li
                  key={dest.id}
                  className="flex items-start justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {dest.state && (
                        <span className="rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-[11px] font-semibold text-[#14362B]">
                          {dest.state}
                        </span>
                      )}
                      {budgetMeta && (
                        <span className="rounded-full bg-[#FDF3DC] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5A00]">
                          {budgetMeta.label}
                        </span>
                      )}
                    </div>
                    <Link
                      to={`/destinations/${dest.slug}`}
                      className="mt-2 block truncate font-heading text-lg font-semibold text-[#14362B] transition-colors hover:text-[#F26744]"
                    >
                      {dest.name}
                    </Link>
                    <p className="mt-0.5 truncate text-xs text-[#4A5550]">
                      {dest.location || dest.country}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRemove('destination', dest.id)}
                    className="shrink-0 rounded-full border border-[#E8E4DA] bg-white px-3 py-1 text-xs font-semibold text-[#B83B1D] transition-colors hover:border-[#F26744] hover:bg-[#FDECE8] disabled:opacity-50"
                  >
                    {busy ? 'Removing…' : 'Remove'}
                  </button>
                </li>
              )
            })}
          </ul>
        )
      ) : trips.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-[#D8D2C5] bg-[#FAF8F3] px-6 py-8 text-center">
          <p className="text-sm font-medium text-[#14362B]">
            No saved trips yet.
          </p>
          <p className="mt-1 text-xs text-[#4A5550]">
            Save open community group trips to revisit dates, budgets, and itineraries later.
          </p>
          <Link
            to="/group-travel"
            className="mt-4 inline-flex items-center justify-center rounded-full bg-[#F26744] px-5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#DF5633] hover:text-white"
          >
            Browse group trips
          </Link>
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {trips.map((trip) => {
            const compactBudget = formatTripBudget(
              trip.estimatedBudget,
              trip.budgetCurrency,
              { compact: true },
            )
            const busy = removingKey === `trip-${trip.id}`
            return (
              <li
                key={trip.id}
                className="flex items-start justify-between gap-3 rounded-2xl border border-[#E8E4DA] bg-[#FAF8F3] p-4"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-[#E1EFE6] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#14362B]">
                      {trip.status}
                    </span>
                    {compactBudget && (
                      <span className="rounded-full bg-[#FDF3DC] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A5A00]">
                        {compactBudget}
                      </span>
                    )}
                  </div>
                  <Link
                    to={`/trips/${trip.id}`}
                    className="mt-2 block truncate font-heading text-lg font-semibold text-[#14362B] transition-colors hover:text-[#F26744]"
                  >
                    {trip.title}
                  </Link>
                  <p className="mt-0.5 text-xs text-[#4A5550]">
                    {trip.startDate} – {trip.endDate}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleRemove('trip', trip.id)}
                  className="shrink-0 rounded-full border border-[#E8E4DA] bg-white px-3 py-1 text-xs font-semibold text-[#B83B1D] transition-colors hover:border-[#F26744] hover:bg-[#FDECE8] disabled:opacity-50"
                >
                  {busy ? 'Removing…' : 'Remove'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
