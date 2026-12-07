export const BUDGET_CURRENCIES = [
  { code: 'NGN', label: 'NGN (₦)', symbol: '₦' },
  { code: 'USD', label: 'USD ($)', symbol: '$' },
  { code: 'GBP', label: 'GBP (£)', symbol: '£' },
  { code: 'EUR', label: 'EUR (€)', symbol: '€' },
  { code: 'GHS', label: 'GHS (GH₵)', symbol: 'GH₵' },
  { code: 'KES', label: 'KES (KSh)', symbol: 'KSh' },
  { code: 'ZAR', label: 'ZAR (R)', symbol: 'R' },
]

export const TRIP_INCLUSION_OPTIONS = [
  { id: 'transport', label: 'Transport' },
  { id: 'accommodation', label: 'Accommodation' },
  { id: 'meals', label: 'Meals' },
  { id: 'park_entry', label: 'Park Entry' },
  { id: 'local_guide', label: 'Local Guide' },
  { id: 'activities', label: 'Activities' },
]

const CURRENCY_SYMBOL_BY_CODE = Object.fromEntries(
  BUDGET_CURRENCIES.map((item) => [item.code, item.symbol]),
)

const INCLUSION_LABEL_BY_ID = Object.fromEntries(
  TRIP_INCLUSION_OPTIONS.map((item) => [item.id, item.label]),
)

export function getInclusionLabel(id) {
  if (!id || typeof id !== 'string') return ''
  return (
    INCLUSION_LABEL_BY_ID[id] ||
    id
      .split('_')
      .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
      .join(' ')
  )
}

export function formatTripBudget(amount, currency = 'NGN', { compact = false } = {}) {
  if (amount === null || amount === undefined || amount === '') return null
  const numeric = Number(amount)
  if (!Number.isFinite(numeric) || numeric < 0) return null

  const code = typeof currency === 'string' && currency.trim()
    ? currency.trim().toUpperCase()
    : 'NGN'
  const symbol = CURRENCY_SYMBOL_BY_CODE[code] || `${code} `
  const formatted = new Intl.NumberFormat('en-NG', {
    maximumFractionDigits: 0,
  }).format(Math.round(numeric))

  return compact ? `~${symbol}${formatted} est.` : `${symbol}${formatted}`
}
