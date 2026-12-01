import { type NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { countyKey, regionalStatus, SOURCE_LINKS, US_STATES } from '@/lib/evacuations/model'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get('state')?.trim().toUpperCase() ?? ''
  const county = countyKey(request.nextUrl.searchParams.get('county') ?? '')
  const headers = { 'Cache-Control': 'no-store' }
  if (!US_STATES.includes(state) || county.length > 100) {
    return NextResponse.json({ error: 'Invalid state or county' }, { status: 400, headers })
  }
  const local = state === 'CA' || state === 'FL'
  const db = createAdminClient()
  const result = local && db ? await db.from('official_evacuation_sources')
    .select('source,snapshot,last_success_at,last_error').in('source', state === 'CA' ? ['CA', 'LA', 'LAFD'] : ['FL']) : null
  if (result?.error) console.error('[official-evacuations] snapshot read failed', state, result.error.code)
  return NextResponse.json({
    state, county, sourceUrl: local ? SOURCE_LINKS[state] : null,
    ...regionalStatus(result?.data?.find(row => row.source === state) ?? null, state, county, Date.now(),
      result?.data?.find(row => row.source === 'LA') ?? null,
      result?.data?.find(row => row.source === 'LAFD') ?? null),
  }, { headers })
}
