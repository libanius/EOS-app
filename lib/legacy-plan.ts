/**
 * "Revisar plano antigo" (HOUSEHOLD-PLAN-001 §3.8, §3.8a, §4.7, HPLAN-T08).
 *
 * `checklists` é retrato congelado (regra 9): nada aqui a altera. O Admin
 * revisa as linhas antigas DELE, uma a uma: trazer para o Plano (escolhendo
 * Item/Ação e, se Item, a raiz — nada pré-marcado, D-P7) ou descartar. A
 * decisão fica em `legacy_plan_reviews`; linha revisada não volta (§3.8a.9).
 *
 * As funções puras (`pendingLegacy`, `parseBring`, `bringUnit`) decidem; as
 * de servidor só buscam e gravam, com o service role DEPOIS de conferir que
 * quem pede é o Admin da casa (ou a conta que mora sozinha, E18).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { canDo, planKey } from './household-plan'
import { myRole, readHouseRows } from './household-plan-server'
import { loadHouse } from './inventory-server'
import { splitKitType } from './requirements'
import { RESOURCE_CATALOG, catalogEntry, customKey, CUSTOM_PREFIX, unitsFor } from './resource-catalog'
import type { Provenance, RequirementTier } from './requirements'

export type LegacyRow = {
  id: string
  canonical_key: string
  item_name: string
  tier: RequirementTier
  quantity: number | string | null
  unit: string | null
  acquired: boolean | null
  kit_type: string | null
  scenario_id: string | null
}

export type LegacyItem = {
  id: string
  label: string
  /** Marcado como "tenho"/"feito" no antigo: ao trazer, o app pergunta (§3.8a.6). */
  wasMarked: boolean
  tier: RequirementTier
  quantity: number
  unit: string | null
  source: Provenance
}

/**
 * Pendente = linha do Admin não revisada e cuja chave não está no Plano da
 * casa. Só pela chave, nunca por nome parecido (§3.8a.3).
 */
export function pendingLegacy(rows: LegacyRow[], reviewed: Set<string>, houseKeys: Set<string>): LegacyItem[] {
  return rows
    .filter(r => !reviewed.has(r.id) && !houseKeys.has(r.canonical_key))
    .map(r => ({
      id: r.id,
      label: r.item_name,
      wasMarked: r.acquired === true,
      tier: r.tier,
      quantity: Number(r.quantity) || 1,
      unit: r.unit,
      source: splitKitType(r.kit_type).provenance,
    }))
}

export type Bring = { kind: 'ITEM' | 'ACTION'; root: string | null; label: string }

/**
 * Valida o "Trazer". Sem `kind`, ITEM sem raiz ou raiz que não é do catálogo
 * nem `custom` → erro (422). `root: 'custom'` = "Outro nome": a raiz própria
 * vem do nome (a mesma chave que o Estoque grava para esse nome).
 */
export function parseBring(body: unknown, legacyLabel: string): Bring | { error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const label = typeof b.label === 'string' && b.label.trim() ? b.label.trim().slice(0, 160) : legacyLabel
  if (b.kind !== 'ITEM' && b.kind !== 'ACTION') return { error: 'Escolha se é Item ou Ação.' }
  if (b.kind === 'ACTION') {
    if (b.root !== undefined && b.root !== null) return { error: 'Ação não tem raiz do Estoque.' }
    return { kind: 'ACTION', root: null, label }
  }
  if (typeof b.root !== 'string' || !b.root) return { error: 'Escolha a raiz do item.' }
  if (b.root === 'custom' || b.root.startsWith(CUSTOM_PREFIX)) {
    const k = customKey(label)
    if (!k) return { error: 'Dê um nome ao item.' }
    return { kind: 'ITEM', root: k, label }
  }
  if (!catalogEntry(b.root)) return { error: 'Essa raiz não está no catálogo do Estoque.' }
  return { kind: 'ITEM', root: b.root, label }
}

/** A raiz da linha nova: a escolhida (Item) ou a chave antiga (Ação). */
export function bringResourceKey(b: Bring, legacy: Pick<LegacyRow, 'canonical_key'>): string {
  return b.root ?? legacy.canonical_key
}

/**
 * A unidade da linha nova. Item: a do antigo só se a raiz aceita; senão a
 * primeira unidade da raiz — a MESMA que "Ainda tem? Sim" grava no Estoque.
 * Unidade nula ou de outra medida deixaria a cobertura em `unknown` e o item
 * nunca coberto (Codex P2, PR #45). Ação: a do antigo.
 */
export function bringUnit(b: Bring, legacy: Pick<LegacyRow, 'unit'>): string | null {
  if (b.kind !== 'ITEM' || !b.root) return legacy.unit
  const aceitas = unitsFor(b.root)
  return legacy.unit && aceitas.includes(legacy.unit) ? legacy.unit : aceitas[0]
}

/* ── Servidor ─────────────────────────────────────────────────────────── */

const COLS = 'id, canonical_key, item_name, tier, quantity, unit, acquired, kit_type, scenario_id'

/** `null` = quem pede não é o Admin da casa (403). */
async function canReview(admin: SupabaseClient, userId: string): Promise<{ houseKeys: Set<string>; planKeys: Set<string> } | null> {
  const house = await loadHouse(admin, userId)
  const role = await myRole(admin, userId, house.accountIds.length)
  if (!canDo(role, 'legacy_review')) return null
  const rows = await readHouseRows(admin, house.accountIds)
  return { houseKeys: new Set(rows.map(r => r.resourceKey)), planKeys: new Set(rows.map(r => planKey(r))) }
}

async function reviewedIds(admin: SupabaseClient, userId: string): Promise<Set<string>> {
  const { data, error } = await admin.from('legacy_plan_reviews').select('checklist_id').eq('profile_id', userId)
  if (error) throw new Error(`legacy_plan_reviews: ${error.message}`)
  return new Set((data ?? []).map(r => r.checklist_id as string))
}

export type LegacyList = { items: LegacyItem[]; roots: { key: string; label: string }[] }

export async function legacyReviewList(admin: SupabaseClient, userId: string): Promise<LegacyList | null> {
  const ok = await canReview(admin, userId)
  if (!ok) return null
  const { data, error } = await admin.from('checklists').select(COLS).eq('profile_id', userId)
  if (error) throw new Error(`checklists: ${error.message}`)
  return {
    items: pendingLegacy((data ?? []) as LegacyRow[], await reviewedIds(admin, userId), ok.houseKeys),
    roots: RESOURCE_CATALOG.map(c => ({ key: c.key, label: c.label.pt })),
  }
}

export type ReviewResult =
  | { ok: true; decision: 'discarded' }
  | { ok: true; decision: 'brought'; key: string; kind: 'ITEM' | 'ACTION'; existed: boolean; wasMarked: boolean }
  | { ok: false; status: 403 | 404 | 409 | 422; error: string }

const JA_REVISADA = { ok: false as const, status: 409 as const, error: 'Esta linha já foi revisada.' }

export async function reviewLegacy(admin: SupabaseClient, userId: string, checklistId: string, body: unknown): Promise<ReviewResult> {
  const ok = await canReview(admin, userId)
  if (!ok) return { ok: false, status: 403, error: 'Só o Admin da casa revisa o plano antigo.' }

  const { data: linha, error } = await admin.from('checklists').select(COLS).eq('id', checklistId).eq('profile_id', userId).maybeSingle()
  if (error) throw new Error(`checklists: ${error.message}`)
  if (!linha) return { ok: false, status: 404, error: 'Linha não encontrada.' }
  const legacy = linha as LegacyRow
  if ((await reviewedIds(admin, userId)).has(legacy.id)) return JA_REVISADA

  const action = (body as { action?: unknown } | null)?.action
  if (action === 'discard') {
    const { error: e } = await admin.from('legacy_plan_reviews').insert({ checklist_id: legacy.id, profile_id: userId, decision: 'discarded', decided_by: userId })
    if (e) { if (e.code === '23505') return JA_REVISADA; throw new Error(`legacy_plan_reviews: ${e.message}`) }
    return { ok: true, decision: 'discarded' }
  }
  if (action !== 'bring') return { ok: false, status: 422, error: 'Escolha trazer ou descartar.' }

  const b = parseBring(body, legacy.item_name)
  if ('error' in b) return { ok: false, status: 422, error: b.error }
  const resourceKey = bringResourceKey(b, legacy)
  const key = planKey({ resourceKey, kitId: null, scenarioId: legacy.scenario_id })
  const existed = ok.planKeys.has(key)

  /*
   * Revisão + linha do Plano numa transação só (`bring_legacy_plan_row`):
   * se a linha do Plano falhar, a revisão também não fica, e o Admin tenta
   * de novo. A chave primária da revisão barra o segundo toque (E25).
   * (Codex P2, PR #45.)
   */
  const { error: e1 } = await admin.rpc('bring_legacy_plan_row', {
    p_checklist_id: legacy.id,
    p_profile_id: userId,
    p_plan_key: key,
    p_requirement: existed ? null : {
      resource_key: resourceKey,
      label: b.label,
      kind: b.kind,
      quantity: Number(legacy.quantity) || 1,
      unit: bringUnit(b, legacy),
      tier: legacy.tier ?? 'ESSENTIAL',
      scenario_id: legacy.scenario_id,
      provenance: splitKitType(legacy.kit_type).provenance,
    },
  })
  if (e1) { if (e1.code === '23505') return JA_REVISADA; throw new Error(`bring_legacy_plan_row: ${e1.message}`) }

  // Já no plano (E24): não pergunta "Ainda tem?" — o item da casa já tem seu estado.
  return { ok: true, decision: 'brought', key, kind: b.kind, existed, wasMarked: !existed && legacy.acquired === true }
}
