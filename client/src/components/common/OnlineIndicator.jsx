export default function OnlineIndicator({
  isOnline,
  size = 'sm',
  ringClass = 'ring-tafera-surface',
  className = '',
}) {
  if (!isOnline) return null

  const sizeClass = size === 'lg' ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5'

  return (
    <span
      data-testid="online-indicator"
      role="status"
      aria-label="Online now"
      title="Active now"
      className={`pointer-events-none absolute bottom-0 right-0 block rounded-full bg-emerald-500 ring-2 ${ringClass} ${sizeClass} ${className}`}
    />
  )
}
