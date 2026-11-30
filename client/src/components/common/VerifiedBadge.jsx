export function VerifiedUserBadge({ compact = false, className = '' }) {
  return (
    <span
      title="NIN and selfie verified Tafera member"
      aria-label="Verified Member"
      className={`inline-flex items-center gap-1 rounded-full bg-sky-500/15 font-semibold text-sky-700 dark:text-sky-300 ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
      } ${className}`}
    >
      <svg
        className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M12.516 2.17a.75.75 0 00-1.032 0 11.209 11.209 0 01-7.877 3.08.75.75 0 00-.722.515A12.74 12.74 0 002.25 9.75c0 5.942 4.064 10.933 9.563 12.348a.749.749 0 00.374 0c5.499-1.415 9.563-6.406 9.563-12.348 0-1.39-.223-2.73-.635-3.985a.75.75 0 00-.722-.516l-.143.001c-2.996 0-5.717-1.17-7.734-3.08zm3.094 8.016a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z"
          clipRule="evenodd"
        />
      </svg>
      <span>Verified Member</span>
    </span>
  )
}

export function VerifiedGuideBadge({ compact = false, className = '' }) {
  return (
    <span
      title="Approved Tafera Tour Guide (NIN and selfie verified)"
      aria-label="Verified Tour Guide"
      className={`inline-flex items-center gap-1 rounded-full bg-emerald-500/15 font-semibold text-emerald-700 dark:text-emerald-300 ${
        compact ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs'
      } ${className}`}
    >
      <svg
        className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'}
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.006z"
          clipRule="evenodd"
        />
      </svg>
      <span>Verified Tour Guide</span>
    </span>
  )
}

// Renders strictly NIN+Selfie identity and/or approved Tour Guide badges.
// Baseline email verification alone NEVER renders a badge.
export function VerifiedBadges({ user, compact = false, className = '' }) {
  if (!user) return null
  const showMember = user.isIdentityVerified === true
  const showGuide = user.isVerifiedTourGuide === true

  if (!showMember && !showGuide) return null

  return (
    <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
      {showMember && <VerifiedUserBadge compact={compact} />}
      {showGuide && <VerifiedGuideBadge compact={compact} />}
    </span>
  )
}

export default VerifiedBadges
