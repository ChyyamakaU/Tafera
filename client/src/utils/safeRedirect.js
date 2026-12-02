/**
 * Validate a post-authentication redirect query parameter.
 * Only permits relative internal application paths starting with a single `/`
 * (blocking protocol-relative `//evil.com`, full external URLs, backslashes,
 * and control characters).
 */
export function getSafeRedirectPath(raw, fallback = null) {
  if (typeof raw !== 'string') return fallback
  const trimmed = raw.trim()
  if (!trimmed) return fallback
  if (!trimmed.startsWith('/')) return fallback
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback
  if (trimmed.includes('\\')) return fallback
  // Reject ASCII control characters (newlines, tabs, null bytes)
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i)
    if (code <= 0x1f || code === 0x7f) return fallback
  }

  try {
    const parsed = new URL(trimmed, 'https://tafera.local')
    if (parsed.origin !== 'https://tafera.local') return fallback
    if (!parsed.pathname.startsWith('/')) return fallback
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallback
  }
}

export function buildAuthLinkWithRedirect(authPath, currentPath) {
  const safePath = getSafeRedirectPath(currentPath)
  if (!safePath) return authPath
  return `${authPath}?redirect=${encodeURIComponent(safePath)}`
}
