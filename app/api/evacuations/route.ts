import { type NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { countyKey, regionalStatus, SOURCE_LINKS, US_STATES, type SourceRecord } from '@/lib/evacuations/model'

export const dynamic = 'force-dynamic'
export const fetchCache = 'force-no-store'

export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get('state')?.trim().toUpperCase() ?? ''
  const county = countyKey(request.nextUrl.searchParams.get('county') ?? '')
  const headers = { 'Cache-Control': 'no-store' }
  if (!US_STATES.includes(state) || county.length > 100) {
    return NextResponse.json({ error: 'Invalid state or county' }, { status: 400, headers })
  }
  const local = state === 'CA' || state === 'FL'
  const db = local
    ? createAdminClient((request, options) => fetch(request, { ...options, cache: 'no-store' }))
    : null
  if (local && !db) console.error('[official-evacuations] snapshot client unavailable')
  const result = db ? await db.rpc('read_official_evacuation_snapshots', { p_state: state })
    .setHeader('Cache-Control', 'no-cache, no-store') : null
  if (result?.error) console.error('[official-evacuations] snapshot read failed', state, result.error.code)
  const sources = result?.data as Record<string, SourceRecord> | null | undefined
  return NextResponse.json({
    state, county, sourceUrl: local ? SOURCE_LINKS[state] : null,
    ...regionalStatus(sources?.[state] ?? null, state, county, Date.now(),
      sources?.LA ?? null, sources?.LAFD ?? null),
  }, { headers })
}
