/** STOCK-ROOT-001 / ROOT-T05 — gravar a lista do scanner (§4.7 v1.4). */

import { CommitForbidden, parseCommit, planCommit, type PlanHolding, type PlanInput } from '@/lib/scan-commit'
import type { SharedRow } from '@/lib/scan-resolve'
import type { HouseholdChoice } from '@/lib/scan-rules'
import type { EosLocation } from '@/lib/holdings'

const FEIJAO = '07891000100103'
const KICALDO = '07896006711117'
const DRUG = '00300450449054'

const loc = (id: string, parentId: string | null): EosLocation => ({ id, parentId, name: id, kind: 'CUSTOM', isDefault: false })
const LOCS = [loc('casa', null), loc('despensa', 'casa'), loc('carro', null)]

const shared = (code: string, over: Partial<SharedRow> = {}): SharedRow => ({
  code, name: 'Feijão Carioca Camil 1 kg', brand: 'Camil', package_qty: 1, package_unit: 'kg',
  root_key: 'comida', generic_name: 'feijão carioca', food_type: 'feijao', is_medicine: false,
  image_url: null, image_credit: null, source: 'OFF', confidence: 0.95, confirmations: 0, ...over,
})

const h = (id: string, over: Partial<PlanHolding> = {}): PlanHolding => ({
  id, profileId: 'paulo', locationId: 'casa', resourceKey: 'comida', barcode: null,
  quantity: 1, unit: 'kg', foodType: 'feijao', label: id, ...over,
})

type Line = Record<string, unknown>
function input(mode: 'in' | 'out', lines: Line[], over: Partial<Omit<PlanInput, 'request'>> = {}): PlanInput {
  const parsed = parseCommit({ mode, lines })
  if (!parsed.ok) throw new Error(parsed.error)
  return {
    request: parsed.value, locationId: 'casa', userId: 'paulo', householdKey: 'circle:c1',
    items: [], locations: LOCS, products: new Map(), choices: new Map(), ...over,
  }
}

describe('parseCommit', () => {
  it('modo e lista obrigatórios; no máximo 50 linhas', () => {
    expect(parseCommit({ mode: 'x', lines: [{}] })).toMatchObject({ ok: false, status: 400 })
    expect(parseCommit({ mode: 'in', lines: [] })).toMatchObject({ ok: false, status: 400 })
    expect(parseCommit({ mode: 'in', lines: Array(51).fill({}) })).toMatchObject({ ok: false, status: 422 })
  })
  it('normaliza o código; código inválido marca a linha', () => {
    const p = parseCommit({ mode: 'in', lines: [{ code: '7891000100103', root: 'comida', qty: 1 }, { code: '123', root: 'comida', qty: 1 }, { code: null, root: 'lanterna', qty: 1 }] })
    expect(p.ok && p.value.lines.map(l => [l.code, l.badCode])).toEqual([[FEIJAO, false], [null, true], [null, false]])
  })
  it('lê tamanho e quantidade só quando fazem sentido', () => {
    const p = parseCommit({ mode: 'out', lines: [{ root: 'comida', qty: 1, size: { qty: '500', unit: 'g' }, amount: { qty: -1, unit: 'g' } }] })
    expect(p.ok && p.value.lines[0]).toMatchObject({ size: { qty: 500, unit: 'g' }, amount: null, confirmed: false })
  })
})

describe('planCommit — Entrada', () => {
  it('produto conhecido e confiável: cria o item com código, peso e tipo; escolha da casa e confirmação', () => {
    const p = planCommit(input('in', [{ code: FEIJAO, root: 'comida', qty: 3 }], { products: new Map([[FEIJAO, shared(FEIJAO)]]) }))
    expect(p.pending).toEqual([])
    expect(p.insertHoldings).toEqual([{
      tempId: 'new:0', profile_id: 'paulo', location_id: 'casa', resource_key: 'comida', label: 'Feijão Carioca Camil 1 kg',
      kind: 'CONSUMABLE', category: 'comida', quantity: 3, unit: 'kg', brand: 'Camil', food_type: 'feijao', barcode: FEIJAO,
      provenance: 'MANUAL', provenance_ref: 'scanner',
    }])
    expect(p.written).toEqual([{ index: 0, action: 'CREATED', holdingId: 'new:0', quantity: 3, unit: 'kg' }])
    expect(p.upsertChoices).toEqual([{ household_key: 'circle:c1', code: FEIJAO, root_key: 'comida', food_type: 'feijao', decided_by: 'paulo' }])
    expect(p.updateProducts).toEqual([{ code: FEIJAO, root_key: 'comida', food_type: 'feijao', confirmations: 1 }])
  })
  it('mesmo código, mesmo lugar, mesma conta: soma (convertendo); outra conta: cria', () => {
    const items = [h('meu', { barcode: FEIJAO, quantity: 2, unit: 'kg' }), h('dani', { barcode: FEIJAO, profileId: 'daniela' })]
    const p = planCommit(input('in', [{ code: FEIJAO, root: 'comida', qty: 1, size: { qty: 500, unit: 'g' } }], { items, products: new Map([[FEIJAO, shared(FEIJAO)]]) }))
    expect(p.updateHoldings).toEqual([{ id: 'meu', quantity: 2.5 }])
    expect(p.written[0]).toMatchObject({ action: 'ADDED', holdingId: 'meu', quantity: 2.5 })
    expect(p.insertHoldings).toEqual([])
  })
  it('a mesma lata em duas linhas: a segunda soma no item criado pela primeira', () => {
    const p = planCommit(input('in', [{ code: FEIJAO, root: 'comida', qty: 1 }, { code: FEIJAO, root: 'comida', qty: 2 }], { products: new Map([[FEIJAO, shared(FEIJAO)]]) }))
    expect(p.insertHoldings).toHaveLength(1)
    expect(p.insertHoldings[0].quantity).toBe(3)
    expect(p.written.map(w => [w.action, w.holdingId])).toEqual([['CREATED', 'new:0'], ['ADDED', 'new:0']])
    expect(p.upsertChoices).toHaveLength(1)
  })
  it('duas marcas de feijão: dois itens na mesma raiz e tipo (CA 7)', () => {
    const products = new Map([[FEIJAO, shared(FEIJAO)], [KICALDO, shared(KICALDO, { name: 'Feijão Kicaldo', brand: 'Kicaldo' })]])
    const p = planCommit(input('in', [{ code: FEIJAO, root: 'comida', qty: 1 }, { code: KICALDO, root: 'comida', qty: 1 }], { products }))
    expect(p.insertHoldings.map(i => [i.resource_key, i.food_type, i.barcode])).toEqual([['comida', 'feijao', FEIJAO], ['comida', 'feijao', KICALDO]])
  })
  it('confiança baixa sem confirmação fica pendente; confirmada grava (CA 6)', () => {
    const products = new Map([[FEIJAO, shared(FEIJAO, { confidence: 0.6 })]])
    expect(planCommit(input('in', [{ code: FEIJAO, root: 'comida', qty: 1 }], { products })).pending).toEqual([{ index: 0, reason: 'NEEDS_CONFIRM' }])
    expect(planCommit(input('in', [{ code: FEIJAO, root: 'comida', qty: 1, confirmed: true }], { products })).written).toHaveLength(1)
  })
  it('remédio nunca grava sem confirmação, nem com 0,99 e confirmações de outras casas (CA 5)', () => {
    const products = new Map([[DRUG, shared(DRUG, { root_key: 'remedios-reserva', food_type: null, is_medicine: true, confidence: 0.99, confirmations: 7, package_qty: null, package_unit: null })]])
    const p = planCommit(input('in', [{ code: DRUG, root: 'remedios-reserva', qty: 1 }], { products }))
    expect(p.pending).toEqual([{ index: 0, reason: 'NEEDS_CONFIRM' }])
    expect(p.insertHoldings).toEqual([])
    expect(p.upsertChoices).toEqual([])
  })
  it('remédio já escolhido por esta casa entra sem perguntar', () => {
    const products = new Map([[DRUG, shared(DRUG, { root_key: 'remedios-reserva', food_type: null, is_medicine: true, package_qty: null, package_unit: null })]])
    const choices = new Map<string, HouseholdChoice[]>([[DRUG, [{ household_key: 'circle:c1', root_key: 'remedios-reserva', food_type: null }]]])
    expect(planCommit(input('in', [{ code: DRUG, root: 'remedios-reserva', qty: 2 }], { products, choices })).written[0]).toMatchObject({ quantity: 2, unit: 'un' })
  })
  it('raiz trocada pela pessoa para remédio, sem confirmar: pendente (o servidor não confia no cliente)', () => {
    const p = planCommit(input('in', [{ code: FEIJAO, root: 'remedios-reserva', qty: 1 }], { products: new Map([[FEIJAO, shared(FEIJAO)]]) }))
    expect(p.pending).toEqual([{ index: 0, reason: 'NEEDS_CONFIRM' }])
  })
  it('comida sem peso pede o peso (S16); com size grava', () => {
    const products = new Map([[FEIJAO, shared(FEIJAO, { package_qty: null, package_unit: null })]])
    expect(planCommit(input('in', [{ code: FEIJAO, root: 'comida', qty: 1 }], { products })).pending).toEqual([{ index: 0, reason: 'NEEDS_SIZE', needs: 'mass' }])
    expect(planCommit(input('in', [{ code: FEIJAO, root: 'comida', qty: 2, size: { qty: 2, unit: 'lb' } }], { products })).written[0]).toMatchObject({ quantity: 4, unit: 'lb' })
  })
  it('código fora da memória do EOS (curador falhou): cria a entrada como PERSON e conta a confirmação', () => {
    const p = planCommit(input('in', [{ code: FEIJAO, root: 'lanterna', qty: 1, name: 'Lanterna LED X', brand: 'Acme', confirmed: true }]))
    expect(p.insertProducts).toEqual([{
      code: FEIJAO, name: 'Lanterna LED X', brand: 'Acme', package_qty: null, package_unit: null, root_key: 'lanterna',
      generic_name: null, food_type: null, is_medicine: false, image_url: null, image_credit: null, source: 'PERSON', confidence: null, confirmations: 0,
    }])
    expect(p.insertHoldings[0]).toMatchObject({ label: 'Lanterna LED X', resource_key: 'lanterna', unit: 'un', kind: 'DURABLE', category: 'energia' })
    expect(p.updateProducts).toEqual([{ code: FEIJAO, root_key: 'lanterna', food_type: null, confirmations: 1 }])
  })
  it('código fora da memória sem nome → INVALID', () => {
    expect(planCommit(input('in', [{ code: FEIJAO, root: 'lanterna', qty: 1, confirmed: true }])).pending).toEqual([{ index: 0, reason: 'INVALID' }])
  })
  it('produto sem código: grava sem barcode e sem mexer na memória do EOS', () => {
    const p = planCommit(input('in', [{ code: null, root: 'comida', food_type: 'arroz', qty: 1, name: 'Arroz a granel', size: { qty: 5, unit: 'kg' } }]))
    expect(p.insertHoldings[0]).toMatchObject({ barcode: null, food_type: 'arroz', quantity: 5, unit: 'kg', label: 'Arroz a granel' })
    expect(p.upsertChoices).toEqual([])
    expect(p.updateProducts).toEqual([])
  })
  it('raiz com marca, código inválido ou quantidade fora de 1–99 → INVALID; as outras linhas gravam (CA 11)', () => {
    const p = planCommit(input('in', [
      { code: FEIJAO, root: 'custom:feijao-camil', brand: 'Camil', qty: 1, name: 'x', confirmed: true },
      { code: '123', root: 'comida', qty: 1 },
      { code: FEIJAO, root: 'comida', qty: 100 },
      { code: FEIJAO, root: 'comida', qty: 1 },
    ], { products: new Map([[FEIJAO, shared(FEIJAO)]]) }))
    expect(p.pending.map(x => [x.index, x.reason])).toEqual([[0, 'INVALID'], [1, 'INVALID'], [2, 'INVALID']])
    expect(p.written.map(w => w.index)).toEqual([3])
  })
  it('segunda casa corrigindo igual muda a memória do EOS (CA 10)', () => {
    const products = new Map([[FEIJAO, shared(FEIJAO)]])
    const choices = new Map<string, HouseholdChoice[]>([[FEIJAO, [{ household_key: 'circle:outra', root_key: 'comida', food_type: 'arroz' }]]])
    const p = planCommit(input('in', [{ code: FEIJAO, root: 'comida', food_type: 'arroz', qty: 1, confirmed: true }], { products, choices }))
    expect(p.updateProducts).toEqual([{ code: FEIJAO, root_key: 'comida', food_type: 'arroz', confirmations: 2 }])
    const alone = planCommit(input('in', [{ code: FEIJAO, root: 'comida', food_type: 'arroz', qty: 1, confirmed: true }], { products }))
    expect(alone.updateProducts).toEqual([])
    expect(alone.upsertChoices[0]).toMatchObject({ food_type: 'arroz' })
  })
})

describe('planCommit — Saída', () => {
  const products = new Map([[FEIJAO, shared(FEIJAO)]])

  it('tira 1 embalagem do item com o código, convertendo (CA 4)', () => {
    const p = planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1 }], { products, items: [h('a', { barcode: FEIJAO, quantity: 2500, unit: 'g' })] }))
    expect(p.updateHoldings).toEqual([{ id: 'a', quantity: 1500 }])
    expect(p.written).toEqual([{ index: 0, action: 'REMOVED', holdingId: 'a', quantity: 1500, unit: 'g' }])
    expect(p.upsertChoices).toEqual([])
    expect(p.updateProducts).toEqual([])
  })
  it('nunca negativo: zera e diz quanto faltou (S10)', () => {
    const p = planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 3 }], { products, items: [h('a', { barcode: FEIJAO, quantity: 2 })] }))
    expect(p.written[0]).toMatchObject({ quantity: 0, short: 1 })
  })
  it('ambíguo pergunta com as opções; a resposta grava', () => {
    const items = [h('d', { barcode: FEIJAO, profileId: 'daniela' }), h('p', { barcode: FEIJAO, profileId: 'paola', locationId: 'despensa' })]
    const ask = planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1 }], { products, items }))
    expect(ask.pending).toEqual([{ index: 0, reason: 'ASK', options: [
      { holdingId: 'd', label: 'd', locationId: 'casa', quantity: 1, unit: 'kg' },
      { holdingId: 'p', label: 'p', locationId: 'despensa', quantity: 1, unit: 'kg' },
    ] }])
    const done = planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1, holdingId: 'p' }], { products, items }))
    expect(done.updateHoldings).toEqual([{ id: 'p', quantity: 0 }])
  })
  it('sem item com o código: pela raiz, sempre confirmando; nada → NONE (S9)', () => {
    expect(planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1 }], { products, items: [h('f')] })).pending[0])
      .toMatchObject({ reason: 'CONFIRM_ROOT', options: [{ holdingId: 'f' }] })
    expect(planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1 }], { products, items: [h('l', { resourceKey: 'lanterna', unit: 'un' })] })).pending)
      .toEqual([{ index: 0, reason: 'NONE' }])
  })
  it('item escolhido fora da casa ou de outra coisa → proibido', () => {
    expect(() => planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1, holdingId: 'nao-existe' }], { products, items: [h('a')] })))
      .toThrow(CommitForbidden)
    expect(() => planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1, holdingId: 'l' }], { products, items: [h('l', { resourceKey: 'lanterna' })] })))
      .toThrow(CommitForbidden)
  })
  it('sem tamanho conhecido: comida pede quanto; unidades tira qty', () => {
    const noSize = new Map([[FEIJAO, shared(FEIJAO, { package_qty: null, package_unit: null })]])
    expect(planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1 }], { products: noSize, items: [h('a', { barcode: FEIJAO })] })).pending)
      .toEqual([{ index: 0, reason: 'NEEDS_AMOUNT' }])
    expect(planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1, amount: { qty: 250, unit: 'g' } }], { products: noSize, items: [h('a', { barcode: FEIJAO })] })).written[0])
      .toMatchObject({ quantity: 0.75, unit: 'kg' })
    const pilhas = [h('p', { resourceKey: 'pilhas', unit: 'un', quantity: 8, barcode: null, foodType: null })]
    expect(planCommit(input('out', [{ code: null, root: 'pilhas', qty: 2 }], { items: pilhas })).written[0]).toMatchObject({ quantity: 6, unit: 'un' })
  })
  it('medidas que não se convertem → NEEDS_AMOUNT', () => {
    expect(planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1, amount: { qty: 1, unit: 'L' } }], { products, items: [h('a', { barcode: FEIJAO })] })).pending)
      .toEqual([{ index: 0, reason: 'NEEDS_AMOUNT' }])
  })
  it('duas saídas do mesmo item acumulam', () => {
    const p = planCommit(input('out', [{ code: FEIJAO, root: 'comida', qty: 1 }, { code: FEIJAO, root: 'comida', qty: 1 }], { products, items: [h('a', { barcode: FEIJAO, quantity: 5 })] }))
    expect(p.updateHoldings).toEqual([{ id: 'a', quantity: 3 }])
  })
  it('saída sem código de comida sem tipo usa toda a raiz', () => {
    const p = planCommit(input('out', [{ code: null, root: 'comida', qty: 1, amount: { qty: 1, unit: 'kg' } }], { items: [h('arroz', { foodType: 'arroz', quantity: 3 })] }))
    expect(p.written[0]).toMatchObject({ holdingId: 'arroz', quantity: 2 })
  })
})
