/**
 * HOUSEHOLD-PLAN-001 §4.6 / HPLAN-T04. Cada bloco cita o caso do spec que prova.
 */
import {
  canDo,
  departureSnapshot,
  derivedStatus,
  housePlan,
  type HouseLocationInput,
  type PlanRowInput,
} from '@/lib/household-plan'
import type { EosLocation, Holding } from '@/lib/holdings'

const PAULO = 'paulo'
const DANI = 'dani'
const PAOLA = 'paola'
const names = new Map([[PAULO, 'Paulo'], [DANI, 'Daniela'], [PAOLA, 'Paola']])

const locations: EosLocation[] = [
  { id: 'casa-paulo', parentId: null, name: 'Casa', kind: 'HOME', isDefault: true },
  { id: 'casa-dani', parentId: null, name: 'Casa', kind: 'HOME', isDefault: true },
  { id: 'carro', parentId: null, name: 'Carro', kind: 'VEHICLE', isDefault: false },
]
const homeRootIds = ['casa-paulo', 'casa-dani']

let n = 0
const row = (o: Partial<PlanRowInput> & Pick<PlanRowInput, 'resourceKey'>): PlanRowInput => ({
  id: `r${++n}`,
  profileId: PAULO,
  label: o.resourceKey,
  kind: 'ITEM',
  status: 'needed',
  quantity: null,
  unit: null,
  kitId: null,
  scenarioId: null,
  locationScopeId: null,
  provenance: 'PILOT',
  updatedAt: '2026-11-29T10:00:00Z',
  ...o,
})
const hold = (resourceKey: string, quantity: number, locationId = 'casa-dani', kind: Holding['kind'] = 'DURABLE', unit: string | null = null): Holding =>
  ({ resourceKey, quantity, locationId, kind, unit, label: resourceKey })

const plan = (rows: PlanRowInput[], holdings: Holding[], me = PAULO) =>
  housePlan({ rows, holdings, locations, homeRootIds, names, me })

describe('um Plano por casa (CA 1)', () => {
  it('as três contas leem os mesmos itens e a mesma porcentagem', () => {
    const rows = [row({ resourceKey: 'lanterna' }), row({ resourceKey: 'pilhas', profileId: DANI })]
    const holdings = [hold('lanterna', 3)]
    const [a, b, c] = [PAULO, DANI, PAOLA].map(me => plan(rows, holdings, me))
    expect(a.pct).toBe(50)
    expect(b.pct).toBe(a.pct)
    expect(c.pct).toBe(a.pct)
    expect(b.items.map(i => [i.key, i.status])).toEqual(a.items.map(i => [i.key, i.status]))
  })

  it('a mesma lanterna em duas contas é um item só, com a palavra mais recente (E1)', () => {
    const p = plan(
      [
        row({ resourceKey: 'lanterna', label: 'Lanterna (Paulo)', updatedAt: '2026-11-01T00:00:00Z' }),
        row({ resourceKey: 'lanterna', label: 'Lanterna (Dani)', profileId: DANI, updatedAt: '2026-11-20T00:00:00Z' }),
      ],
      [],
    )
    expect(p.items).toHaveLength(1)
    expect(p.items[0].by).toEqual({ profileId: DANI, name: 'Daniela', isMe: false })
  })

  it('mesma raiz em kits diferentes são itens diferentes', () => {
    const p = plan([row({ resourceKey: 'lanterna' }), row({ resourceKey: 'lanterna', kitId: 'bugout' })], [])
    expect(p.items).toHaveLength(2)
  })
})

describe('"feito" de ITEM vem do Estoque (§3.3)', () => {
  it('estoque de outra conta da casa cobre o item (E2)', () => {
    const p = plan([row({ resourceKey: 'lanterna', quantity: 3 })], [hold('lanterna', 3, 'casa-dani')])
    expect(p.items[0].status).toBe('met')
    expect(p.items[0].coverage?.state).toBe('covered')
  })

  it('caixinha marcada sem estoque volta a needed (E6)', () => {
    const p = plan([row({ resourceKey: 'pilhas', status: 'met' })], [])
    expect(p.items[0].status).toBe('needed')
  })

  it('2 de 3 é parcial e não conta como feito (E5, CA 4)', () => {
    const p = plan([row({ resourceKey: 'agua', quantity: 3, unit: 'L' })], [hold('agua', 2, 'casa-dani', 'CONSUMABLE', 'L')])
    expect(p.items[0].coverage?.state).toBe('partial')
    expect(p.items[0].status).toBe('needed')
    expect(p.itemsDone).toBe(0)
  })

  it('2 de 3 lanternas é parcial, não feito (E5, CA 4 — durável com quantidade)', () => {
    const p = plan([row({ resourceKey: 'lanterna', quantity: 3 })], [hold('lanterna', 2, 'casa-dani')])
    expect(p.items[0].coverage).toEqual({ state: 'partial', have: 2, need: 3 })
    expect(p.items[0].status).toBe('needed')
  })

  it('3 lanternas em duas Casas somam (1 + 2 = 3)', () => {
    const p = plan([row({ resourceKey: 'lanterna', quantity: 3 })], [hold('lanterna', 1, 'casa-paulo'), hold('lanterna', 2, 'casa-dani')])
    expect(p.items[0].status).toBe('met')
  })

  it('durável pedido 1 continua sendo presença', () => {
    const p = plan([row({ resourceKey: 'extintor', quantity: 1 })], [hold('extintor', 1)])
    expect(p.items[0].status).toBe('met')
  })

  it('o que está fora da Casa não cobre (carro)', () => {
    const p = plan([row({ resourceKey: 'lanterna' })], [hold('lanterna', 1, 'carro')])
    expect(p.items[0].status).toBe('needed')
  })

  it('proposed e not_applicable não são mexidos pela cobertura', () => {
    expect(derivedStatus('proposed', 'covered')).toBe('proposed')
    expect(derivedStatus('not_applicable', 'missing')).toBe('not_applicable')
    expect(derivedStatus('needed', 'unknown')).toBe('needed') // incerteza nunca é feito
  })

  it('o caso real do Paulo: Loratadine ligada à raiz com remédio no estoque fica coberta', () => {
    const p = plan(
      [row({ resourceKey: 'remedios-reserva', status: 'met' }), row({ resourceKey: 'pilhas' })],
      [hold('remedios-reserva', 1, 'casa-paulo', 'CONSUMABLE')],
    )
    const byKey = Object.fromEntries(p.items.map(i => [i.resourceKey, i.status]))
    expect(byKey).toEqual({ 'remedios-reserva': 'met', pilhas: 'needed' })
  })
})

describe('porcentagem (§3.5, D-P4)', () => {
  it('7 de 10 itens + 1 de 2 ações = 67 (CA 8)', () => {
    const rows: PlanRowInput[] = []
    const holdings: Holding[] = []
    for (let i = 0; i < 10; i++) {
      rows.push(row({ resourceKey: `item-${i}` }))
      if (i < 7) holdings.push(hold(`item-${i}`, 1))
    }
    rows.push(row({ resourceKey: 'encher-tanque', kind: 'ACTION', status: 'met' }))
    rows.push(row({ resourceKey: 'boletim-nhc', kind: 'ACTION', status: 'needed' }))
    const p = plan(rows, holdings)
    expect([p.itemsDone, p.itemsTotal, p.actionsDone, p.actionsTotal]).toEqual([7, 10, 1, 2])
    expect(p.pct).toBe(67)
  })

  it('AÇÃO feita não vira item de estoque nem ganha cobertura (E20)', () => {
    const p = plan([row({ resourceKey: 'encher-tanque', kind: 'ACTION', status: 'met' })], [])
    expect(p.items[0].coverage).toBeNull()
    expect(p.items[0].status).toBe('met')
    expect(p.pct).toBe(100)
  })

  it('plano vazio é null, não 0% (E8, CA 8)', () => {
    expect(plan([], []).pct).toBeNull()
  })

  it('só propostas e "não se aplica": nada adotado, null (E15)', () => {
    const p = plan([row({ resourceKey: 'a', status: 'proposed' }), row({ resourceKey: 'b', status: 'not_applicable' })], [])
    expect(p.pct).toBeNull()
    expect(p.proposals).toBe(1)
  })

  it('o tipo vale o da linha mais recente (E19)', () => {
    const p = plan(
      [
        row({ resourceKey: 'x', kind: 'ITEM', updatedAt: '2026-11-01T00:00:00Z' }),
        row({ resourceKey: 'x', kind: 'ACTION', status: 'met', profileId: DANI, updatedAt: '2026-11-02T00:00:00Z' }),
      ],
      [],
    )
    expect(p.items[0].kind).toBe('ACTION')
    expect(p.pct).toBe(100)
  })
})

describe('quem pode o quê (§3.4, CA 5–6, 13)', () => {
  it('Viewer registra no estoque e marca ação, mas não adota nem edita', () => {
    expect(canDo('Viewer', 'stock_write')).toBe(true)
    expect(canDo('Viewer', 'action_toggle')).toBe(true)
    for (const a of ['adopt', 'not_applicable', 'edit_plan', 'departure_decide'] as const) expect(canDo('Viewer', a)).toBe(false)
  })
  it('Editor adota, mas só o Admin decide a saída', () => {
    expect(canDo('Editor', 'adopt')).toBe(true)
    expect(canDo('Editor', 'departure_decide')).toBe(false)
    expect(canDo('Admin', 'departure_decide')).toBe(true)
  })
  it('quem mora sozinho pode tudo no próprio plano (E18)', () => {
    expect(canDo(null, 'adopt')).toBe(true)
  })
  it('papel desconhecido só vê', () => {
    expect(canDo('Dono', 'view')).toBe(true)
    expect(canDo('Dono', 'stock_write')).toBe(false)
  })
})

describe('retrato da saída (§3.7, E11, CA 11)', () => {
  const locs: HouseLocationInput[] = [
    { id: 'casa-paulo', parentId: null, name: 'Casa', kind: 'HOME', isDefault: true, profileId: PAULO, holdingId: null },
    { id: 'casa-dani', parentId: null, name: 'Casa', kind: 'HOME', isDefault: true, profileId: DANI, holdingId: null },
    { id: 'despensa', parentId: 'casa-dani', name: 'Despensa', kind: 'CUSTOM', isDefault: false, profileId: DANI, holdingId: null },
    { id: 'mochila-dani', parentId: 'casa-dani', name: 'Mochila', kind: 'CUSTOM', isDefault: false, profileId: DANI, holdingId: 'h-mochila' },
    { id: 'bolso', parentId: 'mochila-dani', name: 'Bolso', kind: 'CUSTOM', isDefault: false, profileId: DANI, holdingId: null },
    { id: 'carro-dani', parentId: null, name: 'Carro', kind: 'VEHICLE', isDefault: false, profileId: DANI, holdingId: null },
  ]
  const it_ = (id: string, locationId: string, profileId = DANI) => ({ id, profileId, locationId, label: id, quantity: 1, unit: null })
  const items = [
    it_('agua', 'casa-dani'),
    it_('arroz', 'despensa'),
    it_('h-mochila', 'casa-dani'),
    it_('lanterna-mochila', 'mochila-dani'),
    it_('canivete-bolso', 'bolso'),
    it_('kit-carro', 'carro-dani'),
    it_('agua-paulo', 'casa-dani', PAULO),
    it_('radio-na-casa-do-paulo', 'casa-paulo'),
  ]

  it('o que estava em qualquer Casa da casa, fora da mochila (inclui item dela na Casa do Paulo)', () => {
    expect(departureSnapshot(items, locs, DANI).map(i => i.id).sort()).toEqual(['agua', 'arroz', 'radio-na-casa-do-paulo'])
  })

  it('a mochila, o que está nela (em qualquer nível) e o carro vão com ela', () => {
    const ids = departureSnapshot(items, locs, DANI).map(i => i.id)
    for (const fora of ['h-mochila', 'lanterna-mochila', 'canivete-bolso', 'kit-carro']) expect(ids).not.toContain(fora)
  })

  it('item de outra conta nunca entra', () => {
    expect(departureSnapshot(items, locs, DANI).map(i => i.id)).not.toContain('agua-paulo')
  })
})

describe('item sem unidade conta na unidade da raiz (§3.3, achado da HPLAN-T09)', () => {
  it('Loratadine do Paulo (unit nula) é coberta pelos remédios da casa em "un" — os dados de produção de 2026-11-29', () => {
    const p = plan(
      [row({ resourceKey: 'remedios-reserva', quantity: 1, status: 'met' }), row({ resourceKey: 'pilhas', quantity: 1 })],
      [hold('remedios-reserva', 1, 'casa-paulo', 'CONSUMABLE', 'un'), hold('remedios-reserva', 1, 'casa-paulo', 'CONSUMABLE', 'un')],
    )
    const lor = p.items.find(i => i.resourceKey === 'remedios-reserva')
    expect(lor?.coverage?.state).toBe('covered')
    expect(lor?.status).toBe('met')
    expect(p.pct).toBe(50)
  })

  it('o mesmo resultado para as três contas (CA 1)', () => {
    const rows = [row({ resourceKey: 'remedios-reserva', quantity: 1 })]
    const h = [hold('remedios-reserva', 1, 'casa-paulo', 'CONSUMABLE', 'un')]
    const [a, b, c] = [PAULO, DANI, PAOLA].map(me => plan(rows, h, me))
    expect([a.pct, b.pct, c.pct]).toEqual([100, 100, 100])
  })

  it('item do Estoque sem unidade também conta na unidade da raiz', () => {
    const p = plan([row({ resourceKey: 'pilhas', quantity: 2, unit: 'un' })], [hold('pilhas', 2, 'casa-dani', 'CONSUMABLE', null)])
    expect(p.items[0].coverage?.state).toBe('covered')
  })

  it('unidade de outra medida continua sem conversão (unknown), nunca vira coberto', () => {
    const p = plan([row({ resourceKey: 'agua', quantity: 10, unit: 'L' })], [hold('agua', 50, 'casa-dani', 'CONSUMABLE', 'kg')])
    expect(p.items[0].coverage?.state).toBe('unknown')
    expect(p.items[0].status).toBe('needed')
  })
})
