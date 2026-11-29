/**
 * HPLAN-T05 — `readHousePlan` junta as contas da casa e entrega o mesmo plano
 * para qualquer uma delas (HOUSEHOLD-PLAN-001 §4.2, CA 1–2).
 */
jest.mock('@/lib/inventory-server', () => {
  class StockError extends Error {
    constructor(public status: number, message: string) { super(message) }
  }
  return { StockError, loadHouse: jest.fn() }
})

import { loadHouse, StockError } from '@/lib/inventory-server'
import { readHousePlan } from '@/lib/household-plan-server'

const PAULO = 'paulo', DANI = 'dani', PAOLA = 'paola'
const house = (me: string) => ({
  me,
  accountIds: [PAULO, DANI, PAOLA],
  names: new Map([[PAULO, 'Paulo'], [DANI, 'Daniela'], [PAOLA, 'Paola']]),
  coverage: new Map(),
  locations: [
    { id: 'casa-p', parentId: null, name: 'Casa', kind: 'HOME', isDefault: true, profileId: PAULO, holdingId: null },
    { id: 'casa-d', parentId: null, name: 'Casa', kind: 'HOME', isDefault: true, profileId: DANI, holdingId: null },
  ],
  homeRootIds: ['casa-p', 'casa-d'],
  items: [{ id: 'h1', profileId: PAULO, locationId: 'casa-p', resourceKey: 'remedios-reserva', label: 'Remédios', kind: 'CONSUMABLE', quantity: 1, unit: null }],
})

const reqRows = [
  { id: 'r1', profile_id: PAULO, resource_key: 'remedios-reserva', label: 'Loratadine', kind: 'ITEM', status: 'met', quantity: null, unit: null, kit_id: null, scenario_id: null, location_scope_id: null, provenance: 'PILOT', updated_at: '2026-11-29T10:00:00Z' },
  { id: 'r2', profile_id: PAULO, resource_key: 'pilhas', label: 'Baterias', kind: 'ITEM', status: 'needed', quantity: null, unit: null, kit_id: null, scenario_id: null, location_scope_id: null, provenance: 'PILOT', updated_at: '2026-11-29T10:00:00Z' },
]

function fakeAdmin(roles: Record<string, string>) {
  const seen: { table: string; ids?: string[] }[] = []
  return {
    seen,
    from(table: string) {
      let user = ''
      const api = {
        select: () => api,
        in: (_c: string, ids: string[]) => { seen.push({ table, ids }); return Promise.resolve({ data: reqRows, error: null }) },
        eq: (c: string, v: string) => { if (c === 'user_id') user = v; return api },
        maybeSingle: () => Promise.resolve({ data: { role: roles[user] }, error: null }),
      }
      return api
    },
  }
}

const mocked = loadHouse as jest.MockedFunction<typeof loadHouse>

describe('readHousePlan', () => {
  it('as três contas recebem o mesmo plano e a mesma porcentagem (CA 1–2)', async () => {
    const roles = { [PAULO]: 'Admin', [DANI]: 'Editor', [PAOLA]: 'Viewer' }
    const out = []
    for (const me of [PAULO, DANI, PAOLA]) {
      mocked.mockResolvedValueOnce(house(me) as never)
      out.push(await readHousePlan(fakeAdmin(roles) as never, me))
    }
    expect(out.map(o => o.pct)).toEqual([50, 50, 50])
    expect(out.map(o => o.myRole)).toEqual(['Admin', 'Editor', 'Viewer'])
    // A Daniela não tem nenhuma linha, e mesmo assim vê o plano da casa.
    const dani = out[1]
    expect(dani.known && dani.items.map(i => [i.resourceKey, i.status])).toEqual([['pilhas', 'needed'], ['remedios-reserva', 'met']])
  })

  it('lê requirements de TODAS as contas confirmadas', async () => {
    mocked.mockResolvedValueOnce(house(DANI) as never)
    const admin = fakeAdmin({ [DANI]: 'Editor' })
    await readHousePlan(admin as never, DANI)
    expect(admin.seen.find(s => s.table === 'requirements')?.ids).toEqual([PAULO, DANI, PAOLA])
  })

  it('casa ilegível devolve known:false, nunca um plano inventado (E10)', async () => {
    mocked.mockRejectedValueOnce(new (StockError as unknown as new (s: number, m: string) => Error)(503, 'x'))
    const r = await readHousePlan(fakeAdmin({}) as never, PAULO)
    expect(r).toEqual({ known: false, pct: null, items: null, myRole: null })
  })

  it('outros erros sobem (a rota registra e responde 500)', async () => {
    mocked.mockRejectedValueOnce(new Error('rede'))
    await expect(readHousePlan(fakeAdmin({}) as never, PAULO)).rejects.toThrow('rede')
  })

  it('quem mora sozinho não tem papel (E18)', async () => {
    mocked.mockResolvedValueOnce({ ...house(PAULO), accountIds: [PAULO] } as never)
    const r = await readHousePlan(fakeAdmin({}) as never, PAULO)
    expect(r.myRole).toBeNull()
  })
})
