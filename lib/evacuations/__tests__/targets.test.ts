import { alertTargets, containsPoint, recentPosition } from '../targets'
import type { Geometry, OfficialAlert } from '../model'

const geometry: Geometry = {
  type: 'MultiPolygon',
  coordinates: [
    [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], [[1, 1], [3, 1], [3, 3], [1, 3], [1, 1]]],
    [[[10, 10], [12, 10], [12, 12], [10, 12], [10, 10]]],
  ],
}

test('geofences multipolygons, holes, boundaries and a repeated vertex', () => {
  expect(containsPoint(geometry, { lat: 0.5, lng: 0.5 })).toBe(true)
  expect(containsPoint(geometry, { lat: 11, lng: 11 })).toBe(true)
  expect(containsPoint(geometry, { lat: 2, lng: 2 })).toBe(false)
  expect(containsPoint(geometry, { lat: 2, lng: 4 })).toBe(true)
  expect(containsPoint(geometry, { lat: 20, lng: 20 })).toBe(false)
  expect(containsPoint({ type: 'Polygon', coordinates: [[[0, 0], [4, 0], [4, 0], [0, 4], [0, 0]]] }, { lat: 50, lng: 50 })).toBe(false)
})

test('requires fresh and accurate locations before selecting recipients', () => {
  const now = Date.parse('2026-12-01T16:00:00Z')
  const profile = { last_location_at: new Date(now).toISOString(), last_location_lat: 11,
    last_location_lng: 11, last_location_accuracy_m: 15 }
  expect(recentPosition(profile, now)).toEqual({ lat: 11, lng: 11 })
  expect(recentPosition(profile, now + 16 * 60_000)).toBeNull()
  expect(recentPosition({ ...profile, last_location_accuracy_m: 900 }, now)).toBeNull()
  expect(recentPosition({ ...profile, last_location_at: null }, now)).toBeNull()
})

test('targets only active urgent polygon alerts, not voluntary or county-only reports', () => {
  const order: OfficialAlert & { active: boolean } = {
    id: 'cal-oes:test', action: 'EVACUATION_ORDER', state: 'CA', county: 'Test', zone: 'test',
    authority: 'Test fixture', city: null, geometry, hazard: null, instructions: null, active: true,
    issuedAt: null, updatedAt: '2026-12-01T15:45:00Z', expiresAt: null, url: 'https://example.test',
  }
  const alerts = [order, { ...order, active: false }, { ...order, geometry: null },
    { ...order, action: 'VOLUNTARY_EVACUATION' as const }]
  expect(alertTargets(alerts, { lat: 11, lng: 11 })).toEqual([order])
  expect(alertTargets(alerts, { lat: 2, lng: 2 })).toEqual([])
})
