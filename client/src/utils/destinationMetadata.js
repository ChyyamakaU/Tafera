export const BUDGET_TIER_OPTIONS = [
  {
    value: 'budget',
    label: '₦ Budget',
    shortLabel: '₦',
    description: 'Budget-friendly',
  },
  {
    value: 'mid_range',
    label: '₦₦ Mid-range',
    shortLabel: '₦₦',
    description: 'Mid-range comfort',
  },
  {
    value: 'luxury',
    label: '₦₦₦ Splurge',
    shortLabel: '₦₦₦',
    description: 'Splurge / Luxury',
  },
]

export const ROAD_ACCESS_OPTIONS = [
  { value: 'paved_easy', label: 'Easy paved road' },
  { value: 'moderate_drive', label: 'Moderate drive' },
  { value: '4x4_recommended', label: '4x4 recommended' },
  { value: 'boat_or_flight', label: 'Boat or flight' },
]

const BUDGET_BY_VALUE = Object.fromEntries(
  BUDGET_TIER_OPTIONS.map((item) => [item.value, item]),
)

const ROAD_BY_VALUE = Object.fromEntries(
  ROAD_ACCESS_OPTIONS.map((item) => [item.value, item.label]),
)

export function getBudgetTierMeta(tier) {
  if (!tier || typeof tier !== 'string') return null
  return BUDGET_BY_VALUE[tier] || null
}

export function getRoadAccessLabel(access) {
  if (!access || typeof access !== 'string') return null
  return ROAD_BY_VALUE[access] || null
}

export function hasKnowBeforeYouGo(destination) {
  if (!destination || typeof destination !== 'object') return false
  return Boolean(
    destination.budgetTier ||
      (typeof destination.bestSeason === 'string' &&
        destination.bestSeason.trim()) ||
      destination.roadAccess ||
      destination.localGuideRecommended,
  )
}
