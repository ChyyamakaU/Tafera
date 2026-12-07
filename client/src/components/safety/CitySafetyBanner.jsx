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
      className={`rounded-2xl border p-4 shadow-sm sm:p-5 ${
        isHighAlert
          ? 'border-[#F26744]/30 bg-[#FDECE8]'
          : 'border-[#D99B16]/30 bg-[#FDF3DC]'
      } ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-3 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                isHighAlert
                  ? 'bg-white/80 text-[#B83B1D]'
                  : 'bg-white/80 text-[#8A5A00]'
              }`}
            >
              City Safety Notice
            </span>
            <span className="text-xs font-semibold text-[#14362B]">
              {alerts.length} active {alerts.length === 1 ? 'update' : 'updates'}
              {state ? ` in ${state}` : ''}
            </span>
          </div>
          <p className="mt-2 font-heading text-base font-semibold text-[#14362B]">
            {topAlert.title}
          </p>
          <p className="mt-0.5 text-xs text-[#4A5550]">
            {topAlert.corridorOrLandmark} · {topAlert.city}, {topAlert.state}
          </p>
        </div>

        <Link
          to={safetyHref}
          className="shrink-0 rounded-full border border-[#E8E4DA] bg-white px-4 py-1.5 text-xs font-semibold text-[#14362B] shadow-sm transition-colors hover:border-[#14362B] hover:bg-[#14362B] hover:text-white"
        >
          View Safety Alerts →
        </Link>
      </div>
    </aside>
  )
}
