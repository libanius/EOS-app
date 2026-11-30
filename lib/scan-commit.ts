/**
 * Gravar a lista do scanner (STOCK-ROOT-001 §4.7, v1.4, D-251).
 *
 * `parseCommit` lê o pedido; `planCommit` decide, linha por linha, o que gravar,
 * sem banco e sem rede. O servidor não confia no cliente para o que é perigoso:
 * relê o produto, recalcula se a linha está pronta e usa o Estoque relido
 * depois da trava. A rota só executa o plano.
 */

import { catalogEntry, categoryOf } from './resource-catalog'
import { FOOD_TYPES } from './inventory'
import type { EosLocation } from './holdings'
import { checkRoot } from './scan-curator'
import {
  applyEntry,
  applyExit,
  entryQuantity,
  entryTarget,
  exitTarget,
  normalizeGtin,
  readyToSave,
  sharedUpdate,
  type HouseholdChoice,
  type ResultSource,
  type ScanHolding,
} from './scan-rules'
import type { SharedRow } from './scan-resolve'

/* ── Pedido ────────────────────────────────────────────────────────────── */

export const MAX_LINES = 50
export const MAX_QTY = 99
export const COMMITS_PER_MINUTE = 30

type Measure = { qty: number; unit: string }

export type CommitLine = {
  code: string | null
  /** O código veio, mas não é um código válido: a linha fica pendente. */
  badCode: boolean
  root: string
  foodType: string | null
  qty: number
  confirmed: boolean
  name: string | null
  brand: string | null
  size: Measure | null
  holdingId: string | null
  amount: Measure | null
}

export type CommitRequest = { mode: 'in' | 'out'; locationId: string | null; lines: CommitLine[] }

const text = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null

function measure(v: unknown): Measure | null {
  const m = v as { qty?: unknown; unit?: unknown } | null
  if (!m || typeof m !== 'object') return null
  const qty = Number(m.qty)
  const unit = text(m.unit, 20)
  return Number.isFinite(qty) && qty > 0 && unit ? { qty, unit } : null
}

export function parseCommit(body: Record<string, unknown>): { ok: true; value: CommitRequest } | { ok: false; status: 400 | 422; error: string } {
  const mode = body.mode
  if (mode !== 'in' && mode !== 'out') return { ok: false, status: 400, error: 'Modo inválido.' }
  if (!Array.isArray(body.lines) || body.lines.length < 1) return { ok: false, status: 400, error: 'Lista vazia.' }
  if (body.lines.length > MAX_LINES) return { ok: false, status: 422, error: `No máximo ${MAX_LINES} linhas por vez.` }
  const locationId = text(body.locationId, 80)

  const lines: CommitLine[] = body.lines.map(raw => {
    const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    const rawCode = r.code
    const code = typeof rawCode === 'string' && rawCode.trim() ? normalizeGtin(rawCode) : null
    const badCode = typeof rawCode === 'string' && rawCode.trim() !== '' && code === null
    return {
      code,
      badCode,
      root: text(r.root, 80) ?? '',
      foodType: text(r.food_type, 30),
      qty: Number(r.qty),
      confirmed: r.confirmed === true,
      name: text(r.name, 120),
      brand: text(r.brand, 80),
      size: measure(r.size),
      holdingId: text(r.holdingId, 80),
      amount: measure(r.amount),
    }
  })
  return { ok: true, value: { mode, locationId, lines } }
}

/* ── Plano ─────────────────────────────────────────────────────────────── */

export type PlanHolding = ScanHolding & { label: string }

export type PendingReason = 'INVALID' | 'NEEDS_CONFIRM' | 'NEEDS_SIZE' | 'ASK' | 'CONFIRM_ROOT' | 'NONE' | 'NEEDS_AMOUNT'

export type PendingOption = { holdingId: string; label: string; locationId: string; quantity: number; unit: string | null }

export type Written = {
  index: number
  action: 'CREATED' | 'ADDED' | 'REMOVED'
  /** Item existente, ou `new:<n>` para o criado neste plano (a rota troca pelo id real). */
  holdingId: string
  quantity: number
  unit: string | null
  short?: number
}

export type Pending = {
  index: number
  reason: PendingReason
  needs?: 'mass' | 'volume' | 'money' | 'quantity'
  options?: PendingOption[]
}

export type NewHolding = {
  tempId: string
  profile_id: string
  location_id: string
  resource_key: string
  label: string
  kind: 'CONSUMABLE' | 'DURABLE'
  category: string
  quantity: number
  unit: string
  brand: string | null
  food_type: string | null
  barcode: string | null
  provenance: 'MANUAL'
  provenance_ref: 'scanner'
}

export type NewProduct = Omit<SharedRow, 'confirmations'> & { confirmations: 0 }

export type CommitPlan = {
  written: Written[]
  pending: Pending[]
  /** Na ordem: produtos novos, itens novos, quantidades, escolhas da casa, memória do EOS. */
  insertProducts: NewProduct[]
  insertHoldings: NewHolding[]
  updateHoldings: Array<{ id: string; quantity: number }>
  upsertChoices: Array<{ household_key: string; code: string; root_key: string; food_type: string | null; decided_by: string }>
  /** Códigos cuja memória do EOS a rota recalcula depois de gravar as escolhas (`recomputeShared`). */
  recomputeCodes: string[]
}

export class CommitForbidden extends Error {}

export type PlanInput = {
  request: CommitRequest
  locationId: string
  userId: string
  householdKey: string
  items: PlanHolding[]
  locations: EosLocation[]
  /** Memória do EOS dos códigos do pedido. */
  products: Map<string, SharedRow>
  /** Todas as escolhas de casa dos códigos do pedido. */
  choices: Map<string, HouseholdChoice[]>
}

/** Tipo de comida: o da linha; senão o da escolha desta casa; senão o do EOS; senão `outro` (§4.7). */
function foodTypeFor(root: string, line: CommitLine, own: HouseholdChoice | undefined, product: SharedRow | null): string | null {
  if (root !== 'comida') return null
  return knownFoodType(root, line, own, product) ?? 'outro'
}

/** O tipo que se sabe (linha, casa, EOS), ou null. */
function knownFoodType(root: string, line: CommitLine, own: HouseholdChoice | undefined, product: SharedRow | null): string | null {
  if (root !== 'comida') return null
  const ok = (v: string | null | undefined) => (v && (FOOD_TYPES as readonly string[]).includes(v) ? v : null)
  return ok(line.foodType)
    ?? (own && own.root_key === 'comida' ? ok(own.food_type) : null)
    ?? (product && product.root_key === 'comida' ? ok(product.food_type) : null)
}

const isCountUnit = (u: string | null) => u === null || u === 'un'

export function planCommit(input: PlanInput): CommitPlan {
  const { request, locationId, userId, householdKey } = input
  const plan: CommitPlan = {
    written: [], pending: [], insertProducts: [], insertHoldings: [], updateHoldings: [], upsertChoices: [], recomputeCodes: [],
  }
  // Estado simulado: linhas seguintes veem o que as anteriores gravaram.
  const items: PlanHolding[] = input.items.map(i => ({ ...i }))
  const products = new Map(input.products)
  const choices = new Map(Array.from(input.choices.entries()).map(([k, v]) => [k, v.map(c => ({ ...c }))]))
  const touchedCodes = new Set<string>()
  const updated = new Map<string, number>()

  const pend = (index: number, reason: PendingReason, extra: Omit<Pending, 'index' | 'reason'> = {}) =>
    plan.pending.push({ index, reason, ...extra })

  request.lines.forEach((line, index) => {
    if (line.badCode || !Number.isInteger(line.qty) || line.qty < 1 || line.qty > MAX_QTY) return pend(index, 'INVALID')
    const root = checkRoot(line.root, line.brand)
    if (!root) return pend(index, 'INVALID')
    const product = line.code ? products.get(line.code) ?? null : null

    if (request.mode === 'in') {
      /* ── Entrada ── */
      if (line.code && !product && !line.name) return pend(index, 'INVALID')
      if (!line.code && !line.name) return pend(index, 'INVALID')
      const own = line.code ? (choices.get(line.code) ?? []).find(c => c.household_key === householdKey) : undefined
      const foodType = foodTypeFor(root, line, own, product)

      // Pronta? Pelo que o servidor sabe (§4.7 passo 3).
      let source: ResultSource = 'PERSON'
      if (own && own.root_key === root) source = 'HOUSEHOLD'
      else if (product && product.root_key === root) source = 'SHARED'
      const isMedicine = (product?.is_medicine ?? false) || root === 'remedios-reserva'
      const ready = readyToSave({
        root, source, isMedicine,
        confidence: product?.confidence ?? null, confirmations: product?.confirmations ?? 0,
      })
      if (!ready.ready && !line.confirmed) return pend(index, 'NEEDS_CONFIRM')

      // Quanto.
      const size = line.size ?? (product?.package_qty && product.package_unit ? { qty: product.package_qty, unit: product.package_unit } : null)
      const q = entryQuantity({ root, packageQty: size?.qty ?? null, packageUnit: size?.unit ?? null, foodType }, line.qty)
      if (!q.ok) return pend(index, 'NEEDS_SIZE', { needs: q.needs })

      // Produto novo na memória do EOS (curador falhou e a pessoa escolheu).
      if (line.code && !product) {
        const row: NewProduct = {
          code: line.code, name: line.name as string, brand: line.brand, package_qty: line.size?.qty ?? null,
          package_unit: line.size?.unit ?? null, root_key: root, generic_name: null, food_type: foodType,
          is_medicine: isMedicine, image_url: null, image_credit: null, source: 'PERSON', confidence: null, confirmations: 0,
        }
        plan.insertProducts.push(row)
        products.set(line.code, row)
      }

      // Onde: soma ou cria.
      const target = entryTarget(items, line.code, locationId, userId)
      const sum = target ? applyEntry(target, { quantity: q.quantity, unit: q.unit }) : null
      if (target && sum !== null) {
        target.quantity = sum
        if (target.id.startsWith('new:')) {
          const ins = plan.insertHoldings.find(h => h.tempId === target.id)
          if (ins) ins.quantity = sum
        } else {
          updated.set(target.id, sum)
        }
        plan.written.push({ index, action: 'ADDED', holdingId: target.id, quantity: sum, unit: target.unit })
      } else {
        const tempId = `new:${plan.insertHoldings.length}`
        const label = (product?.name ?? line.name ?? root).slice(0, 80)
        plan.insertHoldings.push({
          tempId, profile_id: userId, location_id: locationId, resource_key: root, label,
          kind: catalogEntry(root)?.kind ?? 'DURABLE', category: categoryOf(root), quantity: q.quantity, unit: q.unit,
          brand: product?.brand ?? line.brand, food_type: q.foodType ?? (root === 'comida' ? foodType : null),
          barcode: line.code, provenance: 'MANUAL', provenance_ref: 'scanner',
        })
        items.push({
          id: tempId, profileId: userId, locationId, resourceKey: root, barcode: line.code,
          quantity: q.quantity, unit: q.unit, foodType, label,
        })
        plan.written.push({ index, action: 'CREATED', holdingId: tempId, quantity: q.quantity, unit: q.unit })
      }

      // Escolha da casa (só com código).
      if (line.code) {
        const list = choices.get(line.code) ?? []
        const mine = { household_key: householdKey, root_key: root, food_type: foodType }
        const at = list.findIndex(c => c.household_key === householdKey)
        if (at >= 0) list[at] = mine
        else list.push(mine)
        choices.set(line.code, list)
        const pi = plan.upsertChoices.findIndex(c => c.code === line.code)
        const row = { ...mine, code: line.code, decided_by: userId }
        if (pi >= 0) plan.upsertChoices[pi] = row
        else plan.upsertChoices.push(row)
        touchedCodes.add(line.code)
      }
      return
    }

    /* ── Saída ── */
    let item: PlanHolding | null = null
    if (line.holdingId) {
      item = items.find(i => i.id === line.holdingId) ?? null
      if (!item || !((line.code && item.barcode === line.code) || item.resourceKey === root)) {
        throw new CommitForbidden('Item fora da sua casa.')
      }
    } else {
      // Tipo de comida só quando se sabe (linha, casa, EOS); sem ele, toda a raiz.
      const own = line.code ? (choices.get(line.code) ?? []).find(c => c.household_key === householdKey) : undefined
      const knownType = knownFoodType(root, line, own, product)
      const t = exitTarget({
        holdings: items, locations: input.locations, code: line.code, root,
        foodType: knownType, locationId, profileId: userId,
      })
      if (t.kind === 'NONE') return pend(index, 'NONE')
      if (t.kind === 'ASK' || t.kind === 'CONFIRM_ROOT') {
        const options = t.options.map(o => {
          const full = items.find(i => i.id === o.id) as PlanHolding
          return { holdingId: o.id, label: full.label, locationId: o.locationId, quantity: o.quantity, unit: o.unit }
        })
        return pend(index, t.kind, { options })
      }
      item = items.find(i => i.id === t.holding.id) as PlanHolding
    }

    let take: Measure | null = line.amount
    if (!take) {
      const q = entryQuantity({
        root, packageQty: product?.package_qty ?? null, packageUnit: product?.package_unit ?? null,
      }, line.qty)
      if (q.ok) take = { qty: q.quantity, unit: q.unit }
      else if (isCountUnit(item.unit) && (catalogEntry(item.resourceKey)?.measure ?? 'count') === 'count') take = { qty: line.qty, unit: 'un' }
    }
    if (!take) return pend(index, 'NEEDS_AMOUNT')
    const out = applyExit(item, { quantity: take.qty, unit: take.unit })
    if (!out) return pend(index, 'NEEDS_AMOUNT')
    item.quantity = out.quantity
    if (item.id.startsWith('new:')) {
      const ins = plan.insertHoldings.find(h => h.tempId === item!.id)
      if (ins) ins.quantity = out.quantity
    } else {
      updated.set(item.id, out.quantity)
    }
    const w: Written = { index, action: 'REMOVED', holdingId: item.id, quantity: out.quantity, unit: item.unit }
    if (out.short > 0) w.short = out.short
    plan.written.push(w)
  })

  plan.updateHoldings = Array.from(updated.entries()).map(([id, quantity]) => ({ id, quantity }))

  plan.recomputeCodes = Array.from(touchedCodes)
  return plan
}

/* ── Memória do EOS com conferência de versão (§4.7 passo 6) ───────────── */

export type SharedVersion = { root_key: string; food_type: string | null; confirmations: number; updated_at: string }

export type RecomputeDeps = {
  /** Lê agora a entrada do EOS e TODAS as escolhas daquele código. */
  read: (code: string) => Promise<{ entry: SharedVersion | null; choices: HouseholdChoice[] }>
  /** Grava só se a entrada ainda está na versão lida; `false` = outra casa mudou no meio. */
  write: (code: string, version: string, next: { root_key: string; food_type: string | null; confirmations: number }) => Promise<boolean>
}

export const RECOMPUTE_TRIES = 3

/**
 * Recalcula a entrada do EOS depois que a escolha desta casa já foi gravada.
 * Lê de novo (nunca um retrato de antes da escolha) e grava com conferência de
 * versão: duas casas gravando ao mesmo tempo nunca perdem uma à outra.
 */
export async function recomputeShared(deps: RecomputeDeps, code: string): Promise<'UNCHANGED' | 'UPDATED' | 'GAVE_UP'> {
  for (let i = 0; i < RECOMPUTE_TRIES; i++) {
    const { entry, choices } = await deps.read(code)
    if (!entry) return 'UNCHANGED'
    const next = sharedUpdate({ root_key: entry.root_key, food_type: entry.food_type, confirmations: entry.confirmations }, choices)
    if (!next.changed && next.confirmations === entry.confirmations) return 'UNCHANGED'
    const ok = await deps.write(code, entry.updated_at, { root_key: next.root_key, food_type: next.food_type, confirmations: next.confirmations })
    if (ok) return 'UPDATED'
  }
  return 'GAVE_UP'
}
