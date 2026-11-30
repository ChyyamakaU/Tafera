'use strict'

const PRESENCE_THROTTLE_MS = 2 * 60 * 1000
const MAX_CACHE_ENTRIES = 10_000

const lastWriteByUserId = new Map()

const pruneCacheIfNeeded = () => {
  if (lastWriteByUserId.size < MAX_CACHE_ENTRIES) return
  const oldestKey = lastWriteByUserId.keys().next().value
  if (oldestKey !== undefined) {
    lastWriteByUserId.delete(oldestKey)
  }
}

const touchUserPresence = async ({
  user,
  userModel,
  force = false,
  nowMs = Date.now(),
} = {}) => {
  const userId = user?.id
  if (!userId) return { updated: false, timestamp: null }

  const previous = lastWriteByUserId.get(userId)
  if (!force && previous !== undefined && nowMs - previous < PRESENCE_THROTTLE_MS) {
    return { updated: false, timestamp: new Date(previous) }
  }

  pruneCacheIfNeeded()
  lastWriteByUserId.set(userId, nowMs)
  const timestamp = new Date(nowMs)

  try {
    if (userModel && typeof userModel.update === 'function') {
      await userModel.update(
        { lastActiveAt: timestamp },
        { where: { id: userId }, silent: true },
      )
    } else if (user && typeof user.update === 'function') {
      await user.update({ lastActiveAt: timestamp }, { silent: true })
    }
    if (user && typeof user === 'object') {
      user.lastActiveAt = timestamp
    }
    return { updated: true, timestamp }
  } catch {
    // Presence updates are best-effort and must never fail authenticated requests.
    return { updated: false, timestamp: null }
  }
}

const clearPresenceCache = () => {
  lastWriteByUserId.clear()
}

module.exports = {
  PRESENCE_THROTTLE_MS,
  touchUserPresence,
  clearPresenceCache,
}
