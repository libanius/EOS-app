/**
 * As rotas legadas de `/api/checklist` servindo o Plano da casa (HPLAN-T06).
 *
 * Telas antigas (O que falta, Preparação, Checklist, legados) leem e escrevem
 * por aqui. A forma da resposta continua a mesma — `id`, `canonical_key`,
 * `acquired`, `status`, `kit_type`… — com campos novos ao lado (`kind`,
 * `plan_key`, `by`, `coverage`). O `id` passa a ser a CHAVE do item no Plano
 * da casa (codificada), não o id de uma linha: o item pode ter linhas em várias
 * contas, e a tela só precisa de um identificador estável para devolver.
 *
 * Ids antigos (uuid de linha, de resposta em cache) continuam aceitos:
 * `resolvePlanKey` acha a chave a partir da linha, se ela for da casa.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { legacyFromStatus } from './acquisition'
import { legacyKitType } from './requirements-read'
import type { HousePlanItem } from './household-plan'
import { planKey } from './household-plan'
import type { HousePlanResponse } from './household-plan-server'
import type { PlanOp } from './household-plan-write'

export function toLegacyId(key: string): string {
  return encodeURIComponent(key)
}

/** `id` da rota legada → chave do Plano. Uuid de linha antigo vira chave pela linha. */
export async function resolvePlanKey(admin: SupabaseClient, accountIds: string[], id: string): Promise<string | null> {
  let decoded = id
  try { decoded = decodeURIComponent(id) } catch { /* fica como veio */ }
  if (decoded.includes('|')) return decoded
  const { data, error } = await admin
    .from('requirements')
    .select('resource_key, kit_id, scenario_id')
    .eq('id', decoded)
    .in('profile_id', accountIds)
    .maybeSingle()
  if (error || !data) return null
  return planKey({ resourceKey: data.resource_key, kitId: data.kit_id, scenarioId: data.scenario_id })
}

export function legacyItem(item: HousePlanItem, kitSlug: string | null, shared: boolean) {
  return {
    id: toLegacyId(item.key),
    plan_key: item.key,
    scenario_id: item.row.scenarioId,
    kit_type: legacyKitType(kitSlug, item.provenance),
    kit_slug: kitSlug,
    provenance: item.provenance,
    canonical_key: item.resourceKey,
    item_name: item.label,
    tier: item.row.tier ?? 'ESSENTIAL',
    quantity: Number(item.row.quantity) || 0,
    unit: item.row.unit,
    acquired: legacyFromStatus(item.status),
    acquired_at: null as null,
    status: item.status,
    shared,
    kind: item.kind,
    by: item.by,
    coverage: item.coverage,
  }
}

/** A resposta de `GET /api/checklist` a partir do Plano da casa. */
export async function legacyChecklist(admin: SupabaseClient, plan: HousePlanResponse) {
  if (!plan.known) return { items: [], known: false, my_role: null }
  const accountIds = plan.accountIds
  const kitIds = Array.from(new Set(plan.items.map(i => i.row.kitId).filter((k): k is string => Boolean(k))))
  const slugPorId = new Map<string, string>()
  if (kitIds.length) {
    const { data } = await admin.from('kits').select('id, slug').in('id', kitIds).in('profile_id', accountIds)
    for (const k of data ?? []) slugPorId.set(k.id as string, k.slug as string)
  }
  const vezes = new Map<string, number>()
  for (const i of plan.items) vezes.set(i.resourceKey, (vezes.get(i.resourceKey) ?? 0) + 1)
  return {
    known: true,
    my_role: plan.myRole,
    items: plan.items.map(i => legacyItem(i, i.row.kitId ? slugPorId.get(i.row.kitId) ?? null : null, (vezes.get(i.resourceKey) ?? 0) > 1)),
  }
}

/**
 * O `status` que a tela legada manda no PATCH vira qual operação do Plano.
 * `null` = a transição não existe para esse item.
 */
export function opForLegacyStatus(item: Pick<HousePlanItem, 'kind' | 'status'>, to: string): PlanOp | null {
  if (to === 'not_applicable') return 'not_applicable'
  if (to === 'met') return item.kind === 'ITEM' ? 'have' : 'done'
  if (to === 'needed') {
    if (item.status === 'proposed') return 'adopt'
    if (item.status === 'not_applicable') return 'reopen'
    return item.kind === 'ITEM' ? 'need' : 'undone'
  }
  return null
}

/** O toggle legado ({ canonicalKey, acquired }) vira qual operação. */
export function opForToggle(kind: HousePlanItem['kind'], acquired: boolean): PlanOp {
  if (kind === 'ITEM') return acquired ? 'have' : 'need'
  return acquired ? 'done' : 'undone'
}
