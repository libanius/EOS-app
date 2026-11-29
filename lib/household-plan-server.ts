/**
 * Leitura do Plano da casa no servidor (HOUSEHOLD-PLAN-001 §4.2, HPLAN-T05).
 *
 * `requirements` e `holdings` têm RLS `profile_id = auth.uid()`: a tela não
 * consegue ler a linha de quem mora junto, e corretamente. Por isso a leitura
 * usa o service role — DEPOIS de montar a casa por `loadHouse`, que só inclui
 * contas que confirmaram morar juntas (D-123).
 *
 * Quem decide é `lib/household-plan.ts`. Este arquivo só busca e entrega.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { loadHouse, StockError, type House } from './inventory-server'
import { housePlan, type HousePlan, type HousePlanItem, type PlanRowInput } from './household-plan'
import type { Holding } from './holdings'
import { createAdminClient } from './supabase/admin'

export type HousePlanResponse =
  | ({ known: true; myRole: string | null; accountIds: string[]; items: HousePlanItem[] } & Omit<HousePlan, 'items'>)
  | { known: false; pct: null; items: null; myRole: null }

type RequirementDbRow = {
  id: string
  profile_id: string
  resource_key: string
  label: string
  kind: 'ITEM' | 'ACTION' | null
  status: PlanRowInput['status']
  quantity: number | string | null
  unit: string | null
  kit_id: string | null
  scenario_id: string | null
  location_scope_id: string | null
  provenance: PlanRowInput['provenance']
  provenance_ref: string | null
  tier: PlanRowInput['tier']
  updated_at: string
}

/**
 * O papel de quem pede na casa. `null` = mora sozinho (E18): a casa é ele.
 * Lê o papel no círculo onde ele CONFIRMOU morar — o mesmo de `getHousehold`.
 */
export async function myRole(admin: SupabaseClient, userId: string, accounts: number): Promise<string | null> {
  if (accounts <= 1) return null
  const { data, error } = await admin
    .from('circle_members')
    .select('role')
    .eq('user_id', userId)
    .eq('household_status', 'confirmed')
    .maybeSingle()
  if (error) throw new Error(`circle_members: ${error.message}`)
  // Mora com alguém mas o papel não veio: o lado seguro é ver, não editar.
  return (data?.role as string | undefined) ?? 'Viewer'
}

/** As linhas de `requirements` de todas as contas da casa, já no formato do Plano. */
export async function readHouseRows(admin: SupabaseClient, accountIds: string[]): Promise<PlanRowInput[]> {
  const { data, error } = await admin
    .from('requirements')
    .select('id, profile_id, resource_key, label, kind, status, quantity, unit, kit_id, scenario_id, location_scope_id, provenance, provenance_ref, tier, updated_at')
    .in('profile_id', accountIds)
  if (error) throw new Error(`requirements: ${error.message}`)

  return ((data ?? []) as RequirementDbRow[]).map(r => ({
    id: r.id,
    profileId: r.profile_id,
    resourceKey: r.resource_key,
    label: r.label,
    kind: r.kind === 'ACTION' ? 'ACTION' : 'ITEM',
    status: r.status,
    quantity: r.quantity === null ? null : Number(r.quantity),
    unit: r.unit,
    kitId: r.kit_id,
    scenarioId: r.scenario_id,
    locationScopeId: r.location_scope_id,
    provenance: r.provenance,
    provenanceRef: r.provenance_ref,
    tier: r.tier,
    updatedAt: r.updated_at,
  }))
}

/** A casa no formato que `housePlan` lê. */
export function houseHoldings(house: House): Holding[] {
  return house.items.map(i => ({
    locationId: i.locationId,
    resourceKey: i.resourceKey,
    label: i.label,
    kind: i.kind,
    quantity: i.quantity,
    unit: i.unit,
  }))
}

export async function readHousePlan(admin: SupabaseClient, userId: string): Promise<HousePlanResponse> {
  let house: House
  try {
    house = await loadHouse(admin, userId)
  } catch (e) {
    // Casa não lida: nunca um plano inventado (E10). A tela mostra "não medido".
    if (e instanceof StockError && e.status === 503) return { known: false, pct: null, items: null, myRole: null }
    throw e
  }
  const rows = await readHouseRows(admin, house.accountIds)

  const plan = housePlan({
    rows,
    holdings: houseHoldings(house),
    locations: house.locations,
    homeRootIds: house.homeRootIds,
    names: house.names,
    me: userId,
  })

  return { known: true, myRole: await myRole(admin, userId, house.accountIds.length), accountIds: house.accountIds, ...plan }
}

/**
 * Status de uma linha NOVA do Plano criada por quem pede (save-items, generate).
 * Viewer propõe, não adota (§3.4): o que ele salva entra como `proposed`.
 * Lê só a própria linha de `circle_members` — o cliente comum alcança.
 */
export async function newRowStatusFor(db: SupabaseClient, userId: string): Promise<'needed' | 'proposed'> {
  const { data } = await db
    .from('circle_members')
    .select('role')
    .eq('user_id', userId)
    .eq('household_status', 'confirmed')
    .maybeSingle()
  return data?.role === 'Viewer' ? 'proposed' : 'needed'
}

/**
 * Viewer só propõe item NOVO: se a raiz já está no Plano da casa, a linha
 * dele (que vale por ser a mais recente) rebaixaria um item adotado para
 * proposta. Devolve as linhas que podem ser gravadas.
 */
export async function onlyNewForViewer<T extends { canonical_key: string }>(userId: string, rows: T[]): Promise<T[]> {
  const admin = createAdminClient()
  if (!admin) return []
  const plan = await readHousePlan(admin, userId)
  if (!plan.known) return []
  const existentes = new Set(plan.items.map(i => i.resourceKey))
  return rows.filter(r => !existentes.has(r.canonical_key))
}
