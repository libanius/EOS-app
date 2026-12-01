import { type Geometry, type OfficialAlert } from './model'

type Point = { lat: number; lng: number }
type LivePosition = {
  last_location_lat: number | null
  last_location_lng: number | null
  last_location_at: string | null
  last_location_accuracy_m: number | null
}

const MAX_POSITION_AGE_MS = 15 * 60_000
const MAX_ACCURACY_M = 100

export function recentPosition(profile: LivePosition, now: number): Point | null {
  const { last_location_lat: lat, last_location_lng: lng, last_location_accuracy_m: accuracy } = profile
  const age = now - Date.parse(profile.last_location_at ?? '')
  if (lat === null || !Number.isFinite(lat) || Math.abs(lat) > 90
    || lng === null || !Number.isFinite(lng) || Math.abs(lng) > 180
    || accuracy === null || !Number.isFinite(accuracy) || accuracy < 0 || accuracy > MAX_ACCURACY_M
    || !Number.isFinite(age) || age < 0 || age > MAX_POSITION_AGE_MS) return null
  return { lat, lng }
}

function insideRing({ lat, lng }: Point, ring: number[][]) {
  let inside = false
  for (let i = 1; i < ring.length; i++) {
    const [x1, y1] = ring[i - 1]
    const [x2, y2] = ring[i]
    if (x1 === x2 && y1 === y2) continue
    const cross = (lng - x1) * (y2 - y1) - (lat - y1) * (x2 - x1)
    if (Math.abs(cross) < 1e-12 && lng >= Math.min(x1, x2) && lng <= Math.max(x1, x2)
      && lat >= Math.min(y1, y2) && lat <= Math.max(y1, y2)) return true
    if ((y1 > lat) !== (y2 > lat) && lng < x1 + (x2 - x1) * (lat - y1) / (y2 - y1)) inside = !inside
  }
  return inside
}

export function containsPoint(geometry: Geometry, point: Point) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  return polygons.some(([outer, ...holes]) => insideRing(point, outer) && !holes.some(hole => insideRing(point, hole)))
}

const urgentActions = new Set<OfficialAlert['action']>(['EVACUATION_ORDER', 'MANDATORY_EVACUATION', 'SHELTER_IN_PLACE'])

export function alertTargets(alerts: Array<OfficialAlert & { active: boolean }>, position: Point) {
  return alerts.filter(alert => alert.active && alert.zone && alert.updatedAt && alert.geometry
    && urgentActions.has(alert.action) && containsPoint(alert.geometry, position))
}
