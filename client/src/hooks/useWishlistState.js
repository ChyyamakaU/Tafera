import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import {
  fetchWishlists,
  removeWishlistItem,
  saveWishlistItem,
} from '../services/wishlists'

const listeners = new Set()

let store = {
  userId: null,
  loaded: false,
  loadingPromise: null,
  savedIds: {
    destination: new Set(),
    trip: new Set(),
  },
}

function emitChange() {
  for (const listener of listeners) {
    listener()
  }
}

export function resetWishlistCache() {
  store = {
    userId: null,
    loaded: false,
    loadingPromise: null,
    savedIds: {
      destination: new Set(),
      trip: new Set(),
    },
  }
  emitChange()
}

export function syncWishlistSavedIds(userId, savedIds) {
  store = {
    ...store,
    userId,
    loaded: true,
    loadingPromise: null,
    savedIds: {
      destination: new Set(savedIds?.destination || []),
      trip: new Set(savedIds?.trip || []),
    },
  }
  emitChange()
}

function setSavedFlag(itemType, itemId, saved) {
  const nextDestination = new Set(store.savedIds.destination)
  const nextTrip = new Set(store.savedIds.trip)
  const target = itemType === 'trip' ? nextTrip : nextDestination
  if (saved) {
    target.add(itemId)
  } else {
    target.delete(itemId)
  }
  store = {
    ...store,
    savedIds: {
      destination: nextDestination,
      trip: nextTrip,
    },
  }
  emitChange()
}

async function ensureWishlistsLoaded(userId) {
  if (!userId) return
  if (store.userId === userId && store.loaded) return
  if (store.userId === userId && store.loadingPromise) {
    await store.loadingPromise
    return
  }

  store = {
    userId,
    loaded: false,
    loadingPromise: null,
    savedIds: {
      destination: new Set(),
      trip: new Set(),
    },
  }

  const pending = fetchWishlists()
    .then((result) => {
      if (store.userId !== userId) return
      syncWishlistSavedIds(userId, result?.savedIds)
    })
    .catch(() => {
      if (store.userId !== userId) return
      store = { ...store, loaded: true, loadingPromise: null }
      emitChange()
    })

  store.loadingPromise = pending
  await pending
}

export function useWishlistState() {
  const { user, isAuthenticated } = useAuth()
  const [, setTick] = useState(0)

  useEffect(() => {
    const listener = () => setTick((n) => n + 1)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      if (store.userId !== null) {
        resetWishlistCache()
      }
      return
    }
    ensureWishlistsLoaded(user.id)
  }, [isAuthenticated, user?.id])

  const isSaved = useCallback(
    (itemType, itemId) => {
      if (!isAuthenticated || !itemId) return false
      const bucket = itemType === 'trip' ? store.savedIds.trip : store.savedIds.destination
      return bucket.has(itemId)
    },
    [isAuthenticated],
  )

  const toggleWishlist = useCallback(
    async (itemType, itemId) => {
      if (!isAuthenticated || !itemId) return false
      const currentlySaved =
        (itemType === 'trip' ? store.savedIds.trip : store.savedIds.destination).has(itemId)
      const nextSaved = !currentlySaved
      setSavedFlag(itemType, itemId, nextSaved)

      try {
        if (nextSaved) {
          await saveWishlistItem(itemType, itemId)
        } else {
          await removeWishlistItem(itemType, itemId)
        }
        return nextSaved
      } catch (err) {
        setSavedFlag(itemType, itemId, currentlySaved)
        throw err
      }
    },
    [isAuthenticated],
  )

  return {
    isSaved,
    toggleWishlist,
    loaded: store.loaded,
  }
}
