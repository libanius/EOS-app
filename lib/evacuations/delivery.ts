import { createHash } from 'node:crypto'
import { sendPush } from '@/lib/push'
import { createAdminClient } from '@/lib/supabase/admin'
import { readVapid } from '@/lib/vapid'
import { regionalStatus } from './model'
import { alertTargets, recentPosition } from './targets'

type Preference = {
  user_id: string
  quiet_hours_start: number | null
  quiet_hours_end: number | null
  allow_critical_override: boolean
}

export async function deliverOfficialEvacuations() {
  if (process.env.OFFICIAL_EVACUATION_PUSH_ENABLED !== 'true') return { status: 'disabled' }
  const db = createAdminClient()
  if (!db || !readVapid().ok) return { status: 'unavailable' }

  const now = Date.now()
  const sources = await db.from('official_evacuation_sources').select('source,snapshot,last_success_at,last_error')
    .in('source', ['CA', 'LA', 'FL'])
  if (sources.error) return { status: 'unavailable' }

  const from = (source: string) => sources.data.find(row => row.source === source) ?? null
  const alerts = [
    ...regionalStatus(from('CA'), 'CA', '', now, from('LA')).alerts,
    ...regionalStatus(from('FL'), 'FL', '', now).alerts,
  ]
  let sent = 0
  let failed = 0
  let lastUser: string | null = null
  const batchSize = 50
  for (;;) {
    const query = db.from('user_hazard_preferences')
      .select('user_id, quiet_hours_start, quiet_hours_end, allow_critical_override')
      .eq('official_evacuation_push', true).eq('push_enabled', true)
      .order('user_id').limit(batchSize)
    const preferences: { data: Preference[] | null; error: unknown } =
      await (lastUser === null ? query : query.gt('user_id', lastUser))
    if (preferences.error || !preferences.data) return { status: 'unavailable', sent, failed }
    if (!preferences.data.length) break
    const users = preferences.data.map(row => row.user_id)
    const [profiles, subscriptions] = await Promise.all([
      db.from('profiles').select('id, language, last_location_lat, last_location_lng, last_location_at, last_location_accuracy_m')
        .in('id', users),
      db.from('push_subscriptions').select('user_id').in('user_id', users),
    ])
    if (profiles.error || subscriptions.error) return { status: 'unavailable', sent, failed }
    const subscribed = new Set(subscriptions.data.map(row => row.user_id))
    const prefs = new Map(preferences.data.map(row => [row.user_id, row]))
    for (const profile of profiles.data) {
      const preference = prefs.get(profile.id)
      const point = recentPosition(profile, now)
      if (!preference || !point || !subscribed.has(profile.id)) continue
      const start = preference.quiet_hours_start
      const end = preference.quiet_hours_end
      const hour = (new Date(now).getUTCHours() + Math.round(point.lng / 15) + 24) % 24
      if (start !== null && end !== null && !preference.allow_critical_override
        && (start <= end ? hour >= start && hour < end : hour >= start || hour < end)) continue

      for (const alert of alertTargets(alerts, point)) {
        const zone = alert.state + ':' + alert.zone
        const version = createHash('sha256').update(JSON.stringify([
          alert.action, alert.updatedAt,
        ])).digest('hex')
        const claim = await db.from('official_evacuation_push_claims').upsert({
          user_id: profile.id, zone, version,
        }, { onConflict: 'user_id,zone,version', ignoreDuplicates: true }).select('status')
        if (claim.error) {
          failed++
          continue
        }
        if (!claim.data.length) continue
        const pt = profile.language === 'pt'
        const shelter = alert.action === 'SHELTER_IN_PLACE'
        const title = pt ? shelter ? 'Abrigue-se no local' : 'Ordem oficial de evacuação'
          : shelter ? 'Official shelter-in-place alert' : 'Official evacuation order'
        try {
          const result = await sendPush(db, [profile.id], {
            title,
            body: [alert.authority, alert.zone].filter(Boolean).join(' · '),
            url: '/dashboard/alertas?' + new URLSearchParams({ state: alert.state, county: alert.county }),
          })
          sent += result.sent
          failed += result.failed
          const updated = await db.from('official_evacuation_push_claims')
            .update({ status: result.sent ? 'sent' : result.noDevice ? 'no_device' : 'failed' })
            .eq('user_id', profile.id).eq('zone', zone).eq('version', version)
          if (updated.error) failed++
        } catch {
          failed++
        }
      }
    }
    if (users.length < batchSize) break
    lastUser = users[users.length - 1]
  }
  return { status: 'ok', sent, failed }
}
