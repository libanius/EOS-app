/** STOCK-ROOT-001 / ROOT-T06 — a lista do scanner no aparelho (§4.8 v1.5). */

import {
  addRead, applyCommit, applyResolve, cacheGet, cachePut, chooseRoot, commitRequest, DEVICE_CACHE_MAX,
  exitPreview, lineReady, markLoading, parseDeviceCache, printedCode, removeLine, setAmount, setFoodType, setHolding, setQty, setSize,
  type CartLine, type DeviceCache,
} from '@/lib/scan-cart'
import type { ScanResolveBody } from '@/lib/scan-service'
import type { ApiHouse, ApiItem } from '@/lib/stock-view'

const FEIJAO = '7891000100103'
const FEIJAO14 = '07891000100103'
const PILHAS = '4006381333931'
const PILHAS14 = '04006381333931'

const body = (over: Partial<ScanResolveBody> = {}): ScanResolveBody => ({
  status: 'READY', code: FEIJAO14,
  product: { name: 'Feijão Camil 1 kg', brand: 'Camil', generic_name: 'feijão', package: { qty: 1, unit: 'kg' }, image_url: null, image_credit: null, is_medicine: false },
  root: { key: 'comida', pt: 'Comida não perecível', en: 'Non-perishable food' }, food_type: 'feijao', source: 'SHARED', options: [], ...over,
})

function readOne(code = FEIJAO, b: ScanResolveBody = body()): CartLine[] {
  const r = addRead([], code, null, 0)
  return applyResolve(r.lines, r.code as string, { http: 200, body: b })
}

describe('addRead', () => {
  it('código inválido não entra (S3)', () => {
    expect(addRead([], '7891000100104', null, 0)).toMatchObject({ outcome: 'INVALID', code: null, lines: [] })
  })
  it('novo entra no topo, consultando', () => {
    const a = addRead([], FEIJAO, null, 0)
    const b = addRead(a.lines, PILHAS, null, 5000)
    expect(b.outcome).toBe('NEW')
    expect(b.lines.map(l => [l.code, l.status, l.qty])).toEqual([[PILHAS14, 'LOADING', 1], [FEIJAO14, 'LOADING', 1]])
  })
  it('mesma leitura em menos de 2 s não conta; depois soma 1 (S2)', () => {
    const a = addRead([], FEIJAO, null, 0)
    expect(addRead(a.lines, FEIJAO, null, 1999).outcome).toBe('IGNORED')
    const b = addRead(a.lines, FEIJAO, null, 2000)
    expect(b.outcome).toBe('MORE')
    expect(b.lines[0].qty).toBe(2)
  })
  it('UPC-E e UPC-A do mesmo produto são a mesma linha', () => {
    const a = addRead([], '04252614', 'UPC_E', 0)
    const b = addRead(a.lines, '042100005264', 'UPC_A', 3000)
    expect(b.outcome).toBe('MORE')
    expect(b.lines).toHaveLength(1)
  })
  it('no máximo 99', () => {
    let lines = addRead([], FEIJAO, null, 0).lines
    for (let i = 1; i <= 120; i++) lines = addRead(lines, FEIJAO, null, i * 3000).lines
    expect(lines[0].qty).toBe(99)
  })
})

describe('printedCode', () => {
  it('como vem na embalagem', () => {
    expect(printedCode('07891000100103')).toBe('7891000100103')
    expect(printedCode('00036000291452')).toBe('036000291452')
    expect(printedCode('00000096385074')).toBe('96385074')
    expect(printedCode('10049000006343')).toBe('10049000006343')
  })
})

describe('applyResolve', () => {
  it('READY guarda produto, raiz e tipo', () => {
    expect(readOne()[0]).toMatchObject({ status: 'READY', root: 'comida', foodType: 'feijao', confirmed: false })
  })
  it('CONFIRM, ASK_NAME, sem rede, 503, 429 e erro', () => {
    const lines = addRead([], FEIJAO, null, 0).lines
    expect(applyResolve(lines, FEIJAO14, { http: 200, body: body({ status: 'CONFIRM', reason: 'MEDICINE' }) })[0].status).toBe('CONFIRM')
    expect(applyResolve(lines, FEIJAO14, { http: 200, body: { ...body(), status: 'ASK_NAME', root: null, product: null } })[0].status).toBe('ASK_NAME')
    expect(applyResolve(lines, FEIJAO14, { offline: true })[0].status).toBe('PENDING')
    expect(applyResolve(lines, FEIJAO14, { http: 503, body: { status: 'PENDING' } })[0].status).toBe('PENDING')
    expect(applyResolve(lines, FEIJAO14, { http: 429, body: {} })[0]).toMatchObject({ status: 'ERROR', error: 'LIMITED' })
    expect(applyResolve(lines, FEIJAO14, { http: 500, body: {} })[0]).toMatchObject({ status: 'ERROR', error: 'FAILED' })
  })
  it('a escolha da pessoa vale mais que uma resposta nova', () => {
    let lines = readOne()
    lines = chooseRoot(lines, FEIJAO14, { key: 'comida', pt: 'Comida', en: 'Food' }, 'arroz')
    lines = applyResolve(lines, FEIJAO14, { http: 200, body: body() })
    expect(lines[0]).toMatchObject({ foodType: 'arroz', confirmed: true })
  })
})

describe('toques', () => {
  it('trocar a raiz confirma; tipo só na comida', () => {
    const l = chooseRoot(readOne(), FEIJAO14, { key: 'lanterna', pt: 'Lanterna', en: 'Flashlight' }, 'feijao')[0]
    expect(l).toMatchObject({ root: 'lanterna', foodType: null, confirmed: true })
    expect(setFoodType(readOne(), FEIJAO14, 'arroz')[0]).toMatchObject({ foodType: 'arroz', confirmed: true })
  })
  it('quantidade entre 1 e 99; remover', () => {
    expect(setQty(readOne(), FEIJAO14, 0)[0].qty).toBe(1)
    expect(setQty(readOne(), FEIJAO14, 150)[0].qty).toBe(99)
    expect(setQty(readOne(), FEIJAO14, 3.6)[0].qty).toBe(4)
    expect(removeLine(readOne(), FEIJAO14)).toEqual([])
  })
  it('tentar de novo volta a consultar', () => {
    const l = applyResolve(addRead([], FEIJAO, null, 0).lines, FEIJAO14, { http: 429, body: {} })
    expect(markLoading(l, FEIJAO14)[0]).toMatchObject({ status: 'LOADING', error: null })
  })
})

describe('lineReady', () => {
  it('pronta vai; confirme só depois de escolher; comida sem tipo não vai', () => {
    expect(lineReady(readOne()[0], 'in')).toBe(true)
    const med = readOne(FEIJAO, body({ status: 'CONFIRM', reason: 'MEDICINE', root: { key: 'remedios-reserva', pt: 'Remédios', en: 'Meds' }, food_type: null }))
    expect(lineReady(med[0], 'in')).toBe(false)
    expect(lineReady(chooseRoot(med, FEIJAO14, { key: 'remedios-reserva', pt: 'R', en: 'R' }, null)[0], 'in')).toBe(true)
    expect(lineReady(readOne(FEIJAO, body({ food_type: null }))[0], 'in')).toBe(false)
  })
  it('consultando, a classificar, qual o nome e erro não vão', () => {
    const lines = addRead([], FEIJAO, null, 0).lines
    expect(lineReady(lines[0], 'in')).toBe(false)
    expect(lineReady(applyResolve(lines, FEIJAO14, { offline: true })[0], 'in')).toBe(false)
  })
  it('o que o servidor pediu tem de estar respondido', () => {
    const base = readOne()[0]
    expect(lineReady({ ...base, server: { index: 0, reason: 'NEEDS_SIZE', needs: 'mass' } }, 'in')).toBe(false)
    expect(lineReady({ ...base, server: { index: 0, reason: 'NEEDS_SIZE', needs: 'mass' }, size: { qty: 1, unit: 'kg' } }, 'in')).toBe(true)
    expect(lineReady({ ...base, server: { index: 0, reason: 'ASK', options: [] } }, 'out')).toBe(false)
    expect(lineReady({ ...base, server: { index: 0, reason: 'ASK', options: [] }, holdingId: 'h' }, 'out')).toBe(true)
    expect(lineReady({ ...base, server: { index: 0, reason: 'NONE' } }, 'out')).toBe(false)
    expect(lineReady({ ...base, server: { index: 0, reason: 'NEEDS_AMOUNT' } }, 'out')).toBe(false)
  })
  it('na Saída, a prévia decide: pergunta precisa de resposta; nada não vai', () => {
    const l = readOne()[0]
    expect(lineReady(l, 'out', { kind: 'ASK', options: [] })).toBe(false)
    expect(lineReady({ ...l, holdingId: 'h' }, 'out', { kind: 'ASK', options: [] })).toBe(true)
    expect(lineReady(l, 'out', { kind: 'NONE' })).toBe(false)
  })
})

/* ── Saída ── */

const item = (id: string, over: Partial<ApiItem> = {}): ApiItem => ({
  id, profileId: 'paulo', locationId: 'casa', resourceKey: 'comida', label: id, kind: 'CONSUMABLE', quantity: 3, unit: 'kg',
  brand: null, model: null, notes: null, expiresOn: null, foodType: 'feijao', mealsOverride: null, provenance: 'MANUAL',
  meals: null, ownerName: '', createdByName: null, updatedByName: null, barcode: null, ...over,
})
const house = (items: ApiItem[]): ApiHouse => ({
  me: 'paulo', accounts: [{ id: 'paulo', name: 'Paulo', isMe: true }], homeRootIds: ['casa'],
  locations: [
    { id: 'casa', parentId: null, name: 'Casa', kind: 'HOME', isDefault: true, profileId: 'paulo', holdingId: null },
    { id: 'carro', parentId: null, name: 'Carro', kind: 'CUSTOM', isDefault: false, profileId: 'paulo', holdingId: null },
  ] as ApiHouse['locations'],
  items, totals: { waterLiters: 0, foodPersonDays: 0, itemsAtHome: 0 },
})

describe('exitPreview', () => {
  it('um item com o código: "fica X → Y"', () => {
    const p = exitPreview(house([item('f', { barcode: FEIJAO14 })]), readOne()[0], 'casa')
    expect(p).toEqual({ kind: 'ITEM', holdingId: 'f', label: 'f', locationId: 'casa', before: 3, after: 2, unit: 'kg' })
  })
  it('dois → De onde saiu?; nada → NONE; sem raiz → espera', () => {
    const two = house([item('a', { barcode: FEIJAO14, profileId: 'dani' }), item('b', { barcode: FEIJAO14, profileId: 'paola' })])
    expect(exitPreview(two, readOne()[0], 'casa').kind).toBe('ASK')
    expect(exitPreview(house([item('l', { resourceKey: 'lanterna', unit: 'un' })]), readOne()[0], 'casa')).toEqual({ kind: 'NONE' })
    expect(exitPreview(house([]), addRead([], FEIJAO, null, 0).lines[0], 'casa')).toEqual({ kind: 'WAIT' })
  })
  it('pela raiz pergunta; a resposta vira o item', () => {
    const h = house([item('f')])
    const l = readOne()[0]
    expect(exitPreview(h, l, 'casa')).toMatchObject({ kind: 'CONFIRM_ROOT', options: [{ holdingId: 'f', label: 'f' }] })
    expect(exitPreview(h, { ...l, holdingId: 'f' }, 'casa')).toMatchObject({ kind: 'ITEM', holdingId: 'f', after: 2 })
  })
  it('sem tamanho conhecido: depois fica em aberto até dizer quanto', () => {
    const l = readOne(FEIJAO, body({ product: { ...body().product!, package: null } }))[0]
    const h = house([item('f', { barcode: FEIJAO14 })])
    expect(exitPreview(h, l, 'casa')).toMatchObject({ kind: 'ITEM', after: null })
    expect(exitPreview(h, setAmount([l], FEIJAO14, { qty: 500, unit: 'g' })[0], 'casa')).toMatchObject({ after: 2.5 })
  })
})

/* ── Concluir ── */

describe('commitRequest / applyCommit', () => {
  it('só as prontas vão, com o índice de cada uma', () => {
    let lines = readOne()
    lines = addRead(lines, PILHAS, null, 5000).lines // ainda consultando
    const { body: b, sent } = commitRequest(lines, 'in', 'casa', l => lineReady(l, 'in'))
    expect(sent).toEqual([{ code: FEIJAO14, qty: 1 }])
    expect(b).toEqual({ mode: 'in', locationId: 'casa', lines: [{ code: FEIJAO14, root: 'comida', qty: 1, confirmed: false, food_type: 'feijao', name: 'Feijão Camil 1 kg', brand: 'Camil' }] })
  })
  it('Entrada leva o tamanho dito; Saída leva o item e a quantidade', () => {
    const l = setSize(readOne(), FEIJAO14, { qty: 2, unit: 'lb' })
    expect(commitRequest(l, 'in', 'casa', () => true).body.lines[0]).toMatchObject({ size: { qty: 2, unit: 'lb' } })
    const o = setAmount(setHolding(readOne(), FEIJAO14, 'h1'), FEIJAO14, { qty: 1, unit: 'kg' })
    const ob = commitRequest(o, 'out', 'casa', () => true).body.lines[0]
    expect(ob).toMatchObject({ holdingId: 'h1', amount: { qty: 1, unit: 'kg' } })
    expect(ob.name).toBeUndefined()
  })
  it('gravadas saem; pendentes ganham a pergunta; o que faltou vira aviso (S10)', () => {
    let lines = readOne()
    lines = applyResolve(addRead(lines, PILHAS, null, 5000).lines, PILHAS14, { http: 200, body: body({ code: PILHAS14, root: { key: 'pilhas', pt: 'Pilhas', en: 'Batteries' }, food_type: null, product: { ...body().product!, name: 'Pilhas AA' } }) })
    const sent = [{ code: PILHAS14, qty: 1 }, { code: FEIJAO14, qty: 1 }]
    const r = applyCommit(lines, sent, {
      written: [{ index: 0, action: 'REMOVED', holdingId: 'p', quantity: 0, unit: 'un', short: 2 }],
      pending: [{ index: 1, reason: 'NEEDS_SIZE', needs: 'mass' }],
    })
    expect(r.lines.map(l => l.code)).toEqual([FEIJAO14])
    expect(r.lines[0].server).toEqual({ index: 1, reason: 'NEEDS_SIZE', needs: 'mass' })
    expect(r.summary).toEqual({ written: 1, shorts: [{ name: 'Pilhas AA', short: 2, unit: 'un' }] })
  })
  it('leitura feita enquanto gravava fica na lista (Codex P2)', () => {
    // Enviou 1; durante a gravação a câmera leu mais 2 da mesma lata.
    const lines = setQty(readOne(), FEIJAO14, 3)
    const r = applyCommit(lines, [{ code: FEIJAO14, qty: 1 }], {
      written: [{ index: 0, action: 'CREATED', holdingId: 'h', quantity: 1, unit: 'kg' }], pending: [],
    })
    expect(r.lines).toHaveLength(1)
    expect(r.lines[0]).toMatchObject({ code: FEIJAO14, qty: 2, status: 'READY', server: null })
    expect(r.summary.written).toBe(1)
  })
  it('pergunta nova apaga a resposta velha', () => {
    const lines = setHolding(readOne(), FEIJAO14, 'velho')
    const r = applyCommit(lines, [{ code: FEIJAO14, qty: 1 }], { written: [], pending: [{ index: 0, reason: 'ASK', options: [] }] })
    expect(r.lines[0].holdingId).toBeNull()
    const c = applyCommit(chooseRoot(readOne(), FEIJAO14, { key: 'comida', pt: '', en: '' }, 'feijao'), [{ code: FEIJAO14, qty: 1 }], { written: [], pending: [{ index: 0, reason: 'NEEDS_CONFIRM' }] })
    expect(c.lines[0].confirmed).toBe(false)
  })
})

/* ── Memória do aparelho ── */

describe('cache do aparelho', () => {
  it('guarda só respostas com raiz', () => {
    let c: DeviceCache = {}
    c = cachePut(c, body(), 1)
    c = cachePut(c, { ...body({ code: PILHAS14 }), status: 'ASK_NAME', root: null }, 2)
    expect(Object.keys(c)).toEqual([FEIJAO14])
    expect(cacheGet(c, FEIJAO14)?.root?.key).toBe('comida')
    expect(cacheGet(c, PILHAS14)).toBeNull()
  })
  it('no máximo 300: o mais antigo sai', () => {
    let c: DeviceCache = {}
    for (let i = 0; i < DEVICE_CACHE_MAX + 5; i++) c = cachePut(c, body({ code: String(i).padStart(14, '0') }), i)
    expect(Object.keys(c)).toHaveLength(DEVICE_CACHE_MAX)
    expect(c['00000000000000']).toBeUndefined()
    expect(c[String(DEVICE_CACHE_MAX + 4).padStart(14, '0')]).toBeDefined()
  })
  it('lê o localStorage com desconfiança', () => {
    expect(parseDeviceCache(null)).toEqual({})
    expect(parseDeviceCache('lixo')).toEqual({})
    expect(parseDeviceCache('[]')).toEqual({})
    const good = { [FEIJAO14]: { at: 1, body: body() }, x: { at: 1, body: body() }, y: { at: 'a', body: body({ code: 'y' }) } }
    expect(Object.keys(parseDeviceCache(JSON.stringify(good)))).toEqual([FEIJAO14])
  })
})
