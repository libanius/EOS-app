import { sendPush } from '@/lib/push'
import { createAdminClient } from '@/lib/supabase/admin'
import { deliverOfficialEvacuations } from '../delivery'
import type { OfficialAlert } from '../model'

jest.mock('@/lib/push', () => ({ sendPush: jest.fn() }))
jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }))
jest.mock('@/lib/vapid', () => ({ readVapid: () => ({ ok: true }) }))

const originalGate = process.env.OFFICIAL_EVACUATION_PUSH_ENABLED
afterEach(() => {
  if (originalGate === undefined) delete process.env.OFFICIAL_EVACUATION_PUSH_ENABLED
  else process.env.OFFICIAL_EVACUATION_PUSH_ENABLED = originalGate
  jest.clearAllMocks()
})

test('disabled rollout never opens a database connection or sends', async () => {
  delete process.env.OFFICIAL_EVACUATION_PUSH_ENABLED
  expect(await deliverOfficialEvacuations()).toEqual({ status: 'disabled' })
  expect(createAdminClient).not.toHaveBeenCalled()
  expect(sendPush).not.toHaveBeenCalled()
})

test('delivery claims a single revision for a subscribed recipient inside the polygon', async () => {
  process.env.OFFICIAL_EVACUATION_PUSH_ENABLED = 'true'
  const now = new Date().toISOString()
  const alert: OfficialAlert = {
    id: 'ca:isolated-test', state: 'CA', zone: 'isolated-test', county: 'Test', city: null,
    action: 'EVACUATION_ORDER', authority: 'Isolated test only', hazard: null, instructions: null,
    issuedAt: null, updatedAt: now, expiresAt: null, url: 'https://example.test',
    geometry: { type: 'Polygon', coordinates: [[[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]]] },
  }
  const targets = ['inside', 'outside', 'unsubscribed']
  const filters = jest.fn()
  const claims = jest.fn().mockResolvedValueOnce({ data: [{ status: 'claimed' }], error: null }).mockResolvedValue({ data: [], error: null })
  const write = jest.fn().mockResolvedValue({ data: null, error: null })
  const from = jest.fn((table: string) => {
    switch (table) {
      case 'official_evacuation_sources':
        return { select: () => ({ in: async () => ({ data: [{ source: 'CA', snapshot: { alerts: [alert], counties: {} }, last_success_at: now }], error: null }) }) }
      case 'user_hazard_preferences': {
        const query = {
          eq: (...args: unknown[]) => { filters(...args); return query },
          order: () => query,
          limit: async () => ({ data: targets.map(user_id => ({ user_id, quiet_hours_start: null, quiet_hours_end: null })), error: null }),
        }
        return { select: () => query }
      }
      case 'profiles':
        return { select: () => ({ in: async () => ({ data: targets.map(id => ({
          id, language: 'en', last_location_lat: 1, last_location_lng: id === 'outside' ? 5 : 1,
          last_location_at: now, last_location_accuracy_m: 5,
        })), error: null }) }) }
      case 'push_subscriptions':
        return { select: () => ({ in: async () => ({ data: [{ user_id: 'inside' }, { user_id: 'outside' }], error: null }) }) }
      case 'official_evacuation_push_claims':
        return {
          upsert: () => ({ select: claims }),
          update: () => ({ eq: () => ({ eq: () => ({ eq: write }) }) }),
        }
      default:
        throw new Error('Unexpected test table: ' + table)
    }
  })
  jest.mocked(createAdminClient).mockReturnValue({ from } as unknown as ReturnType<typeof createAdminClient>)
  jest.mocked(sendPush).mockResolvedValue({ sent: 1, failed: 0, noDevice: 0, pruned: 0 })
  expect(await deliverOfficialEvacuations()).toEqual({ status: 'ok', sent: 1, failed: 0 })
  expect(await deliverOfficialEvacuations()).toEqual({ status: 'ok', sent: 0, failed: 0 })
  expect(sendPush).toHaveBeenCalledTimes(1)
  expect(sendPush).toHaveBeenCalledWith(expect.anything(), ['inside'], expect.objectContaining({
    title: 'Official evacuation order', url: '/dashboard/alertas?state=CA&county=Test',
  }))
  expect(filters).toHaveBeenCalledWith('official_evacuation_push', true)
})
