import { readLafdBulletins } from '../lafd'
import { classify, regionalStatus, US_STATES, type SourceRecord } from '../model'
import { normalizeCalifornia, normalizeFlorida, normalizeLosAngeles } from '../sources'

const now = Date.parse('2026-12-01T16:00:00Z')
const zone = {
  type: 'Polygon',
  coordinates: [[[-118.5, 34], [-118.4, 34], [-118.5, 34.1], [-118.5, 34]]],
}
const california = normalizeCalifornia([{
  properties: { COUNTY: 'LOS ANGELES', ZONE_ID: 'test-zone', STATUS: 'Evacuation Order', EVENT_TYPE: 'Debris flow' },
  geometry: zone,
}])
const fresh = (snapshot = california): SourceRecord => ({
  snapshot, last_success_at: new Date(now).toISOString(), last_error: null,
})

test.each(['Hurricane Watch', 'Hurricane Warning', 'Storm Surge Watch', 'Storm Surge Warning',
  'Flood Watch', 'Fire Weather Warning', 'Evacuation Zone A'])('keeps %s outside the civil action taxonomy', event => {
  expect(classify(event)).toBeNull()
})

test.each([
  ['Mandatory', 'MANDATORY_EVACUATION'],
  ['Voluntary', 'VOLUNTARY_EVACUATION'],
  ['Cancelled', 'CANCELLED'],
  ['Evacuation Lifted', 'EVACUATION_LIFTED'],
  ['Shelter in Place', 'SHELTER_IN_PLACE'],
])('classifies exact authority status %s', (status, expected) => {
  expect(classify(status)).toBe(expected)
})

test('preserves Cal OES geometry and reports active plus partial coverage', () => {
  const view = regionalStatus(fresh(), 'CA', 'los angeles', now)
  expect(view).toMatchObject({ status: 'ACTIVE_ALERT', coverage: 'PARTIAL_COVERAGE' })
  expect(view.alerts[0]).toMatchObject({ geometry: zone, issuedAt: null, active: true })
  expect(regionalStatus(fresh(), 'CA', 'orange', now).status).toBe('PARTIAL_COVERAGE')
})

test('preserves a snapshot through failure and never presents it as current', () => {
  const view = regionalStatus({ ...fresh(), last_error: 'timeout' }, 'CA', '', now)
  expect(view.status).toBe('SOURCE_UNAVAILABLE')
  expect(view.alerts[0]).toMatchObject({ current: false, active: false })
  expect(regionalStatus(fresh(), 'CA', '', now + 31 * 60_000).status).toBe('STALE_DATA')
  expect(regionalStatus(null, 'CA', '', now).status).toBe('SOURCE_UNAVAILABLE')
})

test('retains cancelled and expired lifecycle records without active status', () => {
  const [record] = california.alerts
  const view = regionalStatus(fresh({ counties: {}, alerts: [
    { ...record, action: 'CANCELLED' },
    { ...record, id: 'expired', expiresAt: new Date(now).toISOString() },
  ] }), 'CA', '', now)
  expect(view.alerts.map(alert => [alert.action, alert.active])).toEqual([['CANCELLED', false], ['EXPIRED', false]])
})

test('Florida tracks county-specific reports without importing county shapes as alert perimeters', () => {
  const rows = Array.from({ length: 67 }, (_, index) => ({
    properties: {
      agency: index === 0 ? 'Seminole County' : 'Test County ' + index,
      GlobalID: String(index), evacuation_status: index === 0 ? 'Voluntary' : index === 1 ? 'No Evacuations' : 'Not Reporting',
      evacuation_last_update: '12/01/2026 08:00:00',
    },
    geometry: zone,
  }))
  const snapshot = normalizeFlorida(rows)
  expect(regionalStatus(fresh(snapshot), 'FL', 'seminole', now).alerts[0]).toMatchObject({
    action: 'VOLUNTARY_EVACUATION', geometry: null, active: true,
  })
  expect(regionalStatus(fresh(snapshot), 'FL', 'test county 1', now).status).toBe('NO_ACTIVE_ALERTS')
  expect(regionalStatus(fresh(snapshot), 'FL', 'test county 2', now).status).toBe('PARTIAL_COVERAGE')
  expect(() => normalizeFlorida(rows.slice(1))).toThrow('Incomplete FDEM county inventory')
})

test('search includes all 50 states and unsupported areas show partial coverage', () => {
  expect(new Set(US_STATES).size).toBe(50)
  expect(regionalStatus(null, 'NY', '', now)).toMatchObject({ status: 'PARTIAL_COVERAGE', alerts: [] })
})


test('deduplicates a shared Cal OES and LA County zone with provenance', () => {
  const [record] = california.alerts
  const row = {
    properties: { zone_id: record.zone, Release: 'Public', Archive: 'LIVE operational', ActiveStat: 'Active', MapLabel: 'Evacuation Order' },
    geometry: zone,
  }
  const secondary = normalizeLosAngeles([
    row,
    { ...row, properties: { ...row.properties, Release: 'Internal' } },
    { ...row, properties: { ...row.properties, MapLabel: 'Advisory' } },
  ])
  const view = regionalStatus(fresh(), 'CA', 'los angeles', now, fresh(secondary))
  expect(view.alerts).toHaveLength(1)
  expect(view.alerts[0]).toMatchObject({ authority: 'Los Angeles County OEM · Genasys', additionalSources: [record.url] })
  const failedCounty = { ...fresh(secondary), last_error: 'timeout' }
  expect(regionalStatus(fresh(), 'CA', 'los angeles', now, failedCounty).alerts[0].id).toBe(record.id)
  expect(regionalStatus(null, 'CA', 'los angeles', now, fresh(secondary)).status).toBe('ACTIVE_ALERT')
})


test('surfaces the verified LAFD address-specific bulletin without inferring active status', () => {
  const path = '/alert/update-evacuation-order-palisadeshurstsunset-burn-scars-11302026'
  const html = `<h2 class="alert-node-title"><a href="${path}" hreflang="en">Update EVACUATION ORDER - Palisades/Hurst/Sunset Burn Scars 11/30/2026</a></h2>
  <h2 class="alert-node-title"><a href="/alert/weather">Flood Watch 11/30/2026</a></h2>`
  const alerts = readLafdBulletins(html)
  expect(alerts).toHaveLength(1)
  expect(alerts[0]).toMatchObject({ action: 'EVACUATION_ORDER', url: 'https://lafd.org' + path, geometry: null })
  const view = regionalStatus(fresh({ alerts: [], counties: {} }), 'CA', 'los angeles', now, null, fresh({ alerts, counties: {} }))
  expect(view.status).toBe('PARTIAL_COVERAGE')
  expect(view.alerts[0]).toMatchObject({ active: false, current: false })
  expect(view.bulletinSourceStatus).toBe('LIVE')
  expect(() => readLafdBulletins('<h1>Maintenance</h1>')).toThrow('LAFD alert index format unavailable')
})
