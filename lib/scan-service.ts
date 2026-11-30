/**
 * O que `POST /api/scan/resolve` faz (STOCK-ROOT-001 §4.6, v1.3, D-250).
 *
 * Cadeia (§4.5) → curador → memória do EOS → resposta para a linha da folha.
 * Dependências por parâmetro: a regra é testada sem rede, sem modelo e sem banco.
 */

import { CUSTOM_PREFIX, catalogEntry, isCustomKey } from './resource-catalog'
import { readyToSave, type ResultSource } from './scan-rules'
import { resolveCode, type ResolveDeps, type SharedRow } from './scan-resolve'
import { curate, type Complete, type CuratorInput } from './scan-curator'
import type { BankProduct } from './scan-banks'

/* ── Resposta ──────────────────────────────────────────────────────────── */

export type RootLabel = { key: string; pt: string; en: string }

export type ScanProductView = {
  name: string
  brand: string | null
  generic_name: string | null
  package: { qty: number; unit: string } | null
  image_url: string | null
  image_credit: string | null
  is_medicine: boolean
}

export type ScanResolveBody = {
  status: 'READY' | 'CONFIRM' | 'ASK_NAME'
  code: string
  product: ScanProductView | null
  root: RootLabel | null
  food_type: string | null
  source: 'HOUSEHOLD' | 'SHARED' | 'CURATOR' | null
  reason?: 'NO_ROOT' | 'MEDICINE' | 'LOW_CONFIDENCE'
  options: RootLabel[]
}

export type ScanResolveResult =
  | { http: 200; body: ScanResolveBody }
  | { http: 429 | 503; body: { status: 'LIMITED' | 'PENDING' } }

/** Rótulo da raiz: o do catálogo, ou o nome genérico / as palavras da chave própria. */
export function rootLabel(key: string, genericName?: string | null): RootLabel {
  const c = catalogEntry(key)
  if (c) return { key, pt: c.label.pt, en: c.label.en }
  const words = isCustomKey(key) ? key.slice(CUSTOM_PREFIX.length).replace(/-/g, ' ') : key
  const label = genericName?.trim() || words
  const cap = label.charAt(0).toUpperCase() + label.slice(1)
  return { key, pt: cap, en: cap }
}

/** A raiz atual primeiro, sem repetir, no máximo 3. */
export function optionList(keys: Array<string | null | undefined>, genericName?: string | null): RootLabel[] {
  const out: string[] = []
  for (const k of keys) if (k && !out.includes(k)) out.push(k)
  return out.slice(0, 3).map((k, i) => rootLabel(k, i === 0 ? genericName : null))
}

function viewOfShared(s: SharedRow): ScanProductView {
  return {
    name: s.name,
    brand: s.brand,
    generic_name: s.generic_name,
    package: s.package_qty && s.package_unit ? { qty: s.package_qty, unit: s.package_unit } : null,
    image_url: s.image_url,
    image_credit: s.image_credit,
    is_medicine: s.is_medicine,
  }
}

function viewOfBank(p: BankProduct, generic: string | null, isMedicine: boolean): ScanProductView {
  return {
    name: p.name,
    brand: p.brand,
    generic_name: generic ?? p.genericName,
    package: p.packageQty && p.packageUnit ? { qty: p.packageQty, unit: p.packageUnit } : null,
    image_url: p.imageUrl,
    image_credit: p.imageCredit,
    is_medicine: isMedicine,
  }
}

function answer(input: {
  code: string
  product: ScanProductView
  root: string | null
  genericName: string | null
  foodType: string | null
  source: ResultSource
  confidence?: number | null
  confirmations?: number | null
  options: Array<string | null | undefined>
}): ScanResolveResult {
  const check = readyToSave({
    root: input.root,
    source: input.source,
    isMedicine: input.product.is_medicine,
    confidence: input.confidence,
    confirmations: input.confirmations,
  })
  const body: ScanResolveBody = {
    status: check.ready ? 'READY' : 'CONFIRM',
    code: input.code,
    product: input.product,
    root: input.root ? rootLabel(input.root, input.genericName) : null,
    food_type: input.root === 'comida' ? input.foodType : null,
    source: input.source === 'PERSON' ? 'CURATOR' : (input.source as ScanResolveBody['source']),
    options: optionList([input.root, ...input.options], input.genericName),
  }
  if (!check.ready) body.reason = check.reason
  return { http: 200, body }
}

/* ── Dependências ──────────────────────────────────────────────────────── */

export type NewSharedRow = Omit<SharedRow, 'confirmations'> & { confirmations: 0 }

export type ScanServiceDeps = {
  resolve: ResolveDeps
  complete: Complete
  /** Orçamento do curador da conta (30/min, 300/dia). `true` = pode. */
  curatorBudget: (userId: string) => Promise<boolean>
  /** Grava sem sobrescrever. `false` = já existia (outra casa chegou primeiro). */
  insertShared: (row: NewSharedRow) => Promise<boolean>
}

export const RESOLVE_PER_MINUTE = 60
export const CURATOR_BUDGET = { perMinute: 30, perDay: 300 }
export const NAME_MAX = 120

const FALLBACK_OPTIONS: Record<string, string[]> = { OFF: ['comida'], OPENFDA: ['remedios-reserva'] }

/* ── O serviço ─────────────────────────────────────────────────────────── */

export async function scanResolve(
  deps: ScanServiceDeps,
  input: { code: string; name?: string | null; userId: string; householdKey: string },
): Promise<ScanResolveResult> {
  const { code, userId } = input

  if (!(await deps.resolve.consume(`scan-resolve:${userId}:60`, { limit: RESOLVE_PER_MINUTE, windowSeconds: 60 }))) {
    return { http: 429, body: { status: 'LIMITED' } }
  }

  // Conhecido pela casa ou pelo EOS: nem bancos, nem curador.
  const name = typeof input.name === 'string' ? input.name.trim().slice(0, NAME_MAX) : ''
  let product: BankProduct | null = null
  let fromPerson = false

  // Código já conhecido ignora o nome (a escolha da casa exige a entrada do EOS: FK).
  if (name && !(await deps.resolve.readShared(code))) {
    // Resposta a "qual o nome?": os bancos já foram consultados (S6). A origem
    // gravada é PERSON; `source` aqui só preenche o formato do produto.
    fromPerson = true
    product = {
      source: 'UPCITEMDB', name, brand: null, genericName: null, packageQty: null, packageUnit: null,
      categories: [], isMedicine: false, imageUrl: null, imageCredit: null,
    }
  } else {
    const out = await resolveCode(deps.resolve, { code, userId, householdKey: input.householdKey })
    if (out.kind === 'HOUSEHOLD') {
      return answer({
        // O nome genérico do EOS só vale para a mesma raiz; a correção da casa tem rótulo próprio (Codex P2, PR #51).
        code, product: viewOfShared(out.shared), root: out.choice.root_key,
        genericName: out.choice.root_key === out.shared.root_key ? out.shared.generic_name : null,
        foodType: out.choice.food_type, source: 'HOUSEHOLD', options: [],
      })
    }
    if (out.kind === 'SHARED') return sharedAnswer(code, out.shared)
    if (out.kind === 'PENDING') return { http: 503, body: { status: 'PENDING' } }
    if (out.kind === 'LIMITED') return { http: 429, body: { status: 'LIMITED' } }
    if (out.kind === 'NOT_FOUND') {
      return {
        http: 200,
        body: { status: 'ASK_NAME', code, product: null, root: null, food_type: null, source: null, options: [] },
      }
    }
    product = out.product
  }

  if (!(await deps.curatorBudget(userId))) return { http: 429, body: { status: 'LIMITED' } }

  const cin: CuratorInput = {
    name: product.name, brand: product.brand, categories: product.categories,
    packageQty: product.packageQty, packageUnit: product.packageUnit, isMedicine: product.isMedicine,
  }
  const cur = await curate(cin, deps.complete)
  const isMedicine = product.isMedicine || (cur?.isMedicine ?? false)
  const view = viewOfBank(product, cur?.genericName ?? null, isMedicine)

  if (!cur || !cur.root) {
    // Curador falhou ou raiz recusada: nada gravado; a pessoa escolhe (§4.6 passo 5).
    const opts = cur?.alternatives.length ? cur.alternatives : (fromPerson ? [] : FALLBACK_OPTIONS[product.source] ?? [])
    return answer({
      code, product: view, root: null, genericName: cur?.genericName ?? null, foodType: null,
      source: 'CURATOR', confidence: cur?.confidence ?? 0, options: opts,
    })
  }

  const row: NewSharedRow = {
    code,
    name: product.name,
    brand: product.brand,
    package_qty: product.packageQty,
    package_unit: product.packageUnit,
    root_key: cur.root,
    generic_name: cur.genericName,
    food_type: cur.foodType,
    is_medicine: isMedicine,
    image_url: product.source === 'OFF' ? product.imageUrl : null,
    image_credit: product.source === 'OFF' && product.imageUrl ? product.imageCredit : null,
    source: fromPerson ? 'PERSON' : product.source,
    confidence: cur.confidence,
    confirmations: 0,
  }
  const inserted = await deps.insertShared(row)
  if (!inserted) {
    // Outra casa gravou primeiro: vale a dela.
    const theirs = await deps.resolve.readShared(code)
    if (theirs) return sharedAnswer(code, theirs)
  }

  return answer({
    code, product: view, root: cur.root, genericName: cur.genericName, foodType: cur.foodType,
    source: 'CURATOR', confidence: cur.confidence, options: cur.alternatives,
  })
}

function sharedAnswer(code: string, s: SharedRow): ScanResolveResult {
  return answer({
    code, product: viewOfShared(s), root: s.root_key, genericName: s.generic_name, foodType: s.food_type,
    source: 'SHARED', confidence: s.confidence, confirmations: s.confirmations, options: [],
  })
}
