export const US_STATES = 'AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ')

const actionEntries = [
  ['evacuation order', 'EVACUATION_ORDER'],
  ['mandatory', 'MANDATORY_EVACUATION'],
  ['mandatory evacuation', 'MANDATORY_EVACUATION'],
  ['evacuation warning', 'EVACUATION_WARNING'],
  ['voluntary', 'VOLUNTARY_EVACUATION'],
  ['voluntary evacuation', 'VOLUNTARY_EVACUATION'],
  ['shelter in place', 'SHELTER_IN_PLACE'],
  ['evacuation lifted', 'EVACUATION_LIFTED'],
  ['cancelled', 'CANCELLED'],
  ['expired', 'EXPIRED'],
] as const
const actions = new Map<string, (typeof actionEntries)[number][1]>(actionEntries)

export function classify(value: unknown) {
  if (typeof value !== 'string') return null
  const label = value.toLowerCase().trim()
  return actions.get(label) ?? null
}

export type Action = NonNullable<ReturnType<typeof classify>>
export type Geometry = { type: 'Polygon'; coordinates: number[][][] } | { type: 'MultiPolygon'; coordinates: number[][][][] }

export interface OfficialAlert {
  id: string
  state: string
  county: string
  city: string | null
  zone: string | null
  action: Action
  authority: string
  hazard: string | null
  instructions: string | null
  issuedAt: string | null
  updatedAt: string | null
  expiresAt: string | null
  url: string
  additionalSources?: string[]
  bulletinTitle?: string
  geometry: Geometry | null
}

export interface Snapshot {
  alerts: OfficialAlert[]
  counties: Record<string, { status: string; reportedAt: string | null }>
}

export interface SourceRecord {
  snapshot: Snapshot | null
  last_success_at: string | null
  last_error: string | null
}

export const SOURCE_LINKS = {
  CA: 'https://www.arcgis.com/home/item.html?id=3ba86748155e4582954d6a0c217ecd3c',
  FL: 'https://www.floridadisaster.org/evacuation-orders/',
  LAFD: 'https://lafd.org/alerts',
  LA: 'https://lacounty.maps.arcgis.com/apps/webappviewer/index.html?id=695f0c805ba046b28c84da79bbf252dc',
}

export const FRESHNESS_MS = 30 * 60_000
export const FL_REPORT_MS = 24 * 60 * 60_000

export function countyKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+county$/, '')
}

export function isActive(alert: OfficialAlert, now: number) {
  return !['EVACUATION_LIFTED', 'CANCELLED', 'EXPIRED'].includes(alert.action)
    && (alert.expiresAt === null || Date.parse(alert.expiresAt) > now)
}

type SourceStatus = 'LIVE' | 'SOURCE_UNAVAILABLE' | 'STALE_DATA'
type RegionalStatus = 'ACTIVE_ALERT' | 'NO_ACTIVE_ALERTS' | 'PARTIAL_COVERAGE' | Exclude<SourceStatus, 'LIVE'>

export function regionalStatus(source: SourceRecord | null, state: string, county: string, now: number, secondary?: SourceRecord | null, bulletinSource?: SourceRecord | null) {
  const sync = source?.last_success_at ?? null
  const fresh = !!sync && now - Date.parse(sync) <= FRESHNESS_MS
  const reports = source?.snapshot?.counties ?? {}
  const localSource = state === 'CA' || state === 'FL'
  const sourceStatus: SourceStatus | null = !localSource ? null : source?.last_error || !sync
    ? 'SOURCE_UNAVAILABLE' : fresh ? 'LIVE' : 'STALE_DATA'
  const alerts = (source?.snapshot?.alerts ?? [])
    .filter(alert => !county || countyKey(alert.county) === county)
    .map(alert => {
      const report = reports[countyKey(alert.county)]
      const current = sourceStatus === 'LIVE' && (state !== 'FL'
        || !!report?.reportedAt && now - Date.parse(report.reportedAt) <= FL_REPORT_MS)
      const expired = alert.expiresAt !== null && Date.parse(alert.expiresAt) <= now
      return {
        ...alert,
        action: expired && isActive({ ...alert, expiresAt: null }, now) ? 'EXPIRED' as const : alert.action,
        current,
        active: current && isActive(alert, now),
      }
    })
  if (state === 'CA' && (!county || county === 'los angeles') && secondary?.snapshot) {
    const countyLive = !secondary.last_error && !!secondary.last_success_at
      && now - Date.parse(secondary.last_success_at) <= FRESHNESS_MS
    for (const alert of secondary.snapshot.alerts) {
      const index = alerts.findIndex(existing => existing.zone === alert.zone && existing.action === alert.action)
      const local = { ...alert, current: countyLive, active: countyLive && isActive(alert, now) }
      if (index === -1) {
        alerts.push(local)
      } else {
        const prior = alerts[index]
        const useLocal = (local.current && !prior.current)
          || local.current === prior.current && (local.updatedAt ?? '') >= (prior.updatedAt ?? '')
        alerts[index] = {
          ...(useLocal ? local : prior),
          additionalSources: [useLocal ? prior.url : local.url],
        }
      }
    }
  }
  const includesLosAngeles = state === 'CA' && (!county || county === 'los angeles')
  if (includesLosAngeles && bulletinSource?.snapshot) {
    alerts.unshift(...bulletinSource.snapshot.alerts.map(alert => ({ ...alert, current: false, active: false })))
  }
  const countyReport = Object.prototype.hasOwnProperty.call(reports, county) ? reports[county] : null
  const verifiedEmpty = state === 'FL' && sourceStatus === 'LIVE' && countyReport?.status === 'No Evacuations'
    && !!countyReport.reportedAt && now - Date.parse(countyReport.reportedAt) <= FL_REPORT_MS
  const status: RegionalStatus = alerts.some(alert => alert.active) ? 'ACTIVE_ALERT'
      : sourceStatus === 'SOURCE_UNAVAILABLE' ? sourceStatus
      : sourceStatus === 'STALE_DATA' || alerts.some(alert => !alert.bulletinTitle && !alert.current && isActive(alert, now)) ? 'STALE_DATA'
      : verifiedEmpty ? 'NO_ACTIVE_ALERTS' : 'PARTIAL_COVERAGE'
  return {
    alerts,
    sourceStatus,
    status,
    coverage: 'PARTIAL_COVERAGE' as const,
    countyReport,
    bulletinSourceStatus: includesLosAngeles ? sourceHealth(bulletinSource, now) : null,
    countySourceStatus: includesLosAngeles
      ? secondary?.last_error || !secondary?.last_success_at ? 'SOURCE_UNAVAILABLE' as const
        : now - Date.parse(secondary.last_success_at) <= FRESHNESS_MS ? 'LIVE' as const : 'STALE_DATA' as const
      : null,
    syncedAt: sync,
    countySyncedAt: includesLosAngeles ? secondary?.last_success_at ?? null : null,
    bulletinSyncedAt: includesLosAngeles ? bulletinSource?.last_success_at ?? null : null,
  }
}

export const LOCAL_AUTHORITIES = {
  CA: [
    { label: 'Los Angeles Fire Department', url: 'https://lafd.org/alerts' },
    { label: 'Los Angeles County', url: 'https://lacounty.gov/emergency/' },
  ],
  FL: [
    { label: 'Broward County', url: 'https://www.broward.org/emergency/Pages/Default.aspx' },
    { label: 'Palm Beach County', url: 'https://discover.pbc.gov/oem/Pages/default.aspx' },
    { label: 'Miami-Dade County', url: 'https://www.miamidade.gov/global/emergency/activation/home.page' },
    { label: 'Florida County Emergency Management', url: 'https://www.floridadisaster.org/counties' },
  ],
}

function sourceHealth(source: SourceRecord | null | undefined, now: number): SourceStatus {
  if (source?.last_error || !source?.last_success_at) return 'SOURCE_UNAVAILABLE'
  return now - Date.parse(source.last_success_at) <= FRESHNESS_MS ? 'LIVE' : 'STALE_DATA'
}
