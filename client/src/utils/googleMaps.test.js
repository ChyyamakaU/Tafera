import { describe, expect, it } from 'vitest'
import {
  buildGoogleMapsUrl,
  buildMeetingPointMapsUrl,
} from './googleMaps'

describe('googleMaps URL utilities', () => {
  it('encodes name, location, state, and country into a clean Google Maps search URL', () => {
    const url = buildGoogleMapsUrl({
      name: 'Obudu Mountain Resort',
      location: 'Obanliku',
      state: 'Cross River',
      country: 'Nigeria',
    })

    expect(url).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        'Obudu Mountain Resort, Obanliku, Cross River, Nigeria',
      )}`,
    )
  })

  it('deduplicates repeated case-insensitive location and state parts', () => {
    const enuguUrl = buildGoogleMapsUrl({
      name: 'Ngwo Pine Forest',
      location: 'Enugu',
      state: 'enugu',
      country: 'Nigeria',
    })
    expect(enuguUrl).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        'Ngwo Pine Forest, Enugu, Nigeria',
      )}`,
    )

    const lekkiUrl = buildGoogleMapsUrl({
      name: 'Lekki Conservation Centre',
      location: 'Lekki, Lagos',
      state: 'Lagos',
      country: 'Nigeria',
    })
    expect(lekkiUrl).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        'Lekki Conservation Centre, Lekki, Lagos, Nigeria',
      )}`,
    )

    const abujaUrl = buildGoogleMapsUrl({
      name: 'Aso Rock',
      location: 'Abuja',
      state: 'Federal Capital Territory',
      country: 'Nigeria',
    })
    expect(abujaUrl).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        'Aso Rock, Abuja, Federal Capital Territory, Nigeria',
      )}`,
    )
  })

  it('prefers finite latitude and longitude coordinates when both are valid', () => {
    const url = buildGoogleMapsUrl({
      name: 'Obudu Mountain Resort',
      latitude: 6.3821,
      longitude: 9.3736,
    })
    expect(url).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('6.3821,9.3736')}`,
    )

    // Stringified Sequelize DECIMAL coordinates also work
    const fromStrings = buildGoogleMapsUrl({
      name: 'Lekki Conservation Centre',
      latitude: '6.4412000',
      longitude: '3.5359000',
    })
    expect(fromStrings).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('6.4412,3.5359')}`,
    )

    // Invalid or partial coordinates fall back cleanly to text query
    const partialCoords = buildGoogleMapsUrl({
      name: 'Zuma Rock',
      state: 'Niger',
      country: 'Nigeria',
      latitude: 9.1306,
      longitude: '',
    })
    expect(partialCoords).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        'Zuma Rock, Niger, Nigeria',
      )}`,
    )
  })

  it('returns null for empty or whitespace-only inputs and meeting points', () => {
    expect(buildGoogleMapsUrl()).toBeNull()
    expect(buildGoogleMapsUrl({ name: '   ', location: '', state: null, country: '  ' })).toBeNull()
    expect(buildMeetingPointMapsUrl('')).toBeNull()
    expect(buildMeetingPointMapsUrl('   ')).toBeNull()
    expect(buildMeetingPointMapsUrl(null)).toBeNull()
  })

  it('builds a clean Google Maps URL for meeting points with context and no duplicate terms', () => {
    const url = buildMeetingPointMapsUrl('CMS Bus Stop', {
      state: 'Lagos',
      country: 'Nigeria',
    })
    expect(url).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        'CMS Bus Stop, Lagos, Nigeria',
      )}`,
    )

    const deduped = buildMeetingPointMapsUrl('Berger Bus Stop, Lagos', {
      state: 'Lagos',
      country: 'Nigeria',
    })
    expect(deduped).toBe(
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        'Berger Bus Stop, Lagos, Nigeria',
      )}`,
    )
  })
})
