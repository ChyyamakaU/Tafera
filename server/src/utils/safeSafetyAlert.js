'use strict'

const {
  resolveIsIdentityVerified,
  resolveIsVerifiedTourGuide,
} = require('./safeUser')

const toPlain = (value) => {
  if (!value || typeof value !== 'object') return null
  return typeof value.get === 'function' ? value.get({ plain: true }) : value
}

const toSafeAuthor = (user) => {
  const source = toPlain(user)
  if (!source) return null
  return {
    id: source.id,
    fullName: source.fullName,
    username: source.username ?? null,
    profileImage: source.profileImage ?? null,
    isIdentityVerified: resolveIsIdentityVerified(source),
    isVerifiedTourGuide: resolveIsVerifiedTourGuide(source),
  }
}

// Strict anti-doxxing public serializer for community safety alerts:
// - NEVER exposes raw NIN, email, exact private coordinates, or authorId when hidden.
// - When hideReporterIdentity is true, strips author personal info completely and
//   returns reporterLabel ("Verified Community Member" or "Verified Tour Guide").
const toPublicSafetyAlert = (
  alert,
  { viewerUserId = null, viewerRole = null, myVotes = [] } = {},
) => {
  const source = toPlain(alert)
  if (!source || source.status === 'removed') return null

  const authorSource = toPlain(source.author)
  const isGuide = resolveIsVerifiedTourGuide(authorSource)
  const hideIdentity = Boolean(source.hideReporterIdentity)

  const nowMs = Date.now()
  const expiresMs = source.expiresAt ? new Date(source.expiresAt).getTime() : null
  const effectiveStatus =
    source.status === 'active' && expiresMs !== null && expiresMs <= nowMs
      ? 'expired'
      : source.status

  const reporterLabel = hideIdentity
    ? isGuide
      ? 'Verified Tour Guide'
      : 'Verified Community Member'
    : authorSource?.fullName || 'Verified Community Member'

  return {
    id: source.id,
    city: source.city,
    state: source.state,
    corridorOrLandmark: source.corridorOrLandmark,
    category: source.category,
    severity: source.severity,
    title: source.title,
    summary: source.summary,
    status: effectiveStatus,
    isAdminVerified: Boolean(source.isAdminVerified),
    hideReporterIdentity: hideIdentity,
    reporterLabel,
    reporterBadge: isGuide ? 'Verified Tour Guide Report' : 'Verified Member Report',
    author: hideIdentity ? null : toSafeAuthor(authorSource),
    confirmCount: Number(source.confirmCount || 0),
    resolvedVoteCount: Number(source.resolvedVoteCount || 0),
    flagCount: Number(source.flagCount || 0),
    expiresAt: source.expiresAt ?? null,
    resolvedAt: source.resolvedAt ?? null,
    canResolve: Boolean(
      viewerRole === 'admin' ||
        (viewerUserId && source.authorId && source.authorId === viewerUserId),
    ),
    myVotes: Array.isArray(myVotes) ? myVotes : [],
    createdAt: source.createdAt ?? null,
    updatedAt: source.updatedAt ?? null,
  }
}

// Admin serializer includes author moderation details (never NIN or selfie).
const toAdminSafetyAlert = (alert) => {
  const source = toPlain(alert)
  if (!source) return null
  const author = toPlain(source.author)

  return {
    id: source.id,
    city: source.city,
    state: source.state,
    corridorOrLandmark: source.corridorOrLandmark,
    category: source.category,
    severity: source.severity,
    title: source.title,
    summary: source.summary,
    status: source.status,
    isAdminVerified: Boolean(source.isAdminVerified),
    hideReporterIdentity: Boolean(source.hideReporterIdentity),
    confirmCount: Number(source.confirmCount || 0),
    resolvedVoteCount: Number(source.resolvedVoteCount || 0),
    flagCount: Number(source.flagCount || 0),
    expiresAt: source.expiresAt ?? null,
    resolvedAt: source.resolvedAt ?? null,
    author: author
      ? {
          id: author.id,
          fullName: author.fullName,
          email: author.email ?? null,
          username: author.username ?? null,
          isIdentityVerified: resolveIsIdentityVerified(author),
          isVerifiedTourGuide: resolveIsVerifiedTourGuide(author),
        }
      : null,
    createdAt: source.createdAt ?? null,
    updatedAt: source.updatedAt ?? null,
  }
}

module.exports = {
  toPublicSafetyAlert,
  toAdminSafetyAlert,
}
