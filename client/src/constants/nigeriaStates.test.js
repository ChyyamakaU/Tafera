import { describe, expect, it } from 'vitest'
import {
  NIGERIA_STATE_CAPITALS,
  NIGERIAN_STATES,
  getCapitalForState,
  getStateCapitalMismatch,
  isValidStateCapitalPair,
  normalizeStateName,
  resolveCityOnStateChange,
} from './nigeriaStates'

describe('client nigeriaStates canonical lookup', () => {
  it('exposes all 37 canonical states + FCT and official capitals', () => {
    expect(NIGERIAN_STATES).toHaveLength(37)
    expect(Object.keys(NIGERIA_STATE_CAPITALS)).toHaveLength(37)
    expect(getCapitalForState('Abia')).toBe('Umuahia')
    expect(getCapitalForState('Plateau')).toBe('Jos')
    expect(getCapitalForState('Lagos')).toBe('Ikeja')
    expect(getCapitalForState('Federal Capital Territory')).toBe('Abuja')
    expect(getCapitalForState('FCT')).toBe('Abuja')
    expect(getCapitalForState('Abia State')).toBe('Umuahia')
  })

  it('normalizes aliases and validates state/capital pairs', () => {
    expect(normalizeStateName('FCT Abuja')).toBe('Federal Capital Territory')
    expect(normalizeStateName('  cross river state ')).toBe('Cross River')
    expect(normalizeStateName('Invalid')).toBeNull()

    expect(isValidStateCapitalPair('Abia', 'Umuahia')).toBe(true)
    expect(isValidStateCapitalPair('Abia', 'Jos')).toBe(false)
    expect(getStateCapitalMismatch('Abia', 'Jos')).toMatchObject({
      mismatch: true,
      expectedCapital: 'Umuahia',
      matchedCapitalState: 'Plateau',
    })
    expect(getStateCapitalMismatch('Lagos', 'Lekki')).toBeNull()
  })

  it('auto-fills state capital on state change and preserves valid towns when state is unchanged', () => {
    expect(resolveCityOnStateChange('', 'Abia', '')).toBe('Umuahia')
    expect(resolveCityOnStateChange('Plateau', 'Abia', 'Jos')).toBe('Umuahia')
    expect(resolveCityOnStateChange('', 'Lagos', 'Abuja')).toBe('Ikeja')
    expect(resolveCityOnStateChange('Lagos', 'Lagos', 'Lekki')).toBe('Lekki')
  })
})
