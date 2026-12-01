import { fetchLafdBulletins } from './lafd'
import { classify, countyKey, SOURCE_LINKS, type Geometry, type OfficialAlert, type Snapshot } from './model'

const arcgis = 'https://services.arcgis.com/'
const CA = arcgis + 'BLN4oKB0N1YSgvY8/arcgis/rest/services/CA_EVACUATIONS_CalOESHosted_view/FeatureServer/0'
const LA = arcgis + 'RmCCgQtiZLDCtblq/arcgis/rest/services/Public_Emergency_Map_GENASYS_Alert_Warning_Area/FeatureServer/0'
const FL = arcgis + '3wFbqsFPLeKqOlIK/arcgis/rest/services/SERTEvacuationsCurfew2026_view/FeatureServer/0'
type Attributes = Record<string, unknown>
type Feature = { properties: Attributes; geometry: unknown }

const str = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null
const date = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 8.64e15
  ? new Date(value).toISOString() : null

async function query(layer: string, params: Record<string, string>) {
  const url = new URL(layer + '/query')
  url.search = new URLSearchParams(params).toString()
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8_000) })
      if (!response.ok) throw new Error('ArcGIS HTTP ' + response.status)
      const result = await response.json()
      if (!result || typeof result !== 'object' || result.error) throw new Error('ArcGIS query failed')
      return result
    } catch (error) {
      if (attempt === 2) throw error
      await new Promise(resolve => setTimeout(resolve, 350 * 2 ** attempt + Math.random() * 150))
    }
  }
}

async function objectIds(layer: string): Promise<number[]> {
  const response = await query(layer, { f: 'json', where: '1=1', returnIdsOnly: 'true' })
  if (!Array.isArray(response.objectIds) || !response.objectIds.every(Number.isSafeInteger)) {
    throw new Error('Missing ArcGIS object ID inventory')
  }
  const ids: number[] = response.objectIds
  if (new Set(ids).size !== ids.length || ids.length > 20_000) throw new Error('Invalid ArcGIS object ID inventory')
  return ids.sort((a, b) => a - b)
}

async function fetchFeatures(layer: string, oid: string, fields: string, geometry: boolean, rebuilding = false) {
  const ids = await objectIds(layer)
  const features: Feature[] = []
  for (let offset = 0; offset < ids.length; offset += 100) {
    const page = ids.slice(offset, offset + 100)
    const response = await query(layer, {
      f: 'geojson', objectIds: page.join(','), outFields: oid + ',' + fields,
      outSR: '4326', returnGeometry: String(geometry),
    })
    if (response.type !== 'FeatureCollection' || !Array.isArray(response.features)
      || response.features.length !== page.length || response.exceededTransferLimit) {
      throw new Error('Incomplete ArcGIS feature page')
    }
    const returned = new Set(response.features.map((feature: Feature) => feature?.properties?.[oid]))
    if (page.some(id => !returned.has(id))) throw new Error('ArcGIS features changed during collection')
    features.push(...response.features)
  }
  // Cal OES rebuilds the public view in roughly ten seconds. Check the ID set
  // again after that window so a mid-rebuild empty or truncated read is rejected.
  if (rebuilding) await new Promise(resolve => setTimeout(resolve, 11_000))
  const confirmed = await objectIds(layer)
  if (ids.length !== confirmed.length || ids.some((id, index) => id !== confirmed[index])) {
    throw new Error('ArcGIS inventory changed during collection')
  }
  return features
}

async function fetchCalifornia() {
  const read = () => fetchFeatures(CA, 'OBJECTID',
    'COUNTY,CITY,ZONE_ID,STATUS,EVENT_TYPE,CRITICAL_INFO,PUBLIC_INFO,NOTES,EDIT_DATE', true, true)
  try {
    return await read()
  } catch {
    // The existing scheduler can coincide with the publisher's rebuild.
    await new Promise(resolve => setTimeout(resolve, 2_000))
    return read()
  }
}

function polygon(value: unknown): Geometry | null {
  if (value === null || value === undefined) return null
  const geometry = value as Geometry
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates]
    : geometry.type === 'MultiPolygon' ? geometry.coordinates : null
  if (!Array.isArray(polygons) || !polygons.length || !polygons.every(rings =>
    Array.isArray(rings) && rings.length > 0 && rings.every(ring =>
      Array.isArray(ring) && ring.length >= 4 && ring.every(point =>
        Array.isArray(point) && point.length >= 2 && Number.isFinite(point[0]) && Number.isFinite(point[1])
          && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90)
        && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]))) {
    throw new Error('Invalid official zone geometry')
  }
  return geometry
}

export function normalizeCalifornia(features: Feature[]): Snapshot {
  const alerts: OfficialAlert[] = []
  for (const { properties: p, geometry } of features) {
    const status = str(p.STATUS)
    const action = classify(status)
    const county = str(p.COUNTY)
    const zone = str(p.ZONE_ID)
    if (!county || !zone || (!action && status?.toLowerCase() !== 'normal')) throw new Error('Unknown Cal OES zone record')
    if (!action) continue
    alerts.push({
      id: 'cal-oes:' + zone, state: 'CA', county, city: str(p.CITY), zone, action,
      authority: 'Cal OES · ' + county, hazard: str(p.EVENT_TYPE),
      instructions: [str(p.CRITICAL_INFO), str(p.PUBLIC_INFO), str(p.NOTES)].filter(Boolean).join('\n') || null,
      issuedAt: null, updatedAt: date(p.EDIT_DATE), expiresAt: null, url: SOURCE_LINKS.CA,
      geometry: polygon(geometry),
    })
  }
  if (new Set(alerts.map(alert => alert.id)).size !== alerts.length) throw new Error('Duplicate Cal OES zone ID')
  return { alerts, counties: {} }
}

export function normalizeFlorida(features: Feature[]): Snapshot {
  const counties: Snapshot['counties'] = {}
  const alerts: OfficialAlert[] = []
  for (const { properties: p } of features) {
    const county = str(p.agency)
    const status = str(p.evacuation_status)
    const id = str(p.GlobalID)
    if (!county || !status || !id) throw new Error('Incomplete FDEM county record')
    const key = countyKey(county)
    if (!key || Object.prototype.hasOwnProperty.call(counties, key)) throw new Error('Duplicate FDEM county record')
    // The evacuation timestamp itself has no documented zone. entrydate is a
    // county row timestamp and can be newer than the evacuation field.
    counties[key] = {
      status,
      reportedAt: floridaFreshnessBound(p.evacuation_last_update),
      reportDateLabel: str(p.evacuation_last_update),
    }
    const action = classify(status)
    if (!action) {
      if (!['No Evacuations', 'Not Reporting', 'Information'].includes(status)) throw new Error('Unknown FDEM evacuation status')
      continue
    }
    alerts.push({
      id: 'fdem:' + id.toLowerCase(), state: 'FL', county, city: null, zone: null, action,
      authority: county + ' · FDEM/SERT', hazard: null,
      instructions: [str(p.evacuation_info), str(p.evacuation_comments)].filter(Boolean).join('\n') || null,
      issuedAt: null, updatedAt: null, expiresAt: null, url: SOURCE_LINKS.FL,
      geometry: null,
    })
  }
  if (Object.keys(counties).length !== 67) throw new Error('Incomplete FDEM county inventory')
  return { alerts, counties }
}

// The layer does not declare the timezone of WebEOC text dates. Use the
// earliest plausible Florida time for freshness and keep update times null
// until the publisher confirms what the text timestamp represents.
function floridaFreshnessBound(value: unknown): string | null {
  const parts = str(value)?.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})$/)
  if (!parts) return null
  const [, month, day, year, hours, minutes, seconds] = parts
  const timestamp = Date.parse(`${year}-${month}-${day}T${hours}:${minutes}:${seconds}Z`)
  if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 19) !== `${year}-${month}-${day}T${hours}:${minutes}:${seconds}`) return null
  return new Date(timestamp).toISOString()
}

export function normalizeLosAngeles(features: Feature[]): Snapshot {
  const alerts: OfficialAlert[] = []
  for (const { properties: p, geometry } of features) {
    if (p.Release !== 'Public' || p.Archive !== 'LIVE operational' || p.ActiveStat !== 'Active') continue
    const zone = str(p.zone_id)
    const label = str(p.MapLabel)
    if (label?.toLowerCase() === 'advisory') continue
    const action = classify(label)
    if (!zone || !action) throw new Error('Unrecognized public LA County action')
    alerts.push({
      id: 'la-county:' + zone, state: 'CA', county: 'Los Angeles', city: str(p.city_abbr), zone,
      action, authority: 'Los Angeles County OEM · Genasys', hazard: str(p.IncidentNm),
      instructions: str(p.Details) ?? str(p.AlertMessage), issuedAt: null, updatedAt: date(p.last_update),
      expiresAt: null, url: SOURCE_LINKS.LA, geometry: polygon(geometry),
    })
  }
  if (new Set(alerts.map(alert => alert.id)).size !== alerts.length) throw new Error('Duplicate LA County zone ID')
  return { alerts, counties: {} }
}

export const evacuationSources = {
  LAFD: fetchLafdBulletins,
  CA: async () => normalizeCalifornia(await fetchCalifornia()),
  LA: async () => normalizeLosAngeles(await fetchFeatures(LA, 'OBJECTID',
    'zone_id,city_abbr,MapLabel,Release,Archive,ActiveStat,IncidentNm,Details,AlertMessage,last_update', true)),
  FL: async () => normalizeFlorida(await fetchFeatures(FL, 'ObjectID',
    'agency,GlobalID,evacuation_status,evacuation_last_update,evacuation_info,evacuation_comments', false)),
}
