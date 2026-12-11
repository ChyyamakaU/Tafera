export const NIGERIA_STATE_CAPITALS = Object.freeze({
  Abia: 'Umuahia',
  Adamawa: 'Yola',
  'Akwa Ibom': 'Uyo',
  Anambra: 'Awka',
  Bauchi: 'Bauchi',
  Bayelsa: 'Yenagoa',
  Benue: 'Makurdi',
  Borno: 'Maiduguri',
  'Cross River': 'Calabar',
  Delta: 'Asaba',
  Ebonyi: 'Abakaliki',
  Edo: 'Benin City',
  Ekiti: 'Ado-Ekiti',
  Enugu: 'Enugu',
  Gombe: 'Gombe',
  Imo: 'Owerri',
  Jigawa: 'Dutse',
  Kaduna: 'Kaduna',
  Kano: 'Kano',
  Katsina: 'Katsina',
  Kebbi: 'Birnin Kebbi',
  Kogi: 'Lokoja',
  Kwara: 'Ilorin',
  Lagos: 'Ikeja',
  Nasarawa: 'Lafia',
  Niger: 'Minna',
  Ogun: 'Abeokuta',
  Ondo: 'Akure',
  Osun: 'Osogbo',
  Oyo: 'Ibadan',
  Plateau: 'Jos',
  Rivers: 'Port Harcourt',
  Sokoto: 'Sokoto',
  Taraba: 'Jalingo',
  Yobe: 'Damaturu',
  Zamfara: 'Gusau',
  'Federal Capital Territory': 'Abuja',
})

export const NIGERIAN_STATES = Object.freeze(Object.keys(NIGERIA_STATE_CAPITALS))

const collapseSpaces = (value) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''

const toLookupKey = (value) =>
  collapseSpaces(value).toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ')

const STATE_LOOKUP = new Map()
const CAPITAL_TO_STATE = new Map()

for (const [stateName, capitalName] of Object.entries(NIGERIA_STATE_CAPITALS)) {
  STATE_LOOKUP.set(toLookupKey(stateName), stateName)
  CAPITAL_TO_STATE.set(toLookupKey(capitalName), stateName)
}

const FCT_ALIASES = [
  'fct',
  'fct abuja',
  'fct, abuja',
  'fct - abuja',
  'abuja',
  'abuja fct',
  'abuja, fct',
  'federal capital territory',
  'federal capital territory abuja',
  'federal capital territory, abuja',
  'federal capital territory (abuja)',
]

for (const alias of FCT_ALIASES) {
  STATE_LOOKUP.set(toLookupKey(alias), 'Federal Capital Territory')
}

export function normalizeStateName(state) {
  const cleaned = collapseSpaces(state)
  if (!cleaned) return null

  const direct = STATE_LOOKUP.get(toLookupKey(cleaned))
  if (direct) return direct

  if (/\s+state$/i.test(cleaned)) {
    const withoutSuffix = cleaned.replace(/\s+state$/i, '').trim()
    const matched = STATE_LOOKUP.get(toLookupKey(withoutSuffix))
    if (matched) return matched
  }

  return null
}

export function getCapitalForState(state) {
  const canonical = normalizeStateName(state)
  if (!canonical) return null
  return NIGERIA_STATE_CAPITALS[canonical] || null
}

export function isValidStateCapitalPair(state, capital) {
  const expected = getCapitalForState(state)
  if (!expected || typeof capital !== 'string') return false
  const cleanedCapital = collapseSpaces(capital)
  if (!cleanedCapital) return false
  return toLookupKey(cleanedCapital) === toLookupKey(expected)
}

export function getStateForCapital(capitalOrCity) {
  const cleaned = collapseSpaces(capitalOrCity)
  if (!cleaned) return null
  return CAPITAL_TO_STATE.get(toLookupKey(cleaned)) || null
}

export function isNigeriaCountry(country) {
  if (country === undefined || country === null) return true
  const cleaned = collapseSpaces(country)
  if (!cleaned) return true
  return cleaned.toLowerCase() === 'nigeria'
}

export function getStateCapitalMismatch(
  state,
  cityOrLocation,
  { allowCommaLocation = false } = {},
) {
  const canonicalState = normalizeStateName(state)
  if (!canonicalState || typeof cityOrLocation !== 'string') return null

  const cleaned = collapseSpaces(cityOrLocation)
  if (!cleaned) return null

  const expectedCapital = NIGERIA_STATE_CAPITALS[canonicalState]

  const directCapitalOwner = getStateForCapital(cleaned)
  if (directCapitalOwner && directCapitalOwner !== canonicalState) {
    return {
      mismatch: true,
      state: canonicalState,
      expectedCapital,
      matchedCapitalState: directCapitalOwner,
      enteredValue: cleaned,
      message: `${cleaned} is the capital of ${directCapitalOwner} and does not match ${canonicalState} (expected ${expectedCapital} or a town in ${canonicalState}).`,
    }
  }

  if (allowCommaLocation && cleaned.includes(',')) {
    const segments = cleaned
      .split(',')
      .map((part) => collapseSpaces(part))
      .filter(Boolean)

    if (segments.length > 0) {
      const firstSegment = segments[0]
      const firstCapitalOwner = getStateForCapital(firstSegment)
      if (firstCapitalOwner && firstCapitalOwner !== canonicalState) {
        return {
          mismatch: true,
          state: canonicalState,
          expectedCapital,
          matchedCapitalState: firstCapitalOwner,
          enteredValue: firstSegment,
          message: `${firstSegment} is the capital of ${firstCapitalOwner} and does not match ${canonicalState} (expected ${expectedCapital} or a location in ${canonicalState}).`,
        }
      }

      for (let i = 1; i < segments.length; i += 1) {
        const segment = segments[i]
        if (segment.toLowerCase() === 'nigeria') continue
        const mentionedState = normalizeStateName(segment)
        if (mentionedState && mentionedState !== canonicalState) {
          return {
            mismatch: true,
            state: canonicalState,
            expectedCapital,
            matchedCapitalState: mentionedState,
            enteredValue: segment,
            message: `Location references ${mentionedState}, which does not match ${canonicalState} (expected ${expectedCapital} or a location in ${canonicalState}).`,
          }
        }
      }
    }
  }

  return null
}

/**
 * Computes the next city/location value when a user changes the selected state:
 * - Clearing the state leaves city untouched.
 * - Changing to a different valid state auto-fills that state's official capital.
 * - Selecting a state when city is empty or holds another state's capital auto-fills the capital.
 * - Re-selecting the same state preserves an already-entered valid town (e.g., Lekki in Lagos).
 */
export function resolveCityOnStateChange(prevState, nextState, currentCity) {
  const nextCanonical = normalizeStateName(nextState)
  if (!nextCanonical) return currentCity
  const nextCapital = getCapitalForState(nextCanonical) || ''
  const prevCanonical = normalizeStateName(prevState)
  const trimmedCity = collapseSpaces(currentCity)

  if (!trimmedCity) return nextCapital
  if (prevCanonical && prevCanonical !== nextCanonical) return nextCapital
  if (getStateCapitalMismatch(nextCanonical, trimmedCity)) return nextCapital
  return currentCity
}
