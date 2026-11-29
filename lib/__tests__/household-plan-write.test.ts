/**
 * HPLAN-T06 — escritas no Plano da casa (HOUSEHOLD-PLAN-001 §3.4, §4.3).
 * CA 3, 5, 6, 7 e 18; E3, E4, E16, E20.
 */
let mockHouse: unknown = null

jest.mock('@/lib/inventory-server', () => {
  class StockError extends Error {
    constructor(public status: number, message: string) { super(message) }
  }
  return {
    StockError,
    loadHouse: jest.fn(),
    withStockWrite: jest.fn(async (_a: unknown, _u: unknown, _t: unknown, write: (h: unknown) => Promise<void>) => write(mockHouse)),
    defaultHomeOf: jest.fn(() => 'casa-me'),
    ensureDefaultHome: jest.fn(),
    serializeHouse: jest.fn((h: { items: unknown[] }) => ({ items: h.items })),
  }
})
jest.mock('@/lib/household-plan-server', () => ({
  myRole: jest.fn(),
  readHouseRows: jest.fn(),
  houseHoldings: (h: { items: Array<Record<string, unknown>> }) => h.items,
}))

import { loadHouse } from '@/lib/inventory-server'
import { myRole, readHouseRows } from '@/lib/household-plan-server'
import { nextStatus, parseEdit, writePlan } from '@/lib/household-plan-write'
import { opForLegacyStatus, opForToggle, resolvePlanKey, toLegacyId } from '@/lib/plan-legacy'
import type { PlanRowInput } from '@/lib/household-plan'


const PAULO = 'paulo', DANI = 'dani', PAOLA = 'paola'

function house(items: Array<Record<string, unknown>> = []) {
  return {
    me: PAOLA,
    accountIds: [PAULO, DANI, PAOLA],
    names: new Map([[PAULO, 'Paulo'], [DANI, 'Daniela'], [PAOLA, 'Paola']]),
    coverage: new Map(),
    locations: [{ id: 'casa-me', parentId: null, name: 'Casa', kind: 'HOME', isDefault: true, profileId: PAULO, holdingId: null }],
    homeRootIds: ['casa-me'],
    items,
  }
}

const row = (o: Partial<PlanRowInput> & Pick<PlanRowInput, 'resourceKey'>): PlanRowInput => ({
  id: `r-${o.resourceKey}`, profileId: PAULO, label: o.resourceKey, kind: 'ITEM', status: 'needed',
  quantity: null, unit: null, kitId: null, scenarioId: null, locationScopeId: null,
  provenance: 'PILOT', updatedAt: '2026-11-29T10:00:00Z', ...o,
})

/** Admin falso: registra o que foi escrito em `requirements` e `holdings`. */
function fakeAdmin(minhaLinha: string | null = null) {
  const writes: Array<{ table: string; op: string; payload?: unknown; filters: Array<[string, unknown]> }> = []
  const from = (table: string) => {
    const w = { table, op: 'select', payload: undefined as unknown, filters: [] as Array<[string, unknown]> }
    const api: Record<string, unknown> = {}
    const chain = (name: string) => (c: string, v: unknown) => { w.filters.push([`${name}:${c}`, v]); return api }
    Object.assign(api, {
      select: () => api,
      eq: chain('eq'), is: chain('is'), in: chain('in'),
      maybeSingle: () => Promise.resolve({ data: minhaLinha ? { id: minhaLinha } : null, error: null }),
      update: (p: unknown) => { w.op = 'update'; w.payload = p; writes.push(w); return api },
      insert: (p: unknown) => { w.op = 'insert'; w.payload = p; writes.push(w); return Promise.resolve({ error: null }) },
      delete: () => { w.op = 'delete'; writes.push(w); return api },
      then: (res: (v: unknown) => void) => res({ error: null }),
    })
    return api
  }
  return { from, writes }
}

const setup = (role: string | null, rows: PlanRowInput[], items: Array<Record<string, unknown>> = []) => {
  const h = house(items)
  mockHouse = h
  ;(loadHouse as jest.Mock).mockResolvedValue(h)
  ;(myRole as jest.Mock).mockResolvedValue(role)
  ;(readHouseRows as jest.Mock).mockResolvedValue(rows)
}
const KEY = (k: string) => `${k}||`

describe('quem pode o quê (§3.4, CA 5–6)', () => {
  it('Viewer não adota (403) e nada é gravado', async () => {
    setup('Viewer', [row({ resourceKey: 'lanterna', status: 'proposed' })])
    const admin = fakeAdmin()
    const r = await writePlan(admin as never, PAOLA, KEY('lanterna'), 'adopt')
    expect(r).toMatchObject({ ok: false, status: 403 })
    expect(admin.writes).toHaveLength(0)
  })

  it('Viewer não apaga nem edita', async () => {
    setup('Viewer', [row({ resourceKey: 'lanterna' })])
    for (const op of ['delete', 'edit', 'not_applicable'] as const) {
      expect(await writePlan(fakeAdmin() as never, PAOLA, KEY('lanterna'), op, { edit: { label: 'x' } })).toMatchObject({ ok: false, status: 403 })
    }
  })

  it('Viewer registra "Tenho": cria o item no estoque (CA 6, E16)', async () => {
    setup('Viewer', [row({ resourceKey: 'pilhas' })])
    const admin = fakeAdmin()
    const r = await writePlan(admin as never, PAOLA, KEY('pilhas'), 'have')
    expect(r.ok).toBe(true)
    const ins = admin.writes.find(w => w.table === 'holdings' && w.op === 'insert')
    expect(ins?.payload).toMatchObject({ profile_id: PAOLA, resource_key: 'pilhas', quantity: 1, created_by: PAOLA })
  })

  it('Viewer marca AÇÃO feita, na PRÓPRIA linha (CA 18, E20)', async () => {
    setup('Viewer', [row({ resourceKey: 'encher-tanque', kind: 'ACTION' })])
    const admin = fakeAdmin()
    expect((await writePlan(admin as never, PAOLA, KEY('encher-tanque'), 'done')).ok).toBe(true)
    const ins = admin.writes.find(w => w.table === 'requirements' && w.op === 'insert')
    expect(ins?.payload).toMatchObject({ profile_id: PAOLA, resource_key: 'encher-tanque', status: 'met', kind: 'ACTION' })
    // AÇÃO nunca toca o estoque.
    expect(admin.writes.some(w => w.table === 'holdings')).toBe(false)
  })
})

describe('tipo errado (CA 7)', () => {
  it('"feita" em ITEM é 422', async () => {
    setup('Admin', [row({ resourceKey: 'lanterna' })])
    expect(await writePlan(fakeAdmin() as never, PAULO, KEY('lanterna'), 'done')).toMatchObject({ ok: false, status: 422 })
  })
  it('"Tenho" em AÇÃO é 422', async () => {
    setup('Admin', [row({ resourceKey: 'boletim', kind: 'ACTION' })])
    expect(await writePlan(fakeAdmin() as never, PAULO, KEY('boletim'), 'have')).toMatchObject({ ok: false, status: 422 })
  })
})

describe('onde se escreve (§4.3 v1.3)', () => {
  it('estado novo atualiza a minha linha quando ela existe', async () => {
    setup('Editor', [row({ resourceKey: 'lanterna', status: 'proposed' })])
    const admin = fakeAdmin('minha-linha')
    expect((await writePlan(admin as never, DANI, KEY('lanterna'), 'adopt')).ok).toBe(true)
    const up = admin.writes.find(w => w.table === 'requirements' && w.op === 'update')
    expect(up?.payload).toMatchObject({ status: 'needed' })
    expect(up?.filters).toContainEqual(['eq:profile_id', DANI])
  })

  it('edição nunca muda a raiz (D-244)', async () => {
    setup('Admin', [row({ resourceKey: 'lanterna' })])
    const admin = fakeAdmin()
    await writePlan(admin as never, PAULO, KEY('lanterna'), 'edit', { edit: { label: 'Lanternas de cabeça' } })
    const ins = admin.writes.find(w => w.table === 'requirements' && w.op === 'insert')
    expect(ins?.payload).toMatchObject({ resource_key: 'lanterna', label: 'Lanternas de cabeça' })
  })

  it('apagar tira o item do Plano de TODAS as contas da casa', async () => {
    setup('Editor', [row({ resourceKey: 'lanterna' })])
    const admin = fakeAdmin()
    expect(await writePlan(admin as never, DANI, KEY('lanterna'), 'delete')).toEqual({ ok: true, item: null })
    const del = admin.writes.find(w => w.op === 'delete')
    expect(del?.filters).toContainEqual(['in:profile_id', [PAULO, DANI, PAOLA]])
    expect(del?.filters).toContainEqual(['eq:resource_key', 'lanterna'])
  })

  it('"Ainda não tenho" com item na casa não apaga nada: 409 com os itens (E5)', async () => {
    const items = [{ id: 'h1', profileId: PAULO, locationId: 'casa-me', resourceKey: 'lanterna', label: 'Lanterna', kind: 'DURABLE', quantity: 1, unit: null }]
    setup('Viewer', [row({ resourceKey: 'lanterna' })], items)
    const admin = fakeAdmin()
    const r = await writePlan(admin as never, PAOLA, KEY('lanterna'), 'need')
    expect(r).toMatchObject({ ok: false, status: 409 })
    expect(admin.writes).toHaveLength(0)
  })

  it('item fora do Plano: 404', async () => {
    setup('Admin', [])
    expect(await writePlan(fakeAdmin() as never, PAULO, KEY('nada'), 'adopt')).toMatchObject({ ok: false, status: 404 })
  })
})

describe('transições', () => {
  it('adotar só proposta; reabrir só "não se aplica"', () => {
    expect(nextStatus('adopt', { kind: 'ITEM', status: 'needed' })).toMatchObject({ status: 409 })
    expect(nextStatus('adopt', { kind: 'ITEM', status: 'proposed' })).toEqual({ to: 'needed' })
    expect(nextStatus('reopen', { kind: 'ITEM', status: 'needed' })).toMatchObject({ status: 409 })
    expect(nextStatus('reopen', { kind: 'ACTION', status: 'not_applicable' })).toEqual({ to: 'needed' })
  })
  it('ação proposta não é marcada antes de ser adotada', () => {
    expect(nextStatus('done', { kind: 'ACTION', status: 'proposed' })).toMatchObject({ status: 409 })
  })
  it('parseEdit recusa vazio e negativo', () => {
    expect(parseEdit({})).toBeNull()
    expect(parseEdit({ quantity: -1 })).toBeNull()
    expect(parseEdit({ tier: 'X' })).toBeNull()
    expect(parseEdit({ label: ' Lanterna ', unit: '' })).toEqual({ label: 'Lanterna', unit: null })
  })
})

describe('rotas legadas', () => {
  it('status do PATCH legado vira a operação certa', () => {
    expect(opForLegacyStatus({ kind: 'ITEM', status: 'proposed' }, 'needed')).toBe('adopt')
    expect(opForLegacyStatus({ kind: 'ITEM', status: 'not_applicable' }, 'needed')).toBe('reopen')
    expect(opForLegacyStatus({ kind: 'ITEM', status: 'needed' }, 'met')).toBe('have')
    expect(opForLegacyStatus({ kind: 'ACTION', status: 'needed' }, 'met')).toBe('done')
    expect(opForLegacyStatus({ kind: 'ACTION', status: 'met' }, 'needed')).toBe('undone')
    expect(opForLegacyStatus({ kind: 'ITEM', status: 'met' }, 'proposed')).toBeNull()
  })
  it('toggle: ITEM vai para o estoque, AÇÃO é feita', () => {
    expect(opForToggle('ITEM', true)).toBe('have')
    expect(opForToggle('ITEM', false)).toBe('need')
    expect(opForToggle('ACTION', true)).toBe('done')
  })
  it('id legado é a chave codificada; uuid antigo é resolvido pela linha da casa', async () => {
    const key = 'lanterna|kit-1|'
    expect(await resolvePlanKey({} as never, [], toLegacyId(key))).toBe(key)
    const admin = {
      from: () => {
        const api: Record<string, unknown> = {}
        Object.assign(api, {
          select: () => api, eq: () => api, in: () => api,
          maybeSingle: () => Promise.resolve({ data: { resource_key: 'pilhas', kit_id: null, scenario_id: null }, error: null }),
        })
        return api
      },
    }
    expect(await resolvePlanKey(admin as never, [PAULO], '6f1c0a00-0000-0000-0000-000000000000')).toBe('pilhas||')
  })
})

describe('achados do Codex no PR #43', () => {
  it('linha velha de quem age recebe o item da casa inteiro antes do patch', async () => {
    // A casa: Daniela renomeou e adotou por último. Paulo tem uma linha velha.
    setup('Admin', [
      row({ resourceKey: 'boletim', kind: 'ACTION', status: 'proposed', label: 'velho', profileId: PAULO, updatedAt: '2026-11-01T00:00:00Z' }),
      row({ resourceKey: 'boletim', kind: 'ACTION', status: 'needed', label: 'Acompanhar o NHC', quantity: 2, profileId: DANI, updatedAt: '2026-11-20T00:00:00Z' }),
    ])
    const admin = fakeAdmin('linha-velha-do-paulo')
    expect((await writePlan(admin as never, PAULO, KEY('boletim'), 'done')).ok).toBe(true)
    const up = admin.writes.find(w => w.table === 'requirements' && w.op === 'update')
    expect(up?.payload).toMatchObject({ label: 'Acompanhar o NHC', quantity: 2, status: 'met' })
  })

  it('"Tenho" com a casa já coberta não cria segundo item', async () => {
    const items = [{ id: 'h1', profileId: DANI, locationId: 'casa-me', resourceKey: 'pilhas', label: 'Pilhas', kind: 'DURABLE', quantity: 1, unit: null }]
    setup('Viewer', [row({ resourceKey: 'pilhas' })], items)
    const admin = fakeAdmin()
    expect((await writePlan(admin as never, PAOLA, KEY('pilhas'), 'have')).ok).toBe(true)
    expect(admin.writes.some(w => w.table === 'holdings')).toBe(false)
  })
})
