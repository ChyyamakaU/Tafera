'use strict'

const DEFAULT_NOTIFICATION_PREFERENCES = Object.freeze({
  groupTrips: true,
  tourGuides: true,
  social: true,
  safetyAlerts: true,
  emailDigest: true,
})

const DEFAULT_USER_PREFERENCES = Object.freeze({
  profileVisibility: 'public',
  defaultAnonymousSafetyAlerts: false,
  allowPrivateMessages: true,
  showOnlineStatus: true,
  emailMessageAlerts: true,
  allowRequestsFromVerifiedOnly: false,
  homeState: null,
  homeCity: null,
  currency: 'NGN',
  notifications: DEFAULT_NOTIFICATION_PREFERENCES,
})

const normalizeUserPreferences = (raw = {}) => {
  const source = raw && typeof raw === 'object' ? raw : {}
  const rawNotif =
    source.notifications && typeof source.notifications === 'object'
      ? source.notifications
      : {}

  return {
    profileVisibility:
      source.profileVisibility === 'members_only' ? 'members_only' : 'public',
    defaultAnonymousSafetyAlerts: Boolean(source.defaultAnonymousSafetyAlerts),
    allowPrivateMessages:
      typeof source.allowPrivateMessages === 'boolean'
        ? source.allowPrivateMessages
        : DEFAULT_USER_PREFERENCES.allowPrivateMessages,
    showOnlineStatus:
      typeof source.showOnlineStatus === 'boolean'
        ? source.showOnlineStatus
        : DEFAULT_USER_PREFERENCES.showOnlineStatus,
    emailMessageAlerts:
      typeof source.emailMessageAlerts === 'boolean'
        ? source.emailMessageAlerts
        : DEFAULT_USER_PREFERENCES.emailMessageAlerts,
    allowRequestsFromVerifiedOnly: Boolean(source.allowRequestsFromVerifiedOnly),
    homeState:
      typeof source.homeState === 'string' && source.homeState.trim()
        ? source.homeState.trim()
        : null,
    homeCity:
      typeof source.homeCity === 'string' && source.homeCity.trim()
        ? source.homeCity.trim()
        : null,
    currency: source.currency === 'USD' ? 'USD' : 'NGN',
    notifications: {
      groupTrips:
        typeof rawNotif.groupTrips === 'boolean'
          ? rawNotif.groupTrips
          : DEFAULT_NOTIFICATION_PREFERENCES.groupTrips,
      tourGuides:
        typeof rawNotif.tourGuides === 'boolean'
          ? rawNotif.tourGuides
          : DEFAULT_NOTIFICATION_PREFERENCES.tourGuides,
      social:
        typeof rawNotif.social === 'boolean'
          ? rawNotif.social
          : DEFAULT_NOTIFICATION_PREFERENCES.social,
      safetyAlerts:
        typeof rawNotif.safetyAlerts === 'boolean'
          ? rawNotif.safetyAlerts
          : DEFAULT_NOTIFICATION_PREFERENCES.safetyAlerts,
      emailDigest:
        typeof rawNotif.emailDigest === 'boolean'
          ? rawNotif.emailDigest
          : DEFAULT_NOTIFICATION_PREFERENCES.emailDigest,
    },
  }
}

const mergeUserPreferences = (existing, patch = {}) => {
  const base = normalizeUserPreferences(existing)
  const next = { ...base }

  if (patch.profileVisibility !== undefined) {
    next.profileVisibility = patch.profileVisibility
  }
  if (patch.defaultAnonymousSafetyAlerts !== undefined) {
    next.defaultAnonymousSafetyAlerts = Boolean(patch.defaultAnonymousSafetyAlerts)
  }
  if (patch.allowPrivateMessages !== undefined) {
    next.allowPrivateMessages = Boolean(patch.allowPrivateMessages)
  }
  if (patch.showOnlineStatus !== undefined) {
    next.showOnlineStatus = Boolean(patch.showOnlineStatus)
  }
  if (patch.emailMessageAlerts !== undefined) {
    next.emailMessageAlerts = Boolean(patch.emailMessageAlerts)
  }
  if (patch.allowRequestsFromVerifiedOnly !== undefined) {
    next.allowRequestsFromVerifiedOnly = Boolean(patch.allowRequestsFromVerifiedOnly)
  }
  if (patch.homeState !== undefined) {
    next.homeState = patch.homeState
  }
  if (patch.homeCity !== undefined) {
    next.homeCity = patch.homeCity
  }
  if (patch.currency !== undefined) {
    next.currency = patch.currency
  }
  if (patch.notifications && typeof patch.notifications === 'object') {
    next.notifications = {
      ...base.notifications,
      ...patch.notifications,
    }
  }

  return normalizeUserPreferences(next)
}

module.exports = {
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEFAULT_USER_PREFERENCES,
  normalizeUserPreferences,
  mergeUserPreferences,
}
