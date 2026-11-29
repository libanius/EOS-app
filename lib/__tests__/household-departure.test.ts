/**
 * HPLAN-T07 — saída de morador (HOUSEHOLD-PLAN-001 §3.7, §4.5; CA 11–13; E11–E14).
 */
jest.mock('@/lib/inventory-server', () => ({
  loadHouse: jest.fn(),
  acquireStockLock: jest.fn(async () => 'token'),
  releaseStockLock: jest.fn(async () => undefined),
  reconcileAccount: jest.fn(async () => false),
  recomputeAccount: jest.fn(async () => undefined),
  defaultHomeOf: jest.fn(() => 'casa-paulo'),
  ensureDefaultHome: jest.fn(),
}))
jest.mock('@/lib/error-log', () => ({ logError: jest.fn() }))

import { loadHouse, recomputeAccount, releaseStockLock } from '@/lib/inventory-server'
import { decideDeparture, pendingDepartures, recordDeparture } from '@/lib/household-departure'

const PAULO = 'paulo', DANI = 'dani'

type Call = { table: string; op: string; payload?: unknown; filters: Array<[string, unknown]> }

/**
 * Admin falso guiado por tabela: `answers[table:op]` é o que a consulta devolve.
 * Registra tudo para os testes conferirem o que foi escrito.
 */
function fakeAdmin(answers: Record<string, unknown>) {
  const calls: Call[] = []
  const from = (table: string) => {
    const call: Call = { table, op: 'select', filters: [] }
    calls.push(call)
    const res = () => {
      const a = answers[`${table}:${call.op}`]
      const data = typeof a === 'function' ? (a as (c: Call) => unknown)(call) : a
      return Promise.resolve({ data: data ?? null, error: null })
    }
    const api: Record<string, unknown> = {}
    const f = (n: string) => (c: string, v: unknown) => { call.filters.push([`${n}:${c}`, v]); return api }
    Object.assign(api, {
      select: () => api,
      eq: f('eq'), in: f('in'), order: () => api,
      update: (p: unknown) => { call.op = 'update'; call.payload = p; return api },
      delete: () => { call.op = 'delete'; return api },
      upsert: (p: unknown) => { call.op = 'upsert'; call.payload = p; return res() },
      maybeSingle: res,
      then: (ok: (v: unknown) => void) => res().then(ok),
    })
    return api
  }
  return { from, calls }
}

/** circle_members: o papel de quem pede; quem saiu NÃO voltou, salvo `voltou`. */
const membros = (papel: string, voltou = false) => (c: Call) => {
  const quem = c.filters.find(f => f[0] === 'eq:user_id')?.[1]
  if (quem === DANI) return voltou ? { user_id: DANI } : null
  return { circle_id: 'c1', role: papel }
}

const casa = {
  accountIds: [PAULO, DANI],
  locations: [
    { id: 'casa-paulo', parentId: null, isDefault: true, profileId: PAULO, holdingId: null },
    { id: 'casa-dani', parentId: null, isDefault: true, profileId: DANI, holdingId: null },
    { id: 'mochila', parentId: 'casa-dani', isDefault: false, profileId: DANI, holdingId: 'h-mochila' },
  ],
  items: [
    { id: 'h-agua', profileId: DANI, locationId: 'casa-dani', label: 'Água', quantity: 20, unit: 'L' },
    { id: 'h-mochila', profileId: DANI, locationId: 'casa-dani', label: 'Mochila', quantity: 1, unit: null },
    { id: 'h-lanterna', profileId: DANI, locationId: 'mochila', label: 'Lanterna', quantity: 1, unit: null },
    { id: 'h-paulo', profileId: PAULO, locationId: 'casa-paulo', label: 'Arroz', quantity: 1, unit: 'kg' },
  ],
}

beforeEach(() => jest.clearAllMocks())

describe('recordDeparture', () => {
  it('retrata só o que estava na Casa, fora da mochila (E11, CA 11)', async () => {
    ;(loadHouse as jest.Mock).mockResolvedValue(casa)
    const admin = fakeAdmin({ 'circle_members:select': { household_status: 'confirmed' } })
    expect(await recordDeparture(admin as never, 'c1', DANI)).toBe(1)
    const up = admin.calls.find(c => c.op === 'upsert')
    expect(up?.payload).toEqual([expect.objectContaining({ circle_id: 'c1', departed_id: DANI, holding_id: 'h-agua', label: 'Água', quantity: 20, unit: 'L', decision: 'pending' })])
  })

  it('quem não morava na casa não deixa nada', async () => {
    const admin = fakeAdmin({ 'circle_members:select': { household_status: 'none' } })
    expect(await recordDeparture(admin as never, 'c1', DANI)).toBe(0)
    expect(loadHouse).not.toHaveBeenCalled()
  })

  it('quem morava sozinho não tem casa para deixar', async () => {
    ;(loadHouse as jest.Mock).mockResolvedValue({ ...casa, accountIds: [DANI] })
    const admin = fakeAdmin({ 'circle_members:select': { household_status: 'confirmed' } })
    expect(await recordDeparture(admin as never, 'c1', DANI)).toBe(0)
  })

  it('falha no retrato nunca impede a saída', async () => {
    ;(loadHouse as jest.Mock).mockRejectedValue(new Error('rede'))
    const admin = fakeAdmin({ 'circle_members:select': { household_status: 'confirmed' } })
    await expect(recordDeparture(admin as never, 'c1', DANI)).resolves.toBe(0)
  })
})

describe('pendingDepartures', () => {
  it('só o Admin vê (CA 13)', async () => {
    const admin = fakeAdmin({ 'circle_members:select': { circle_id: 'c1', role: 'Editor' } })
    expect(await pendingDepartures(admin as never, DANI)).toBeNull()
  })
})

describe('decideDeparture', () => {
  it('Editor não decide (CA 13)', async () => {
    const admin = fakeAdmin({ 'circle_members:select': membros('Editor') })
    expect(await decideDeparture(admin as never, DANI, 'x', 'stays')).toMatchObject({ ok: false, status: 403 })
  })

  it('item já decidido: 409 (E14)', async () => {
    const admin = fakeAdmin({
      'circle_members:select': membros('Admin'),
      'household_departure_items:select': { id: 'x', departed_id: DANI, holding_id: 'h-agua', decision: 'goes' },
    })
    expect(await decideDeparture(admin as never, PAULO, 'x', 'stays')).toMatchObject({ ok: false, status: 409 })
  })

  it('"Fica com a casa" passa o item para a conta do Admin e recalcula as duas (E12, CA 12)', async () => {
    ;(loadHouse as jest.Mock).mockResolvedValue(casa)
    const admin = fakeAdmin({
      'circle_members:select': membros('Admin'),
      'household_departure_items:select': { id: 'x', departed_id: DANI, holding_id: 'h-agua', decision: 'pending' },
      'household_departure_items:update': [{ id: 'x' }],
      'holdings:select': { id: 'h-agua', resource_key: 'agua', quantity: 20, provenance: 'MANUAL' },
    })
    expect(await decideDeparture(admin as never, PAULO, 'x', 'stays')).toEqual({ ok: true })
    const mov = admin.calls.find(c => c.table === 'holdings' && c.op === 'update')
    expect(mov?.payload).toEqual({ profile_id: PAULO, location_id: 'casa-paulo', updated_by: PAULO })
    expect(mov?.filters).toContainEqual(['eq:profile_id', DANI])
    expect((recomputeAccount as jest.Mock).mock.calls.map(c => c[2]).sort()).toEqual([DANI, PAULO])
    expect(releaseStockLock).toHaveBeenCalled()
  })

  it('"Vai com a pessoa" não mexe em nenhum item (CA 12)', async () => {
    const admin = fakeAdmin({
      'circle_members:select': membros('Admin'),
      'household_departure_items:select': { id: 'x', departed_id: DANI, holding_id: 'h-agua', decision: 'pending' },
      'household_departure_items:update': [{ id: 'x' }],
    })
    expect(await decideDeparture(admin as never, PAULO, 'x', 'goes')).toEqual({ ok: true })
    expect(admin.calls.some(c => c.table === 'holdings')).toBe(false)
  })

  it('dois Admins juntos: só o primeiro vence (E14)', async () => {
    ;(loadHouse as jest.Mock).mockResolvedValue(casa)
    const admin = fakeAdmin({
      'circle_members:select': membros('Admin'),
      'household_departure_items:select': { id: 'x', departed_id: DANI, holding_id: 'h-agua', decision: 'pending' },
      'household_departure_items:update': [], // outro Admin marcou no meio
    })
    expect(await decideDeparture(admin as never, PAULO, 'x', 'stays')).toMatchObject({ ok: false, status: 409 })
    expect(admin.calls.some(c => c.table === 'holdings')).toBe(false)
    expect(releaseStockLock).toHaveBeenCalled()
  })
})

describe('achados do Codex no PR #44', () => {
  it('quem voltou a morar antes da decisão: nada é aplicado e o pendente some (E13)', async () => {
    const admin = fakeAdmin({
      'circle_members:select': membros('Admin', true),
      'household_departure_items:select': { id: 'x', departed_id: DANI, holding_id: 'h-agua', decision: 'pending' },
    })
    expect(await decideDeparture(admin as never, PAULO, 'x', 'stays')).toMatchObject({ ok: false, status: 409 })
    expect(admin.calls.some(c => c.table === 'holdings')).toBe(false)
    expect(admin.calls.find(c => c.table === 'household_departure_items' && c.op === 'delete')?.filters).toContainEqual(['eq:departed_id', DANI])
  })

  it('estoque informado (BACKFILL) soma no informado do Admin, sem bater no índice', async () => {
    ;(loadHouse as jest.Mock).mockResolvedValue(casa)
    const admin = fakeAdmin({
      'circle_members:select': membros('Admin'),
      'household_departure_items:select': { id: 'x', departed_id: DANI, holding_id: 'h-agua', decision: 'pending' },
      'household_departure_items:update': [{ id: 'x' }],
      'holdings:select': (c: Call) =>
        c.filters.some(f => f[0] === 'eq:profile_id' && f[1] === PAULO)
          ? { id: 'h-agua-paulo', quantity: 40 }
          : { id: 'h-agua', resource_key: 'agua', quantity: 20, provenance: 'BACKFILL' },
    })
    expect(await decideDeparture(admin as never, PAULO, 'x', 'stays')).toEqual({ ok: true })
    const soma = admin.calls.find(c => c.table === 'holdings' && c.op === 'update')
    expect(soma?.payload).toEqual({ quantity: 60, updated_by: PAULO })
    expect(admin.calls.find(c => c.table === 'holdings' && c.op === 'delete')?.filters).toContainEqual(['eq:id', 'h-agua'])
  })

  it('nova saída do mesmo item substitui o retrato antigo (não ignora)', async () => {
    ;(loadHouse as jest.Mock).mockResolvedValue(casa)
    const admin = fakeAdmin({ 'circle_members:select': { household_status: 'confirmed' } })
    await recordDeparture(admin as never, 'c2', DANI)
    const up = admin.calls.find(c => c.op === 'upsert')
    expect((up?.payload as Array<Record<string, unknown>>)[0]).toMatchObject({ circle_id: 'c2', decision: 'pending', decided_by: null, decided_at: null })
  })
})
