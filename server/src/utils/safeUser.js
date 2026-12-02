// Explicit allowlist for user data that may leave the API boundary. Never
// build a response by removing fields from a model instance: new sensitive
// columns would otherwise be exposed by default.
const SAFE_USER_FIELDS = Object.freeze([
  'id',
  'fullName',
  'username',
  'email',
  'profileImage',
  'bio',
  'city',
  'state',
  'websiteUrl',
  'instagramUrl',
  'tiktokUrl',
  'youtubeUrl',
  'role',
  'status',
  'createdAt',
  'updatedAt',
])

const toSafeUser = (user) => {
  if (!user || typeof user !== 'object') return null

  const source =
    typeof user.get === 'function' ? user.get({ plain: true }) : user

  const safeUser = {}

  for (const field of SAFE_USER_FIELDS) {
    if (source[field] !== undefined) {
      safeUser[field] = source[field]
    }
  }

  return safeUser
}

const resolveIsIdentityVerified = (source) => {
  if (!source || typeof source !== 'object') return false
  if (typeof source.isIdentityVerified === 'boolean') {
    return source.isIdentityVerified
  }
  return source.identityVerificationStatus === 'verified'
}

const resolveIsVerifiedTourGuide = (source) => {
  if (!source || typeof source !== 'object') return false
  if (typeof source.isVerifiedTourGuide === 'boolean') {
    return source.isVerifiedTourGuide
  }
  if (source.tourGuideProfile !== undefined) {
    return source.tourGuideProfile?.verificationStatus === 'verified'
  }
  return false
}

const ONLINE_WINDOW_MS = 5 * 60 * 1000
const SYSTEM_ACCOUNT_USERNAME = 'tafera'
const SYSTEM_ACCOUNT_EMAIL = 'welcome@tafera.app'

const resolveAllowPrivateMessages = (source) => {
  if (!source || typeof source !== 'object') return true
  if (typeof source.allowPrivateMessages === 'boolean') {
    return source.allowPrivateMessages
  }
  if (
    source.preferences &&
    typeof source.preferences === 'object' &&
    typeof source.preferences.allowPrivateMessages === 'boolean'
  ) {
    return source.preferences.allowPrivateMessages
  }
  return true
}

const resolveIsOnline = (source, nowMs = Date.now()) => {
  if (!source || typeof source !== 'object') return false
  if (
    source.username === SYSTEM_ACCOUNT_USERNAME ||
    source.email === SYSTEM_ACCOUNT_EMAIL
  ) {
    return false
  }
  if (
    source.preferences &&
    typeof source.preferences === 'object' &&
    source.preferences.showOnlineStatus === false
  ) {
    return false
  }
  if (source.lastActiveAt !== undefined && source.lastActiveAt !== null) {
    const ts = new Date(source.lastActiveAt).getTime()
    if (Number.isNaN(ts)) return false
    return nowMs - ts <= ONLINE_WINDOW_MS
  }
  if (typeof source.isOnline === 'boolean') {
    return source.isOnline
  }
  return false
}

// Adds derived, non-sensitive verification flags for API responses. The raw
// emailVerifiedAt timestamp, NIN digits/hash, and selfie URL are never exposed.
const toPublicUser = (user) => {
  const safeUser = toSafeUser(user)

  if (!safeUser) return null

  const source =
    typeof user.get === 'function' ? user.get({ plain: true }) : user

  if (source.emailVerifiedAt !== undefined) {
    safeUser.emailVerified = source.emailVerifiedAt !== null
  }

  safeUser.isIdentityVerified = resolveIsIdentityVerified(source)
  safeUser.identityVerificationStatus =
    source.identityVerificationStatus ||
    (safeUser.isIdentityVerified ? 'verified' : 'unverified')
  safeUser.isVerifiedTourGuide = resolveIsVerifiedTourGuide(source)
  safeUser.onboardingCompleted = Boolean(source.onboardingCompleted)

  return safeUser
}

// Public profiles are read by anyone, so they use a much smaller allowlist than
// the authenticated user representation. Email, role, status, email verification
// state, NIN/selfie details, authVersion and activity timestamps are excluded.
// NOTE: PUBLIC_PROFILE_FIELDS contains real User model attributes safe for
// Sequelize `attributes` queries; derived badge booleans are appended in
// toPublicProfile().
const PUBLIC_PROFILE_FIELDS = Object.freeze([
  'id',
  'fullName',
  'profileImage',
  'bio',
  'username',
  'city',
  'state',
  'websiteUrl',
  'instagramUrl',
  'tiktokUrl',
  'youtubeUrl',
  'createdAt',
])

const PUBLIC_PROFILE_QUERY_ATTRIBUTES = Object.freeze([
  ...PUBLIC_PROFILE_FIELDS,
  'identityVerificationStatus',
  'preferences',
  'lastActiveAt',
])

const PUBLIC_PROFILE_RESPONSE_FIELDS = Object.freeze([
  ...PUBLIC_PROFILE_FIELDS,
  'isIdentityVerified',
  'isVerifiedTourGuide',
  'allowPrivateMessages',
  'isOnline',
])

const toPublicProfile = (user) => {
  if (!user || typeof user !== 'object') return null

  const source =
    typeof user.get === 'function' ? user.get({ plain: true }) : user

  const profile = {}

  for (const field of PUBLIC_PROFILE_FIELDS) {
    if (source[field] !== undefined) {
      profile[field] = source[field]
    }
  }

  profile.isIdentityVerified = resolveIsIdentityVerified(source)
  profile.isVerifiedTourGuide = resolveIsVerifiedTourGuide(source)
  profile.allowPrivateMessages = resolveAllowPrivateMessages(source)
  profile.isOnline = resolveIsOnline(source)

  return profile
}

module.exports = {
  ONLINE_WINDOW_MS,
  SAFE_USER_FIELDS,
  PUBLIC_PROFILE_FIELDS,
  PUBLIC_PROFILE_QUERY_ATTRIBUTES,
  PUBLIC_PROFILE_RESPONSE_FIELDS,
  resolveIsIdentityVerified,
  resolveIsVerifiedTourGuide,
  resolveAllowPrivateMessages,
  resolveIsOnline,
  toSafeUser,
  toPublicUser,
  toPublicProfile,
}
