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
import { loadHouse, StockError } from './inventory-server'
import { housePlan, type HousePlan, type HousePlanItem, type PlanRowInput } from './household-plan'
import type { Holding } from './holdings'

export type HousePlanResponse =
  | ({ known: true; myRole: string | null; items: HousePlanItem[] } & Omit<HousePlan, 'items'>)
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
  updated_at: string
}

/**
 * O papel de quem pede na casa. `null` = mora sozinho (E18): a casa é ele.
 * Lê o papel no círculo onde ele CONFIRMOU morar — o mesmo de `getHousehold`.
 */
async function myRole(admin: SupabaseClient, userId: string, accounts: number): Promise<string | null> {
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

export async function readHousePlan(admin: SupabaseClient, userId: string): Promise<HousePlanResponse> {
  let house
  try {
    house = await loadHouse(admin, userId)
  } catch (e) {
    // Casa não lida: nunca um plano inventado (E10). A tela mostra "não medido".
    if (e instanceof StockError && e.status === 503) return { known: false, pct: null, items: null, myRole: null }
    throw e
  }

  const { data, error } = await admin
    .from('requirements')
    .select('id, profile_id, resource_key, label, kind, status, quantity, unit, kit_id, scenario_id, location_scope_id, provenance, updated_at')
    .in('profile_id', house.accountIds)
  if (error) throw new Error(`requirements: ${error.message}`)

  const rows: PlanRowInput[] = ((data ?? []) as RequirementDbRow[]).map(r => ({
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
    updatedAt: r.updated_at,
  }))

  const holdings: Holding[] = house.items.map(i => ({
    locationId: i.locationId,
    resourceKey: i.resourceKey,
    label: i.label,
    kind: i.kind,
    quantity: i.quantity,
    unit: i.unit,
  }))

  const plan = housePlan({
    rows,
    holdings,
    locations: house.locations,
    homeRootIds: house.homeRootIds,
    names: house.names,
    me: userId,
  })

  return { known: true, myRole: await myRole(admin, userId, house.accountIds.length), ...plan }
}
