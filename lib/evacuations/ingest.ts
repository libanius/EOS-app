import { createAdminClient } from '@/lib/supabase/admin'
import type { Snapshot } from './model'
import { evacuationSources } from './sources'

export async function ingestOfficialEvacuations() {
  const db = createAdminClient()
  if (!db) return { error: 'Supabase unavailable' }
  return Object.fromEntries(await Promise.all(Object.entries(evacuationSources).map(async ([source, fetchSnapshot]) => {
    const started = new Date().toISOString()
    let snapshot: Snapshot | null = null
    let failure: string | null = null
    try {
      snapshot = await fetchSnapshot()
    } catch (error) {
      failure = error instanceof Error ? error.message : 'Source unavailable'
    }
    const { data, error } = await db.rpc('record_official_evacuation_snapshot', {
      p_source: source, p_started: started, p_snapshot: snapshot, p_error: failure,
    })
    if (error) console.error('[official-evacuations] snapshot write failed', source, error.code)
    if (failure) console.warn('[official-evacuations] source unavailable', source, failure)
    return [source, { stored: data === true, alerts: snapshot?.alerts.length ?? null, available: snapshot !== null && !error }]
  })))
}
