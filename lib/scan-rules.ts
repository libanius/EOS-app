/**
 * Regras do scanner de produtos (STOCK-ROOT-001 §4.4, v1.1, D-248).
 *
 * Funções puras: sem rede, sem banco, sem relógio. As rotas do scanner
 * (ROOT-T03, T05) e a folha (ROOT-T06) chamam estas regras; o que está aqui é
 * o que o spec promete, e os testes em `lib/__tests__/scan-rules.test.ts`
 * conferem cada linha do §4.4.
 */

import { catalogEntry, unitsFor } from './resource-catalog'
import { FOOD_TYPES, gramsOf, litersOf, type FoodType } from './inventory'
import { locationSubtree, type EosLocation } from './holdings'

/* ── normalizeGtin ─────────────────────────────────────────────────────── */

/** Dígito verificador GS1 (módulo 10) dos dígitos SEM o verificador. */
function gs1CheckDigit(body: string): number {
  let sum = 0
  // da direita para a esquerda: peso 3, 1, 3, 1…
  for (let i = body.length - 1, w = 3; i >= 0; i--, w = w === 3 ? 1 : 3) {
    sum += Number(body[i]) * w
  }
  return (10 - (sum % 10)) % 10
}

/** UPC-E (8 dígitos: sistema 0/1, 6 dígitos, verificador) → UPC-A (12). */
function upcEToUpcA(e: string): string | null {
  if (!/^[01]\d{7}$/.test(e)) return null
  const ns = e[0]
  const [d1, d2, d3, d4, d5, d6] = e.slice(1, 7).split('')
  const check = e[7]
  let body: string
  if (d6 === '0' || d6 === '1' || d6 === '2') body = `${d1}${d2}${d6}0000${d3}${d4}${d5}`
  else if (d6 === '3') body = `${d1}${d2}${d3}00000${d4}${d5}`
  else if (d6 === '4') body = `${d1}${d2}${d3}${d4}00000${d5}`
  else body = `${d1}${d2}${d3}${d4}${d5}0000${d6}`
  return `${ns}${body}${check}`
}

/**
 * O código lido, em 14 dígitos (GTIN-14), ou `null` se não é um código de
 * produto válido. `format` é o que o leitor informa; só `UPC_E` muda algo.
 */
export function normalizeGtin(raw: unknown, format?: string | null): string | null {
  if (typeof raw !== 'string') return null
  let digits = raw.replace(/[\s-]/g, '')
  if (!/^\d+$/.test(digits)) return null
  // UPC_E só vale para os 8 dígitos impressos; com outro tamanho o código já veio expandido.
  if (format === 'UPC_E' && digits.length === 8) {
    const a = upcEToUpcA(digits)
    if (!a) return null
    digits = a
  }
  if (![8, 12, 13, 14].includes(digits.length)) return null
  if (/^0+$/.test(digits)) return null
  const body = digits.slice(0, -1)
  if (gs1CheckDigit(body) !== Number(digits[digits.length - 1])) return null
  return digits.padStart(14, '0')
}

/* ── resolveOrder ──────────────────────────────────────────────────────── */

export type Bank = 'OFF' | 'OPENFDA' | 'UPCITEMDB'

export type ResolveStep =
  | { kind: 'HOUSEHOLD' }
  | { kind: 'SHARED' }
  | { kind: 'LOOKUP'; banks: Bank[] }
  | { kind: 'OFFLINE' }

/** Remédio dos EUA com NDC: UPC-A com sistema 3 → GTIN-14 começando com 003. */
export function isUsDrugCode(code: string): boolean {
  return /^003\d{11}$/.test(code)
}

/** O próximo passo da cadeia §3.6. Depois de LOOKUP vem sempre o curador. */
export function resolveOrder(input: {
  code: string
  household: unknown | null
  shared: unknown | null
  online: boolean
}): ResolveStep {
  if (input.household) return { kind: 'HOUSEHOLD' }
  if (input.shared) return { kind: 'SHARED' }
  if (!input.online) return { kind: 'OFFLINE' }
  const banks: Bank[] = ['OFF']
  if (isUsDrugCode(input.code)) banks.push('OPENFDA')
  banks.push('UPCITEMDB')
  return { kind: 'LOOKUP', banks }
}

/* ── readyToSave ───────────────────────────────────────────────────────── */

export const CONFIDENCE_READY = 0.85

export type ResultSource = 'HOUSEHOLD' | 'PERSON' | 'SHARED' | 'CURATOR'

export type ReadyCheck = { ready: true } | { ready: false; reason: 'NO_ROOT' | 'MEDICINE' | 'LOW_CONFIDENCE' }

/** §3.7 + §3.8: confiança e remédio decidem se a linha entra pronta. */
export function readyToSave(result: {
  root: string | null
  source: ResultSource
  isMedicine: boolean
  confidence?: number | null
  confirmations?: number | null
}): ReadyCheck {
  if (!result.root || !result.root.trim()) return { ready: false, reason: 'NO_ROOT' }
  if (result.isMedicine) {
    return result.source === 'HOUSEHOLD' ? { ready: true } : { ready: false, reason: 'MEDICINE' }
  }
  if (result.source === 'HOUSEHOLD' || result.source === 'PERSON') return { ready: true }
  const c = typeof result.confidence === 'number' && Number.isFinite(result.confidence) ? result.confidence : -1
  if (c >= CONFIDENCE_READY) return { ready: true }
  if (result.source === 'SHARED' && (result.confirmations ?? 0) >= 1) return { ready: true }
  return { ready: false, reason: 'LOW_CONFIDENCE' }
}

/* ── Unidades ──────────────────────────────────────────────────────────── */

const MASS_SYN: Record<string, string> = {
  g: 'g', gr: 'g', grama: 'g', gramas: 'g', gram: 'g', grams: 'g',
  kg: 'kg', quilo: 'kg', quilos: 'kg', kilo: 'kg', kilos: 'kg', kilograma: 'kg', kilogramas: 'kg', kilogram: 'kg', kilograms: 'kg',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb', libra: 'lb', libras: 'lb',
  oz: 'oz', ounce: 'oz', ounces: 'oz', onca: 'oz', oncas: 'oz',
}

/** Volume → [unidade do Estoque, fator]. ml/cl/fl oz viram litros. */
const VOLUME_SYN: Record<string, [string, number]> = {
  l: ['L', 1], lt: ['L', 1], litro: ['L', 1], litros: ['L', 1], liter: ['L', 1], liters: ['L', 1], litre: ['L', 1], litres: ['L', 1],
  ml: ['L', 0.001], mililitro: ['L', 0.001], mililitros: ['L', 0.001], milliliter: ['L', 0.001], milliliters: ['L', 0.001],
  cl: ['L', 0.01],
  floz: ['L', 0.0295735295625],
  gal: ['gal', 1], galao: ['gal', 1], galoes: ['gal', 1], gallon: ['gal', 1], gallons: ['gal', 1],
}

const COUNT_SYN = new Set(['un', 'unid', 'unidade', 'unidades', 'unit', 'units', 'pc', 'pcs', 'ct', 'count', 'peca', 'pecas'])

function unitToken(u: string | null | undefined): string {
  return (u ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[\s.]/g, '')
}

const round3 = (n: number) => Math.round(n * 1000) / 1000

/* ── entryQuantity ─────────────────────────────────────────────────────── */

export type ScanProduct = {
  root: string
  packageQty: number | null
  packageUnit: string | null
  foodType?: string | null
}

export type EntryQuantity =
  | { ok: true; quantity: number; unit: string; foodType: FoodType | null }
  | { ok: false; needs: 'quantity' | 'mass' | 'volume' | 'money' }

/** §3.4: quanto entra no Estoque por `qty` embalagens lidas. */
export function entryQuantity(product: ScanProduct, qty: number): EntryQuantity {
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, needs: 'quantity' }
  const measure = catalogEntry(product.root)?.measure ?? 'count'
  const size = typeof product.packageQty === 'number' && Number.isFinite(product.packageQty) && product.packageQty > 0
    ? product.packageQty : null
  const tok = unitToken(product.packageUnit)

  if (measure === 'money') return { ok: false, needs: 'money' }

  if (measure === 'mass') {
    const unit = MASS_SYN[tok]
    if (!size || !unit) return { ok: false, needs: 'mass' }
    const ft = (FOOD_TYPES as readonly string[]).includes(product.foodType ?? '') ? (product.foodType as FoodType) : null
    return { ok: true, quantity: round3(size * qty), unit, foodType: ft }
  }

  if (measure === 'volume') {
    const v = VOLUME_SYN[tok]
    if (!size || !v) return { ok: false, needs: 'volume' }
    return { ok: true, quantity: round3(size * v[1] * qty), unit: v[0], foodType: null }
  }

  const perPack = size && COUNT_SYN.has(tok) ? size : 1
  return { ok: true, quantity: round3(perPack * qty), unit: 'un', foodType: null }
}

/* ── Itens do Estoque para Entrada e Saída ─────────────────────────────── */

export type ScanHolding = {
  id: string
  profileId: string
  locationId: string
  resourceKey: string
  barcode: string | null
  quantity: number
  unit: string | null
  foodType?: string | null
}

/** §3.4: onde a Entrada soma — mesmo código, exatamente o mesmo lugar, mesma conta. */
export function entryTarget(holdings: ScanHolding[], code: string | null, locationId: string, profileId: string): ScanHolding | null {
  if (!code) return null
  return holdings.find(h => h.barcode === code && h.locationId === locationId && h.profileId === profileId) ?? null
}

export type ExitTarget =
  | { kind: 'ITEM'; holding: ScanHolding; elsewhere: boolean }
  | { kind: 'ASK'; options: ScanHolding[] }
  | { kind: 'CONFIRM_ROOT'; options: ScanHolding[] }
  | { kind: 'NONE' }

/** A escolha dentro de um grupo: com quantidade primeiro, a própria conta, senão pergunta. */
function pick(list: ScanHolding[], profileId: string): { one: ScanHolding } | { many: ScanHolding[] } | null {
  if (!list.length) return null
  const positive = list.filter(h => h.quantity > 0)
  const pool = positive.length ? positive : list
  const mine = pool.filter(h => h.profileId === profileId)
  if (mine.length === 1) return { one: mine[0] }
  if (pool.length === 1) return { one: pool[0] }
  return { many: pool }
}

/** §3.5: de qual item sai a leitura de Saída. Nunca tira sem saber de onde. */
export function exitTarget(input: {
  holdings: ScanHolding[]
  locations: EosLocation[]
  code: string | null
  root: string
  foodType?: string | null
  locationId: string
  profileId: string
}): ExitTarget {
  const { holdings, code, root, profileId } = input
  const place = locationSubtree(input.locations, input.locationId)
  place.add(input.locationId)
  const inPlace = (h: ScanHolding) => place.has(h.locationId)

  const ofRoot = holdings.filter(h => h.resourceKey === root)
  // Mesmo tipo de comida (sem tipo pedido: toda a raiz). Só estes podem sair sem confirmar.
  const sameType = input.foodType ? ofRoot.filter(h => h.foodType === input.foodType) : ofRoot
  const byRoot = (): ScanHolding[] => {
    const all = sameType.length ? sameType : ofRoot // tipo sem igual: oferece a raiz, sempre confirmando
    return [...all.filter(inPlace), ...all.filter(h => !inPlace(h))]
  }

  if (code) {
    const byCode = holdings.filter(h => h.barcode === code)
    const here = pick(byCode.filter(inPlace), profileId)
    if (here) return 'one' in here ? { kind: 'ITEM', holding: here.one, elsewhere: false } : { kind: 'ASK', options: here.many }
    const house = pick(byCode, profileId)
    if (house) return 'one' in house ? { kind: 'ITEM', holding: house.one, elsewhere: true } : { kind: 'ASK', options: house.many }
  } else {
    const here = pick(sameType.filter(inPlace), profileId)
    if (here) return 'one' in here ? { kind: 'ITEM', holding: here.one, elsewhere: false } : { kind: 'ASK', options: here.many }
  }

  const options = byRoot()
  return options.length ? { kind: 'CONFIRM_ROOT', options } : { kind: 'NONE' }
}

/* ── applyExit / applyEntry ────────────────────────────────────────────── */

type Amount = { quantity: number; unit: string | null }

/** `amount` convertido para a unidade do item; null se as medidas não se convertem. */
function inHoldingUnit(holding: Amount & { resourceKey: string }, amount: Amount): number | null {
  const rootUnit = unitsFor(holding.resourceKey)[0] ?? null // unidade nula conta como a da raiz (v1.5)
  const hu = holding.unit ?? rootUnit
  const au = amount.unit ?? rootUnit
  const ht = unitToken(hu)
  const at = unitToken(au)
  if (ht === at) return amount.quantity
  const hg = gramsOf(1, MASS_SYN[ht] ?? null)
  const ag = gramsOf(amount.quantity, MASS_SYN[at] ?? null)
  if (hg !== null && ag !== null) return ag / hg
  const hv = VOLUME_SYN[ht]
  const av = VOLUME_SYN[at]
  if (hv && av) {
    const hl = litersOf(hv[1], hv[0])
    const al = litersOf(amount.quantity * av[1], av[0])
    if (hl !== null && al !== null) return al / hl
  }
  if (COUNT_SYN.has(ht) && COUNT_SYN.has(at)) return amount.quantity
  return null
}


/** §3.5: tira `take` do item. Nunca negativo; `short` diz quanto faltou. */
export function applyExit(
  holding: Amount & { resourceKey: string },
  take: Amount,
): { quantity: number; removed: number; short: number } | null {
  const want = inHoldingUnit(holding, take)
  if (want === null || want < 0) return null
  const have = Math.max(0, holding.quantity)
  const removed = Math.min(have, want)
  return { quantity: round3(have - removed), removed: round3(removed), short: round3(want - removed) }
}

/** §3.4: soma `add` no item, na unidade do item; null se as medidas não se convertem. */
export function applyEntry(holding: Amount & { resourceKey: string }, add: Amount): number | null {
  const more = inHoldingUnit(holding, add)
  if (more === null || more < 0) return null
  return round3(Math.max(0, holding.quantity) + more)
}

/* ── sharedUpdate ──────────────────────────────────────────────────────── */

export type SharedEntry = { root_key: string; food_type: string | null; confirmations: number }
export type HouseholdChoice = { household_key: string; root_key: string; food_type: string | null }

const pairKey = (root: string, ft: string | null | undefined) => `${root}|${ft ?? ''}`

/**
 * §3.8: a memória compartilhada só muda quando ≥ 2 casas escolheram a mesma
 * raiz (par raiz + tipo de comida) e ela tem mais casas do que a atual.
 */
export function sharedUpdate(entry: SharedEntry, choices: HouseholdChoice[]): SharedEntry & { changed: boolean } {
  const byHouse = new Map<string, HouseholdChoice>()
  for (const c of choices) byHouse.set(c.household_key, c) // uma escolha por casa
  const count = new Map<string, { n: number; root: string; ft: string | null }>()
  for (const c of Array.from(byHouse.values())) {
    const k = pairKey(c.root_key, c.food_type)
    const cur = count.get(k) ?? { n: 0, root: c.root_key, ft: c.food_type ?? null }
    cur.n++
    count.set(k, cur)
  }
  const currentKey = pairKey(entry.root_key, entry.food_type)
  const currentN = count.get(currentKey)?.n ?? 0
  let best: { n: number; root: string; ft: string | null } | null = null
  for (const [k, v] of Array.from(count.entries())) {
    if (k === currentKey) continue
    if (v.n >= 2 && v.n > currentN && (!best || v.n > best.n)) best = v
  }
  if (best) {
    // empate entre duas raízes desafiantes: não muda
    const tie = Array.from(count.entries()).some(([k, v]) => k !== currentKey && v !== best && v.n === best!.n)
    if (!tie) return { root_key: best.root, food_type: best.ft, confirmations: best.n, changed: true }
  }
  return { root_key: entry.root_key, food_type: entry.food_type ?? null, confirmations: currentN, changed: false }
}
