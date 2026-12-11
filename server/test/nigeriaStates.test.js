'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const {
  NIGERIA_STATE_CAPITALS,
  NIGERIAN_STATES,
  getCapitalForState,
  getStateCapitalMismatch,
  isValidStateCapitalPair,
  normalizeStateName,
} = require('../src/constants/nigeriaStates')
const { parseProfileUpdate } = require('../src/validators/profile')
const { parseUpdateSettings } = require('../src/validators/settings')
const {
  parseCreateTourGuideRequest,
  parseTourGuideApplication,
} = require('../src/validators/tourGuide')
const { parseCreateSafetyAlert } = require('../src/validators/safetyAlert')
const {
  parseCreateDestination,
  parseUpdateDestination,
} = require('../src/validators/destination')
const {
  parseAdminCreateDestination,
  parseAdminUpdateDestination,
} = require('../src/validators/admin')
const { createProfileService } = require('../src/services/profileService')
const { createSettingsService } = require('../src/services/settingsService')
const { createDestinationService } = require('../src/services/destinationService')
const { createAdminService } = require('../src/services/adminService')

describe('Nigerian State-to-Capital canonical module', () => {
  it('contains all 36 Nigerian states plus Federal Capital Territory with exact capitals', () => {
    assert.equal(NIGERIAN_STATES.length, 37)
    assert.equal(Object.keys(NIGERIA_STATE_CAPITALS).length, 37)
    assert.equal(getCapitalForState('Abia'), 'Umuahia')
    assert.equal(getCapitalForState('Plateau'), 'Jos')
    assert.equal(getCapitalForState('Lagos'), 'Ikeja')
    assert.equal(getCapitalForState('Edo'), 'Benin City')
    assert.equal(getCapitalForState('Ekiti'), 'Ado-Ekiti')
    assert.equal(getCapitalForState('Kebbi'), 'Birnin Kebbi')
    assert.equal(getCapitalForState('Rivers'), 'Port Harcourt')
    assert.equal(getCapitalForState('Federal Capital Territory'), 'Abuja')
  })

  it('normalizes case, whitespace, "State" suffix, and FCT aliases', () => {
    assert.equal(normalizeStateName('  abia  '), 'Abia')
    assert.equal(normalizeStateName('Abia State'), 'Abia')
    assert.equal(normalizeStateName('Cross River State'), 'Cross River')
    assert.equal(normalizeStateName('FCT'), 'Federal Capital Territory')
    assert.equal(normalizeStateName('FCT Abuja'), 'Federal Capital Territory')
    assert.equal(normalizeStateName('Abuja'), 'Federal Capital Territory')
    assert.equal(normalizeStateName('Atlantis'), null)
    assert.equal(getCapitalForState('FCT'), 'Abuja')
    assert.equal(getCapitalForState('abia state'), 'Umuahia')
    assert.equal(getCapitalForState('Unknown'), null)
  })

  it('validates strict state-capital pairs and detects cross-state capital mismatches while allowing real towns', () => {
    assert.equal(isValidStateCapitalPair('Abia', 'Umuahia'), true)
    assert.equal(isValidStateCapitalPair('abia state', ' umuahia '), true)
    assert.equal(isValidStateCapitalPair('Ekiti', 'Ado Ekiti'), true)
    assert.equal(isValidStateCapitalPair('Abia', 'Jos'), false)
    assert.equal(isValidStateCapitalPair('Lagos', 'Lekki'), false)

    assert.equal(getStateCapitalMismatch('Abia', 'Umuahia'), null)
    assert.equal(getStateCapitalMismatch('Plateau', 'Jos'), null)
    assert.equal(getStateCapitalMismatch('Lagos', 'Lekki'), null)
    assert.equal(getStateCapitalMismatch('Lagos', 'Lagos'), null)
    assert.equal(
      getStateCapitalMismatch('Cross River', 'Obanliku, Cross River State', {
        allowCommaLocation: true,
      }),
      null,
    )

    const abiaJos = getStateCapitalMismatch('Abia', 'Jos')
    assert.ok(abiaJos)
    assert.equal(abiaJos.matchedCapitalState, 'Plateau')
    assert.equal(abiaJos.expectedCapital, 'Umuahia')
    assert.match(abiaJos.message, /Umuahia/)

    const commaMismatch = getStateCapitalMismatch('Abia', 'Jos, Abia State', {
      allowCommaLocation: true,
    })
    assert.ok(commaMismatch)
    assert.equal(commaMismatch.matchedCapitalState, 'Plateau')
  })
})

describe('Backend validator enforcement for state-capital matching', () => {
  it('accepts valid state + matching capital and real towns, and rejects mismatched capitals or unknown states with 400', () => {
    // Profile
    const validProfile = parseProfileUpdate({ state: 'Abia', city: 'Umuahia' })
    assert.equal(validProfile.state, 'Abia')
    assert.equal(validProfile.city, 'Umuahia')

    const validTownProfile = parseProfileUpdate({ state: 'Lagos', city: 'Lekki' })
    assert.equal(validTownProfile.state, 'Lagos')
    assert.equal(validTownProfile.city, 'Lekki')

    const normalizedFct = parseProfileUpdate({ state: 'FCT Abuja', city: 'Abuja' })
    assert.equal(normalizedFct.state, 'Federal Capital Territory')

    assert.throws(
      () => parseProfileUpdate({ state: 'Abia', city: 'Jos' }),
      (err) => err.status === 400 && /Umuahia/.test(err.details?.[0]?.message || err.message),
    )
    assert.throws(
      () => parseProfileUpdate({ state: 'NotAState', city: 'Jos' }),
      (err) => err.status === 400,
    )

    // Settings
    const validSettings = parseUpdateSettings({ homeState: 'Plateau', homeCity: 'Jos' })
    assert.equal(validSettings.homeState, 'Plateau')
    assert.equal(validSettings.homeCity, 'Jos')

    assert.throws(
      () => parseUpdateSettings({ homeState: 'Abia', homeCity: 'Jos' }),
      (err) => err.status === 400,
    )

    // Tour guide application & request
    const validGuideApp = parseTourGuideApplication({
      state: 'Abia',
      city: 'Umuahia',
      bio: 'Experienced local guide covering Abia cultural landmarks and cuisine.',
      specialties: ['Cultural Heritage'],
      languages: ['English', 'Igbo'],
      nin: '12345678901',
    })
    assert.equal(validGuideApp.state, 'Abia')

    assert.throws(
      () =>
        parseTourGuideApplication({
          state: 'Abia',
          city: 'Jos',
          bio: 'Experienced local guide covering Abia cultural landmarks and cuisine.',
          specialties: ['Cultural Heritage'],
          languages: ['English'],
          nin: '12345678901',
        }),
      (err) => err.status === 400,
    )

    assert.throws(
      () =>
        parseCreateTourGuideRequest({
          state: 'Abia',
          city: 'Jos',
          startDate: '2027-08-01',
          endDate: '2027-08-03',
        }),
      (err) => err.status === 400,
    )

    // Safety alerts
    const validAlert = parseCreateSafetyAlert({
      state: 'Plateau',
      city: 'Jos',
      corridorOrLandmark: 'Bukuru Expressway, Jos',
      category: 'road_closure',
      title: 'Road maintenance on Bukuru Expressway',
      summary: 'Expect 20 minute diversions along Bukuru Expressway until 5pm today.',
    })
    assert.equal(validAlert.state, 'Plateau')

    assert.throws(
      () =>
        parseCreateSafetyAlert({
          state: 'Abia',
          city: 'Jos',
          corridorOrLandmark: 'Main highway',
          category: 'road_closure',
          title: 'Road maintenance alert',
          summary: 'Expect 20 minute diversions along the main highway until 5pm today.',
        }),
      (err) => err.status === 400,
    )

    // Destinations (user & admin)
    const validDest = parseCreateDestination({
      name: 'National War Museum',
      country: 'Nigeria',
      state: 'Abia',
      location: 'Umuahia',
      description: 'Historic museum in Umuahia showcasing Nigerian heritage and history.',
    })
    assert.equal(validDest.state, 'Abia')

    assert.throws(
      () =>
        parseCreateDestination({
          name: 'Mismatched Place',
          country: 'Nigeria',
          state: 'Abia',
          location: 'Jos',
          description: 'A test destination with a mismatched state and capital.',
        }),
      (err) => err.status === 400,
    )

    assert.throws(
      () =>
        parseUpdateDestination({
          country: 'Nigeria',
          state: 'Abia',
          location: 'Jos, Abia State',
        }),
      (err) => err.status === 400,
    )

    assert.throws(
      () =>
        parseAdminCreateDestination({
          name: 'Admin Mismatched Place',
          country: 'Nigeria',
          state: 'Abia',
          location: 'Jos',
          description: 'An admin test destination with a mismatched state and capital.',
        }),
      (err) => err.status === 400,
    )

    assert.throws(
      () =>
        parseAdminUpdateDestination({
          country: 'Nigeria',
          state: 'UnknownState',
        }),
      (err) => err.status === 400,
    )
  })
})

describe('Backend service partial-update enforcement', () => {
  it('auto-updates city to the matching capital when profile state changes without city, and rejects mismatched city-only updates', async () => {
    const profileSvc = createProfileService({ User: {} })
    const userState = { id: 'u-1', state: 'Plateau', city: 'Jos' }
    const user = {
      ...userState,
      async update(changes) {
        Object.assign(this, changes)
        return this
      },
    }

    await profileSvc.updateOwnProfile(user, { state: 'Abia' })
    assert.equal(user.state, 'Abia')
    assert.equal(user.city, 'Umuahia')

    await assert.rejects(
      () => profileSvc.updateOwnProfile(user, { city: 'Jos' }),
      (err) => err.status === 400,
    )
  })

  it('auto-updates homeCity when settings homeState changes without homeCity, and rejects mismatched homeCity-only updates', async () => {
    const mockUser = {
      id: 'u-1',
      fullName: 'Ada',
      email: 'ada@example.com',
      preferences: { homeState: 'Plateau', homeCity: 'Jos' },
      async update(changes) {
        Object.assign(this, changes)
        return this
      },
      get() {
        return { ...this }
      },
    }
    const settingsSvc = createSettingsService({
      User: { findByPk: async () => mockUser },
      TourGuideProfile: null,
    })

    const updated = await settingsSvc.updateSettings('u-1', { homeState: 'Abia' })
    assert.equal(updated.preferences.homeState, 'Abia')
    assert.equal(updated.preferences.homeCity, 'Umuahia')

    await assert.rejects(
      () => settingsSvc.updateSettings('u-1', { homeCity: 'Jos' }),
      (err) => err.status === 400,
    )
  })

  it('auto-updates destination location when state changes without location on user and admin updates', async () => {
    const destRecord = {
      id: 'd-1',
      name: 'Shere Hills',
      slug: 'shere-hills',
      country: 'Nigeria',
      state: 'Plateau',
      location: 'Jos',
      description: 'Scenic hills and granite rock formations near Jos.',
      createdBy: 'u-1',
      status: 'published',
      async update(changes) {
        Object.assign(this, changes)
        return this
      },
      get() {
        return { ...this }
      },
    }

    const destSvc = createDestinationService({
      Destination: {
        findByPk: async () => destRecord,
        findOne: async () => null,
      },
      DestinationImage: {},
    })

    const updated = await destSvc.updateDestination(
      'd-1',
      { state: 'Abia' },
      { userId: 'u-1', role: 'user' },
    )
    assert.equal(updated.state, 'Abia')
    assert.equal(updated.location, 'Umuahia')

    await assert.rejects(
      () =>
        destSvc.updateDestination(
          'd-1',
          { location: 'Jos' },
          { userId: 'u-1', role: 'user' },
        ),
      (err) => err.status === 400,
    )

    const adminDestRecord = {
      ...destRecord,
      state: 'Plateau',
      location: 'Jos',
      images: [],
      async update(changes) {
        Object.assign(this, changes)
        return this
      },
      get() {
        return { ...this }
      },
    }
    const adminSvc = createAdminService({
      Destination: {
        findByPk: async () => adminDestRecord,
        findOne: async () => null,
      },
      DestinationImage: {},
      User: {},
      auditLogService: { recordAction: async () => {} },
    })

    const adminUpdated = await adminSvc.updateDestination('admin-1', 'd-1', {
      state: 'Abia',
    })
    assert.equal(adminUpdated.state, 'Abia')
    assert.equal(adminUpdated.location, 'Umuahia')
  })
})
