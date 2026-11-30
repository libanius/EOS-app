/** STOCK-ROOT-001 / ROOT-T02 — regras puras do scanner (§4.4 v1.1). */

import {
  applyEntry,
  applyExit,
  entryQuantity,
  entryTarget,
  exitTarget,
  isUsDrugCode,
  normalizeGtin,
  readyToSave,
  resolveOrder,
  sharedUpdate,
  type ScanHolding,
} from '@/lib/scan-rules'
import type { EosLocation } from '@/lib/holdings'

describe('normalizeGtin', () => {
  it('EAN-13 válido vira 14 dígitos', () => {
    expect(normalizeGtin('4006381333931')).toBe('04006381333931')
  })
  it('UPC-A e EAN-8 completam com zeros', () => {
    expect(normalizeGtin('036000291452')).toBe('00036000291452')
    expect(normalizeGtin('96385074')).toBe('00000096385074')
  })
  it('GTIN-14 fica como está', () => {
    expect(normalizeGtin('00036000291452')).toBe('00036000291452')
  })
  it('retira espaço e hífen', () => {
    expect(normalizeGtin(' 4006381-333931 ')).toBe('04006381333931')
  })
  it('dígito verificador errado → null (S3)', () => {
    expect(normalizeGtin('4006381333932')).toBeNull()
    expect(normalizeGtin('036000291453')).toBeNull()
  })
  it('tamanho, letras, só zeros e não-texto → null', () => {
    expect(normalizeGtin('12345')).toBeNull()
    expect(normalizeGtin('40063813339311')).toBeNull() // 14 com verificador errado
    expect(normalizeGtin('400638133393A')).toBeNull()
    expect(normalizeGtin('00000000')).toBeNull()
    expect(normalizeGtin('')).toBeNull()
    expect(normalizeGtin(12345678 as unknown)).toBeNull()
  })
  it('UPC-E é expandido para UPC-A: a mesma lata nos dois formatos é o mesmo código', () => {
    // 0425261 4 (UPC-E) = 04210000526 4 (UPC-A)
    expect(normalizeGtin('04252614', 'UPC_E')).toBe(normalizeGtin('042100005264'))
    expect(normalizeGtin('04252614', 'UPC_E')).toBe('00042100005264')
  })
  it('UPC-E: as quatro formas de expansão', () => {
    // último dígito 0–2, 3, 4 e 5–9
    expect(normalizeGtin('01234505', 'UPC_E')).toBe('00012000003455')
    expect(normalizeGtin('01234531', 'UPC_E')).toBe('00012300000451')
    expect(normalizeGtin('01234543', 'UPC_E')).toBe('00012340000053')
    expect(normalizeGtin('01234589', 'UPC_E')).toBe('00012345000089')
  })
  it('UPC_E com o código já expandido (14 dígitos) não expande de novo (Codex P2, PR #53)', () => {
    expect(normalizeGtin('00042100005264', 'UPC_E')).toBe('00042100005264')
    expect(normalizeGtin('042100005264', 'UPC_E')).toBe('00042100005264')
  })
  it('UPC-E inválido (sistema 2, verificador errado) → null; 8 dígitos sem format é EAN-8', () => {
    expect(normalizeGtin('24252614', 'UPC_E')).toBeNull()
    expect(normalizeGtin('04252615', 'UPC_E')).toBeNull()
    expect(normalizeGtin('04252614')).toBeNull() // como EAN-8, o verificador não fecha
  })
})

describe('resolveOrder', () => {
  const code = '07891000100103'
  it('escolha da casa vem primeiro', () => {
    expect(resolveOrder({ code, household: { root_key: 'comida' }, shared: { root_key: 'x' }, online: true })).toEqual({ kind: 'HOUSEHOLD' })
  })
  it('depois a memória do EOS, mesmo sem rede (S7)', () => {
    expect(resolveOrder({ code, household: null, shared: { root_key: 'comida' }, online: false })).toEqual({ kind: 'SHARED' })
  })
  it('código novo sem rede → OFFLINE (S8)', () => {
    expect(resolveOrder({ code, household: null, shared: null, online: false })).toEqual({ kind: 'OFFLINE' })
  })
  it('código novo com rede: OFF → UPCitemdb (sem openFDA quando não é remédio)', () => {
    expect(resolveOrder({ code, household: null, shared: null, online: true })).toEqual({ kind: 'LOOKUP', banks: ['OFF', 'UPCITEMDB'] })
  })
  it('remédio dos EUA (UPC-A sistema 3): OFF → openFDA → UPCitemdb', () => {
    const drug = normalizeGtin('300450449054') as string
    expect(isUsDrugCode(drug)).toBe(true)
    expect(resolveOrder({ code: drug, household: null, shared: null, online: true })).toEqual({ kind: 'LOOKUP', banks: ['OFF', 'OPENFDA', 'UPCITEMDB'] })
  })
  it('EAN-13 começando com 3 (França) não é remédio dos EUA', () => {
    expect(isUsDrugCode('03000000000000')).toBe(false)
  })
})

describe('readyToSave', () => {
  it('sem raiz não grava', () => {
    expect(readyToSave({ root: null, source: 'CURATOR', isMedicine: false, confidence: 0.99 })).toEqual({ ready: false, reason: 'NO_ROOT' })
    expect(readyToSave({ root: '  ', source: 'PERSON', isMedicine: false })).toEqual({ ready: false, reason: 'NO_ROOT' })
  })
  it('curador: 0,85 grava, 0,84 pergunta, sem confiança pergunta', () => {
    expect(readyToSave({ root: 'comida', source: 'CURATOR', isMedicine: false, confidence: 0.85 })).toEqual({ ready: true })
    expect(readyToSave({ root: 'comida', source: 'CURATOR', isMedicine: false, confidence: 0.84 })).toEqual({ ready: false, reason: 'LOW_CONFIDENCE' })
    expect(readyToSave({ root: 'comida', source: 'CURATOR', isMedicine: false, confidence: null })).toEqual({ ready: false, reason: 'LOW_CONFIDENCE' })
    expect(readyToSave({ root: 'comida', source: 'CURATOR', isMedicine: false, confidence: Number.NaN })).toEqual({ ready: false, reason: 'LOW_CONFIDENCE' })
  })
  it('remédio com 0,99 pergunta (S5), do curador e da memória do EOS', () => {
    expect(readyToSave({ root: 'remedios-reserva', source: 'CURATOR', isMedicine: true, confidence: 0.99 })).toEqual({ ready: false, reason: 'MEDICINE' })
    expect(readyToSave({ root: 'remedios-reserva', source: 'SHARED', isMedicine: true, confidence: 0.99, confirmations: 5 })).toEqual({ ready: false, reason: 'MEDICINE' })
    expect(readyToSave({ root: 'remedios-reserva', source: 'PERSON', isMedicine: true })).toEqual({ ready: false, reason: 'MEDICINE' })
  })
  it('remédio já confirmado por esta casa entra pronto', () => {
    expect(readyToSave({ root: 'remedios-reserva', source: 'HOUSEHOLD', isMedicine: true })).toEqual({ ready: true })
  })
  it('escolha da casa e da pessoa entram prontas', () => {
    expect(readyToSave({ root: 'comida', source: 'HOUSEHOLD', isMedicine: false, confidence: 0.1 })).toEqual({ ready: true })
    expect(readyToSave({ root: 'lanterna', source: 'PERSON', isMedicine: false })).toEqual({ ready: true })
  })
  it('memória do EOS: confiança alta ou 1 casa confirmada; senão pergunta', () => {
    expect(readyToSave({ root: 'comida', source: 'SHARED', isMedicine: false, confidence: 0.9, confirmations: 0 })).toEqual({ ready: true })
    expect(readyToSave({ root: 'comida', source: 'SHARED', isMedicine: false, confidence: 0.6, confirmations: 1 })).toEqual({ ready: true })
    expect(readyToSave({ root: 'comida', source: 'SHARED', isMedicine: false, confidence: 0.6, confirmations: 0 })).toEqual({ ready: false, reason: 'LOW_CONFIDENCE' })
  })
})

describe('entryQuantity', () => {
  it('comida: peso da embalagem × quantidade, com o tipo', () => {
    expect(entryQuantity({ root: 'comida', packageQty: 1, packageUnit: 'kg', foodType: 'feijao' }, 3))
      .toEqual({ ok: true, quantity: 3, unit: 'kg', foodType: 'feijao' })
    expect(entryQuantity({ root: 'comida', packageQty: 500, packageUnit: 'gramas', foodType: 'arroz' }, 2))
      .toEqual({ ok: true, quantity: 1000, unit: 'g', foodType: 'arroz' })
    expect(entryQuantity({ root: 'comida', packageQty: 15.5, packageUnit: 'OZ', foodType: 'enlatado' }, 2))
      .toEqual({ ok: true, quantity: 31, unit: 'oz', foodType: 'enlatado' })
  })
  it('comida: tipo fora da lista vira null', () => {
    expect(entryQuantity({ root: 'comida', packageQty: 1, packageUnit: 'lb', foodType: 'pizza' }, 1))
      .toEqual({ ok: true, quantity: 1, unit: 'lb', foodType: null })
  })
  it('comida sem peso, ou em litros, pede o peso (S16)', () => {
    expect(entryQuantity({ root: 'comida', packageQty: null, packageUnit: 'kg' }, 1)).toEqual({ ok: false, needs: 'mass' })
    expect(entryQuantity({ root: 'comida', packageQty: 1, packageUnit: null }, 1)).toEqual({ ok: false, needs: 'mass' })
    expect(entryQuantity({ root: 'comida', packageQty: 1, packageUnit: 'L' }, 1)).toEqual({ ok: false, needs: 'mass' })
    expect(entryQuantity({ root: 'comida', packageQty: 0, packageUnit: 'kg' }, 1)).toEqual({ ok: false, needs: 'mass' })
  })
  it('água: volume × quantidade; ml e fl oz viram litros', () => {
    expect(entryQuantity({ root: 'agua', packageQty: 1, packageUnit: 'gal' }, 4)).toEqual({ ok: true, quantity: 4, unit: 'gal', foodType: null })
    expect(entryQuantity({ root: 'agua', packageQty: 500, packageUnit: 'mL' }, 6)).toEqual({ ok: true, quantity: 3, unit: 'L', foodType: null })
    expect(entryQuantity({ root: 'agua', packageQty: 16.9, packageUnit: 'fl oz' }, 24)).toEqual({ ok: true, quantity: 11.995, unit: 'L', foodType: null })
    expect(entryQuantity({ root: 'combustivel', packageQty: 5, packageUnit: 'litros' }, 1)).toEqual({ ok: true, quantity: 5, unit: 'L', foodType: null })
  })
  it('água sem volume pede o volume', () => {
    expect(entryQuantity({ root: 'agua', packageQty: null, packageUnit: null }, 1)).toEqual({ ok: false, needs: 'volume' })
    expect(entryQuantity({ root: 'agua', packageQty: 1, packageUnit: 'kg' }, 1)).toEqual({ ok: false, needs: 'volume' })
  })
  it('dinheiro não se escaneia', () => {
    expect(entryQuantity({ root: 'dinheiro', packageQty: 20, packageUnit: 'USD' }, 1)).toEqual({ ok: false, needs: 'money' })
  })
  it('os demais: unidades; pacote com N unidades conta N × quantidade', () => {
    expect(entryQuantity({ root: 'lanterna', packageQty: null, packageUnit: null }, 2)).toEqual({ ok: true, quantity: 2, unit: 'un', foodType: null })
    expect(entryQuantity({ root: 'pilhas', packageQty: 4, packageUnit: 'un' }, 3)).toEqual({ ok: true, quantity: 12, unit: 'un', foodType: null })
    expect(entryQuantity({ root: 'pilhas', packageQty: 4, packageUnit: 'ct' }, 1)).toEqual({ ok: true, quantity: 4, unit: 'un', foodType: null })
    expect(entryQuantity({ root: 'custom:corda', packageQty: 50, packageUnit: 'm' }, 1)).toEqual({ ok: true, quantity: 1, unit: 'un', foodType: null })
  })
  it('quantidade inválida', () => {
    for (const q of [0, -1, 1.5, Number.NaN]) {
      expect(entryQuantity({ root: 'lanterna', packageQty: null, packageUnit: null }, q)).toEqual({ ok: false, needs: 'quantity' })
    }
  })
})

/* ── Estoque de teste ──────────────────────────────────────────────────── */

const loc = (id: string, parentId: string | null): EosLocation => ({ id, parentId, name: id, kind: 'CUSTOM', isDefault: false })
const LOCS: EosLocation[] = [loc('casa', null), loc('despensa', 'casa'), loc('carro', null), loc('mochila', null)]
const FEIJAO = '07891000100103'
const h = (id: string, p: Partial<ScanHolding>): ScanHolding => ({
  id, profileId: 'paulo', locationId: 'casa', resourceKey: 'comida', barcode: null, quantity: 1, unit: 'kg', foodType: null, ...p,
})

describe('entryTarget', () => {
  const items = [
    h('a', { barcode: FEIJAO, locationId: 'casa', profileId: 'paulo' }),
    h('b', { barcode: FEIJAO, locationId: 'despensa', profileId: 'paulo' }),
    h('c', { barcode: FEIJAO, locationId: 'casa', profileId: 'daniela' }),
    h('d', { barcode: null, locationId: 'casa', profileId: 'paulo' }),
  ]
  it('soma no item do mesmo código, mesmo lugar exato, mesma conta', () => {
    expect(entryTarget(items, FEIJAO, 'casa', 'paulo')?.id).toBe('a')
    expect(entryTarget(items, FEIJAO, 'despensa', 'paulo')?.id).toBe('b')
    expect(entryTarget(items, FEIJAO, 'casa', 'daniela')?.id).toBe('c')
  })
  it('outro lugar, outra conta ou sem código → cria novo', () => {
    expect(entryTarget(items, FEIJAO, 'carro', 'paulo')).toBeNull()
    expect(entryTarget(items, FEIJAO, 'despensa', 'daniela')).toBeNull()
    expect(entryTarget(items, null, 'casa', 'paulo')).toBeNull()
  })
})

describe('exitTarget', () => {
  const base = { locations: LOCS, root: 'comida', locationId: 'casa', profileId: 'paulo' }

  it('um item com o código no lugar (inclui a despensa dentro da Casa)', () => {
    const r = exitTarget({ ...base, holdings: [h('a', { barcode: FEIJAO, locationId: 'despensa' })], code: FEIJAO })
    expect(r).toMatchObject({ kind: 'ITEM', elsewhere: false, holding: { id: 'a' } })
  })
  it('prefere o que tem quantidade; depois o da própria conta', () => {
    const items = [
      h('zero', { barcode: FEIJAO, quantity: 0 }),
      h('dani', { barcode: FEIJAO, profileId: 'daniela', quantity: 2 }),
      h('meu', { barcode: FEIJAO, quantity: 1 }),
    ]
    expect(exitTarget({ ...base, holdings: items, code: FEIJAO })).toMatchObject({ kind: 'ITEM', holding: { id: 'meu' } })
    expect(exitTarget({ ...base, holdings: items.slice(0, 2), code: FEIJAO })).toMatchObject({ kind: 'ITEM', holding: { id: 'dani' } })
  })
  it('dois de outras contas no lugar → pergunta', () => {
    const items = [h('d1', { barcode: FEIJAO, profileId: 'daniela' }), h('p1', { barcode: FEIJAO, profileId: 'paola' })]
    const r = exitTarget({ ...base, holdings: items, code: FEIJAO })
    expect(r.kind).toBe('ASK')
    expect(r.kind === 'ASK' && r.options.map(o => o.id)).toEqual(['d1', 'p1'])
  })
  it('todos zerados no lugar: ainda é deles que sai (zera e avisa depois)', () => {
    const r = exitTarget({ ...base, holdings: [h('z', { barcode: FEIJAO, quantity: 0 })], code: FEIJAO })
    expect(r).toMatchObject({ kind: 'ITEM', holding: { id: 'z' } })
  })
  it('nenhum no lugar → casa toda: um só sai dele com elsewhere', () => {
    const r = exitTarget({ ...base, holdings: [h('car', { barcode: FEIJAO, locationId: 'carro' })], code: FEIJAO })
    expect(r).toMatchObject({ kind: 'ITEM', elsewhere: true, holding: { id: 'car' } })
  })
  it('nenhum no lugar, vários na casa → "De onde saiu?"', () => {
    const items = [
      h('car', { barcode: FEIJAO, locationId: 'carro', profileId: 'daniela' }),
      h('moc', { barcode: FEIJAO, locationId: 'mochila', profileId: 'paola' }),
    ]
    expect(exitTarget({ ...base, holdings: items, code: FEIJAO }).kind).toBe('ASK')
  })
  it('nenhum com o código → mesma raiz e tipo, sempre confirmando, os do lugar primeiro', () => {
    const items = [
      h('arroz', { foodType: 'arroz' }),
      h('fcar', { foodType: 'feijao', locationId: 'carro' }),
      h('fcasa', { foodType: 'feijao', locationId: 'casa' }),
    ]
    const r = exitTarget({ ...base, holdings: items, code: FEIJAO, foodType: 'feijao' })
    expect(r.kind).toBe('CONFIRM_ROOT')
    expect(r.kind === 'CONFIRM_ROOT' && r.options.map(o => o.id)).toEqual(['fcasa', 'fcar'])
  })
  it('mesmo com um só da raiz, confirma', () => {
    const r = exitTarget({ ...base, holdings: [h('f', { foodType: 'feijao' })], code: FEIJAO, foodType: 'feijao' })
    expect(r.kind).toBe('CONFIRM_ROOT')
  })
  it('tipo sem igual na casa: oferece toda a raiz', () => {
    const r = exitTarget({ ...base, holdings: [h('arroz', { foodType: 'arroz' })], code: FEIJAO, foodType: 'feijao' })
    expect(r.kind === 'CONFIRM_ROOT' && r.options.map(o => o.id)).toEqual(['arroz'])
  })
  it('nada na casa (S9)', () => {
    expect(exitTarget({ ...base, holdings: [h('l', { resourceKey: 'lanterna' })], code: FEIJAO })).toEqual({ kind: 'NONE' })
  })
  it('produto sem código: tipo diferente no lugar nunca sai direto (Codex P2)', () => {
    const r = exitTarget({ ...base, holdings: [h('arroz', { foodType: 'arroz' })], code: null, foodType: 'feijao' })
    expect(r.kind).toBe('CONFIRM_ROOT')
    expect(r.kind === 'CONFIRM_ROOT' && r.options.map(o => o.id)).toEqual(['arroz'])
  })
  it('produto sem código: um da raiz no lugar sai direto; vários perguntam; fora do lugar confirma', () => {
    const one = [h('f', { foodType: 'feijao' }), h('fc', { foodType: 'feijao', locationId: 'carro' })]
    expect(exitTarget({ ...base, holdings: one, code: null, foodType: 'feijao' })).toMatchObject({ kind: 'ITEM', holding: { id: 'f' }, elsewhere: false })
    const two = [h('f1', { foodType: 'feijao', profileId: 'daniela' }), h('f2', { foodType: 'feijao', profileId: 'paola' })]
    expect(exitTarget({ ...base, holdings: two, code: null, foodType: 'feijao' }).kind).toBe('ASK')
    const away = [h('fc', { foodType: 'feijao', locationId: 'carro' })]
    expect(exitTarget({ ...base, holdings: away, code: null, foodType: 'feijao' }).kind).toBe('CONFIRM_ROOT')
  })
})

describe('applyExit / applyEntry', () => {
  it('tira na unidade do item, convertendo peso', () => {
    expect(applyExit({ quantity: 3, unit: 'kg', resourceKey: 'comida' }, { quantity: 500, unit: 'g' }))
      .toEqual({ quantity: 2.5, removed: 0.5, short: 0 })
    expect(applyExit({ quantity: 2, unit: 'gal', resourceKey: 'agua' }, { quantity: 3.785411784, unit: 'L' }))
      .toEqual({ quantity: 1, removed: 1, short: 0 })
  })
  it('nunca negativo: zera e diz quanto faltou (S10)', () => {
    expect(applyExit({ quantity: 2, unit: 'un', resourceKey: 'pilhas' }, { quantity: 3, unit: 'un' }))
      .toEqual({ quantity: 0, removed: 2, short: 1 })
    expect(applyExit({ quantity: 0, unit: 'kg', resourceKey: 'comida' }, { quantity: 1, unit: 'kg' }))
      .toEqual({ quantity: 0, removed: 0, short: 1 })
  })
  it('unidade nula conta como a da raiz', () => {
    expect(applyExit({ quantity: 4, unit: null, resourceKey: 'lanterna' }, { quantity: 1, unit: 'un' }))
      .toEqual({ quantity: 3, removed: 1, short: 0 })
    expect(applyExit({ quantity: 4, unit: null, resourceKey: 'comida' }, { quantity: 1000, unit: 'g' }))
      .toEqual({ quantity: 0, removed: 4, short: 996 }) // nula = g, a 1ª unidade da comida
  })
  it('medidas que não se convertem → null', () => {
    expect(applyExit({ quantity: 3, unit: 'kg', resourceKey: 'comida' }, { quantity: 1, unit: 'L' })).toBeNull()
    expect(applyEntry({ quantity: 3, unit: 'un', resourceKey: 'lanterna' }, { quantity: 1, unit: 'kg' })).toBeNull()
  })
  it('entrada soma na unidade do item', () => {
    expect(applyEntry({ quantity: 1, unit: 'kg', resourceKey: 'comida' }, { quantity: 500, unit: 'g' })).toBe(1.5)
    expect(applyEntry({ quantity: 1, unit: 'L', resourceKey: 'agua' }, { quantity: 1, unit: 'gal' })).toBe(4.785)
  })
})

describe('sharedUpdate', () => {
  const entry = { root_key: 'comida', food_type: 'feijao', confirmations: 0 }
  const c = (household_key: string, root_key: string, food_type: string | null = null) => ({ household_key, root_key, food_type })

  it('confirmações = casas que escolheram a raiz da entrada', () => {
    expect(sharedUpdate(entry, [c('h1', 'comida', 'feijao'), c('h2', 'comida', 'feijao')]))
      .toEqual({ root_key: 'comida', food_type: 'feijao', confirmations: 2, changed: false })
  })
  it('uma casa corrigindo não muda a memória de todos (S11)', () => {
    expect(sharedUpdate(entry, [c('h1', 'comida', 'arroz')]))
      .toEqual({ root_key: 'comida', food_type: 'feijao', confirmations: 0, changed: false })
  })
  it('duas casas corrigindo igual mudam', () => {
    expect(sharedUpdate(entry, [c('h1', 'comida', 'arroz'), c('h2', 'comida', 'arroz')]))
      .toEqual({ root_key: 'comida', food_type: 'arroz', confirmations: 2, changed: true })
  })
  it('a mesma casa duas vezes conta uma', () => {
    expect(sharedUpdate(entry, [c('h1', 'comida', 'arroz'), c('h1', 'comida', 'arroz')]).changed).toBe(false)
  })
  it('a desafiante precisa de mais casas do que a atual', () => {
    const choices = [c('h1', 'comida', 'feijao'), c('h2', 'comida', 'feijao'), c('h3', 'comida', 'arroz'), c('h4', 'comida', 'arroz')]
    expect(sharedUpdate(entry, choices)).toEqual({ root_key: 'comida', food_type: 'feijao', confirmations: 2, changed: false })
    expect(sharedUpdate(entry, [...choices, c('h5', 'comida', 'arroz')]))
      .toEqual({ root_key: 'comida', food_type: 'arroz', confirmations: 3, changed: true })
  })
  it('empate entre duas desafiantes não muda', () => {
    const choices = [c('h1', 'comida', 'arroz'), c('h2', 'comida', 'arroz'), c('h3', 'comida', 'macarrao'), c('h4', 'comida', 'macarrao')]
    expect(sharedUpdate(entry, choices).changed).toBe(false)
  })
  it('raiz diferente (não só o tipo) também muda com 2 casas', () => {
    const e = { root_key: 'custom:feijao-enlatado', food_type: null, confirmations: 0 }
    expect(sharedUpdate(e, [c('h1', 'comida', 'enlatado'), c('h2', 'comida', 'enlatado')]))
      .toEqual({ root_key: 'comida', food_type: 'enlatado', confirmations: 2, changed: true })
  })
})
