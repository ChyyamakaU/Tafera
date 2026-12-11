import { describe, expect, it } from 'vitest'
import {
  buildDestinationShareText,
  buildTripShareSummary,
  buildTripShareText,
  buildWhatsAppShareUrl,
  buildXShareUrl,
  resolveCanonicalShareUrl,
} from './shareLinks'

describe('shareLinks utility', () => {
  it('builds public-only trip share text and NEVER includes private coordination details', () => {
    const trip = {
      id: 'trip-123',
      title: 'Yankari Weekend Safari',
      tripType: 'group',
      startDate: '2027-04-10',
      endDate: '2027-04-13',
      estimatedBudget: 95000,
      budgetCurrency: 'NGN',
      maxParticipants: 12,
      spotsRemaining: 5,
      whatsappGroupLink: 'https://chat.whatsapp.com/SECRET_GROUP_LINK',
      meetingPoint: 'Secret Terminal B at 5:30 AM',
    }
    const url = 'https://tafera.ng/trips/trip-123'
    const text = buildTripShareText(trip, url)

    expect(text).toContain('Yankari Weekend Safari')
    expect(text).toContain('Apr 10 – Apr 13, 2027')
    expect(text).toContain('Est. ₦95,000')
    expect(text).toContain('5 spots left')
    expect(text).toContain(url)
    expect(text).not.toContain('SECRET_GROUP_LINK')
    expect(text).not.toContain('chat.whatsapp.com')
    expect(text).not.toContain('Secret Terminal B')

    const summary = buildTripShareSummary(trip)
    expect(summary).not.toContain('SECRET_GROUP_LINK')
    expect(summary).not.toContain('Secret Terminal B')
  })

  it('builds destination share text and encodes WhatsApp and X share URLs properly', () => {
    const dest = {
      name: 'Obudu Mountain Resort',
      state: 'Cross River',
      country: 'Nigeria',
      location: 'Obanliku, Cross River State',
      description: 'Cool highlands, cable car rides, and misty mountain views.',
    }
    const url = 'https://tafera.ng/destinations/obudu-mountain-resort'
    const text = buildDestinationShareText(dest, url)

    expect(text).toContain('Obudu Mountain Resort')
    expect(text).toContain('Obanliku, Cross River State')
    expect(text).toContain(url)

    const waUrl = buildWhatsAppShareUrl(text)
    expect(waUrl.startsWith('https://wa.me/?text=')).toBe(true)
    expect(decodeURIComponent(waUrl.slice('https://wa.me/?text='.length))).toBe(text)

    const xUrl = buildXShareUrl({ text: 'Explore Obudu on Tafera', url })
    expect(xUrl.startsWith('https://twitter.com/intent/tweet?')).toBe(true)
    const parsed = new URL(xUrl)
    expect(parsed.searchParams.get('text')).toBe('Explore Obudu on Tafera')
    expect(parsed.searchParams.get('url')).toBe(url)
  })

  it('resolves relative paths to canonical absolute URLs', () => {
    expect(resolveCanonicalShareUrl('/trips/abc', 'https://tafera.ng')).toBe(
      'https://tafera.ng/trips/abc',
    )
    expect(resolveCanonicalShareUrl('https://tafera.ng/destinations/zuma-rock')).toBe(
      'https://tafera.ng/destinations/zuma-rock',
    )
  })
})
