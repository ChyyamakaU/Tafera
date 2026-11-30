import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchSafetyAlerts } from '../../services/safetyAlerts'

export default function CitySafetyBanner({ state = '', city = '', className = '' }) {
  const [alerts, setAlerts] = useState([])

  useEffect(() => {
    let active = true
    fetchSafetyAlerts({
      status: 'active',
      limit: 3,
      ...(state ? { state } : {}),
      ...(city ? { city } : {}),
    })
      .then((result) => {
        if (active && Array.isArray(result?.alerts)) {
          setAlerts(result.alerts)
        }
      })
      .catch(() => {
        // Contextual banner should never disrupt destination or group trip browsing.
      })
    return () => {
      active = false
    }
  }, [state, city])

  if (alerts.length === 0) return null

  const topAlert = alerts[0]
  const qs = new URLSearchParams()
  if (state) qs.set('state', state)
  if (city) qs.set('city', city)
  const safetyHref = qs.toString() ? `/safety?${qs.toString()}` : '/safety'

  const isHighAlert = topAlert.severity === 'high_alert'

  return (
    <aside
      aria-label="City Safety Notice"
      className={`rounded-xl border p-4 shadow-soft ${
        isHighAlert
          ? 'border-red-500/35 bg-red-500/10'
          : 'border-amber-500/35 bg-amber-500/10'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                isHighAlert
                  ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                  : 'bg-amber-500/20 text-amber-800 dark:text-amber-300'
              }`}
            >
              City Safety Notice
            </span>
            <span className="text-xs font-semibold text-tafera-text">
              {alerts.length} active {alerts.length === 1 ? 'update' : 'updates'}
              {state ? ` in ${state}` : ''}
            </span>
          </div>
          <p className="mt-1.5 text-sm font-semibold text-tafera-text">
            {topAlert.title}
          </p>
          <p className="mt-0.5 text-xs text-tafera-text-muted">
            {topAlert.corridorOrLandmark} · {topAlert.city}, {topAlert.state}
          </p>
        </div>

        <Link
          to={safetyHref}
          className="shrink-0 rounded-md border border-tafera-border bg-tafera-card px-3 py-1.5 text-xs font-semibold text-tafera-primary transition-colors hover:bg-tafera-surface"
        >
          View Safety Alerts →
        </Link>
      </div>
    </aside>
  )
}
