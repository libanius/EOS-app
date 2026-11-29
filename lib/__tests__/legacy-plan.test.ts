/**
 * HPLAN-T08 — "Revisar plano antigo" (HOUSEHOLD-PLAN-001 §3.8a, §4.7; CA 14, 19–21; E17, E24–E28).
 */
jest.mock('@/lib/inventory-server', () => ({ loadHouse: jest.fn() }))
jest.mock('@/lib/household-plan-server', () => ({ myRole: jest.fn(), readHouseRows: jest.fn() }))

import { loadHouse } from '@/lib/inventory-server'
import { myRole, readHouseRows } from '@/lib/household-plan-server'
import { canDo } from '@/lib/household-plan'
import { legacyReviewList, parseBring, pendingLegacy, reviewLegacy, type LegacyRow } from '@/lib/legacy-plan'

const PAULO = 'paulo'
const row = (o: Partial<LegacyRow> = {}): LegacyRow => ({
  id: 'l1', canonical_key: 'adquira-fio-de-feno', item_name: 'Adquira fio de feno de polipropileno',
  tier: 'ESSENTIAL', quantity: '1.00', unit: null, acquired: true, kit_type: 'EDU_CONTENT', scenario_id: null, ...o,
})

type Call = { table: string; op: string; payload?: unknown; filters: Array<[string, unknown]> }
function fakeAdmin(answers: Record<string, unknown>, errors: Record<string, { code?: string; message: string }> = {}) {
  const calls: Call[] = []
  const from = (table: string) => {
    const call: Call = { table, op: 'select', filters: [] }
    calls.push(call)
    const res = () => Promise.resolve({ data: answers[`${table}:${call.op}`] ?? null, error: errors[`${table}:${call.op}`] ?? null })
    const api: Record<string, unknown> = {}
    const f = (n: string) => (c: string, v: unknown) => { call.filters.push([`${n}:${c}`, v]); return api }
    Object.assign(api, {
      select: () => api, eq: f('eq'), in: f('in'),
      insert: (p: unknown) => { call.op = 'insert'; call.payload = p; return res() },
      delete: () => { call.op = 'delete'; return api },
      maybeSingle: res,
      then: (ok: (v: unknown) => void) => res().then(ok),
    })
    return api
  }
  return { from, calls }
}

function casa(role: string | null, rows: Array<{ resourceKey: string; kitId?: string | null; scenarioId?: string | null }> = []) {
  ;(loadHouse as jest.Mock).mockResolvedValue({ accountIds: role === null ? [PAULO] : [PAULO, 'dani'] })
  ;(myRole as jest.Mock).mockResolvedValue(role)
  ;(readHouseRows as jest.Mock).mockResolvedValue(rows.map(r => ({ kitId: null, scenarioId: null, ...r })))
}

beforeEach(() => jest.clearAllMocks())

describe('pendingLegacy (§3.8a.3, CA 14)', () => {
  it('fora: já revisada, ou chave já no Plano da casa; dentro: o resto, com o marcado e a origem', () => {
    const rows = [row(), row({ id: 'l2', canonical_key: 'pilhas' }), row({ id: 'l3', canonical_key: 'x', acquired: false, kit_type: 'PILOT_RECOMMENDATION' })]
    const out = pendingLegacy(rows, new Set(['l1']), new Set(['pilhas']))
    expect(out).toEqual([{ id: 'l3', label: row().item_name, wasMarked: false, tier: 'ESSENTIAL', quantity: 1, unit: null, source: 'PILOT' }])
  })
  it('liga só pela chave, nunca por nome parecido (Loratadine antiga aparece)', () => {
    const out = pendingLegacy([row({ canonical_key: 'garantir-7-dias-de-loratadine-para-a-pessoa', item_name: 'Garantir 7 dias de Loratadine' })], new Set(), new Set(['remedios-reserva']))
    expect(out).toHaveLength(1)
  })
})

describe('parseBring (§3.8a.4)', () => {
  it('sem tipo → erro: nada pré-marcado', () => expect(parseBring({}, 'x')).toHaveProperty('error'))
  it('Item sem raiz → erro', () => expect(parseBring({ kind: 'ITEM' }, 'x')).toHaveProperty('error'))
  it('raiz fora do catálogo → erro', () => expect(parseBring({ kind: 'ITEM', root: 'feijao' }, 'x')).toHaveProperty('error'))
  it('Ação com raiz → erro', () => expect(parseBring({ kind: 'ACTION', root: 'agua' }, 'x')).toHaveProperty('error'))
  it('raiz do catálogo', () => expect(parseBring({ kind: 'ITEM', root: 'kit-medico', label: ' Pomada ' }, 'x')).toEqual({ kind: 'ITEM', root: 'kit-medico', label: 'Pomada' }))
  it('"Outro nome" vira raiz própria custom: pelo nome editado', () =>
    expect(parseBring({ kind: 'ITEM', root: 'custom', label: 'Fio de polipropileno' }, 'x')).toEqual({ kind: 'ITEM', root: 'custom:fio-de-polipropileno', label: 'Fio de polipropileno' }))
  it('Ação mantém o nome antigo se nenhum vier', () => expect(parseBring({ kind: 'ACTION' }, 'Avoid cars')).toEqual({ kind: 'ACTION', root: null, label: 'Avoid cars' }))
})

describe('quem revisa (§3.8a.1, E27)', () => {
  it('só Admin, ou conta que mora sozinha', () => {
    expect(canDo('Admin', 'legacy_review')).toBe(true)
    expect(canDo(null, 'legacy_review')).toBe(true)
    expect(canDo('Editor', 'legacy_review')).toBe(false)
    expect(canDo('Viewer', 'legacy_review')).toBe(false)
  })
  it('Editor: lista é null (403) e nada é lido de checklists', async () => {
    casa('Editor')
    const admin = fakeAdmin({})
    expect(await legacyReviewList(admin as never, PAULO)).toBeNull()
    expect(admin.calls.some(c => c.table === 'checklists')).toBe(false)
  })
  it('Editor: revisar responde 403 e nada é gravado', async () => {
    casa('Editor')
    const admin = fakeAdmin({})
    expect(await reviewLegacy(admin as never, PAULO, 'l1', { action: 'discard' })).toMatchObject({ ok: false, status: 403 })
    expect(admin.calls.some(c => c.op !== 'select')).toBe(false)
  })
})

describe('reviewLegacy', () => {
  it('lista do Admin lê só as linhas DELE (CA 14)', async () => {
    casa('Admin')
    const admin = fakeAdmin({ 'checklists:select': [row()], 'legacy_plan_reviews:select': [] })
    const list = await legacyReviewList(admin as never, PAULO)
    expect(list?.items).toHaveLength(1)
    expect(admin.calls.find(c => c.table === 'checklists')?.filters).toContainEqual(['eq:profile_id', PAULO])
  })

  it('linha de outra conta → 404', async () => {
    casa('Admin')
    expect(await reviewLegacy(fakeAdmin({}) as never, PAULO, 'l1', { action: 'discard' })).toMatchObject({ ok: false, status: 404 })
  })

  it('descartar grava só a revisão; nada no Plano, checklists intocada (CA 19)', async () => {
    casa('Admin')
    const admin = fakeAdmin({ 'checklists:select': row(), 'legacy_plan_reviews:select': [] })
    expect(await reviewLegacy(admin as never, PAULO, 'l1', { action: 'discard' })).toEqual({ ok: true, decision: 'discarded' })
    const escritas = admin.calls.filter(c => c.op !== 'select')
    expect(escritas).toHaveLength(1)
    expect(escritas[0]).toMatchObject({ table: 'legacy_plan_reviews', op: 'insert', payload: { decision: 'discarded', decided_by: PAULO } })
  })

  it('trazer Item cria UMA linha needed do Admin com a raiz escolhida, e pede "Ainda tem?" (CA 19, 21)', async () => {
    casa('Admin')
    const admin = fakeAdmin({ 'checklists:select': row(), 'legacy_plan_reviews:select': [] })
    const r = await reviewLegacy(admin as never, PAULO, 'l1', { action: 'bring', kind: 'ITEM', root: 'custom', label: 'Fio de polipropileno' })
    expect(r).toEqual({ ok: true, decision: 'brought', key: 'custom:fio-de-polipropileno||', kind: 'ITEM', existed: false, wasMarked: true })
    const ins = admin.calls.filter(c => c.table === 'requirements' && c.op === 'insert')
    expect(ins).toHaveLength(1)
    expect(ins[0].payload).toMatchObject({ profile_id: PAULO, resource_key: 'custom:fio-de-polipropileno', label: 'Fio de polipropileno', kind: 'ITEM', status: 'needed', provenance: 'EDU' })
    expect(admin.calls.some(c => c.table === 'checklists' && c.op !== 'select')).toBe(false)
  })

  it('trazer Ação usa a chave antiga e não tem raiz', async () => {
    casa('Admin')
    const admin = fakeAdmin({ 'checklists:select': row({ canonical_key: 'avoid-cars', acquired: false }), 'legacy_plan_reviews:select': [] })
    const r = await reviewLegacy(admin as never, PAULO, 'l1', { action: 'bring', kind: 'ACTION' })
    expect(r).toMatchObject({ ok: true, key: 'avoid-cars||', kind: 'ACTION', wasMarked: false })
  })

  it('raiz que já está no Plano da casa: nada é criado, a revisão grava (E24)', async () => {
    casa('Admin', [{ resourceKey: 'remedios-reserva' }])
    const admin = fakeAdmin({ 'checklists:select': row(), 'legacy_plan_reviews:select': [] })
    const r = await reviewLegacy(admin as never, PAULO, 'l1', { action: 'bring', kind: 'ITEM', root: 'remedios-reserva' })
    expect(r).toMatchObject({ ok: true, existed: true, wasMarked: false })
    expect(admin.calls.some(c => c.table === 'requirements')).toBe(false)
    expect(admin.calls.find(c => c.table === 'legacy_plan_reviews' && c.op === 'insert')?.payload).toMatchObject({ plan_key: 'remedios-reserva||' })
  })

  it('já revisada → 409, sem escrever (E25, CA 20)', async () => {
    casa('Admin')
    const admin = fakeAdmin({ 'checklists:select': row(), 'legacy_plan_reviews:select': [{ checklist_id: 'l1' }] })
    expect(await reviewLegacy(admin as never, PAULO, 'l1', { action: 'discard' })).toMatchObject({ ok: false, status: 409 })
    expect(admin.calls.some(c => c.op !== 'select')).toBe(false)
  })

  it('dois toques ao mesmo tempo: a chave primária barra o segundo → 409, sem segunda linha (E25)', async () => {
    casa('Admin')
    const admin = fakeAdmin({ 'checklists:select': row(), 'legacy_plan_reviews:select': [] }, { 'legacy_plan_reviews:insert': { code: '23505', message: 'duplicate' } })
    expect(await reviewLegacy(admin as never, PAULO, 'l1', { action: 'bring', kind: 'ACTION' })).toMatchObject({ ok: false, status: 409 })
    expect(admin.calls.some(c => c.table === 'requirements')).toBe(false)
  })

  it('linha do Plano falha: a revisão é desfeita, para poder tentar de novo', async () => {
    casa('Admin')
    const admin = fakeAdmin({ 'checklists:select': row(), 'legacy_plan_reviews:select': [] }, { 'requirements:insert': { message: 'boom' } })
    await expect(reviewLegacy(admin as never, PAULO, 'l1', { action: 'bring', kind: 'ACTION' })).rejects.toThrow('boom')
    expect(admin.calls.find(c => c.table === 'legacy_plan_reviews' && c.op === 'delete')?.filters).toContainEqual(['eq:checklist_id', 'l1'])
  })

  it('trazer sem tipo → 422, nada gravado', async () => {
    casa('Admin')
    const admin = fakeAdmin({ 'checklists:select': row(), 'legacy_plan_reviews:select': [] })
    expect(await reviewLegacy(admin as never, PAULO, 'l1', { action: 'bring' })).toMatchObject({ ok: false, status: 422 })
    expect(admin.calls.some(c => c.op !== 'select')).toBe(false)
  })
})
