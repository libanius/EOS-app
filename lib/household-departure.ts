/**
 * Saída de um morador (HOUSEHOLD-PLAN-001 §3.7, §4.5, HPLAN-T07).
 *
 *   1. `recordDeparture` roda ANTES de a conta deixar de estar `confirmed`:
 *      retrata os itens dela que estavam em qualquer Casa da casa, fora de
 *      mochilas pessoais (`departureSnapshot`, T04). Depois da saída, ninguém
 *      da casa consegue mais ler as linhas dela — por isso o retrato.
 *   2. Os itens saem da soma da casa na hora, sozinhos: a conta dela deixa de
 *      ser confirmada. A autonomia cai, nunca sobe (regra 7).
 *   3. O Admin decide cada item: `stays` passa o item para a conta DELE, na
 *      Casa dele (D-P5); `goes` não muda nada.
 *
 * Mochilas pessoais e o que está nelas vão com a pessoa sem pergunta (D-P3).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { departureSnapshot, type HouseLocationInput } from './household-plan'
import {
  acquireStockLock,
  defaultHomeOf,
  ensureDefaultHome,
  loadHouse,
  reconcileAccount,
  recomputeAccount,
  releaseStockLock,
} from './inventory-server'
import { logError } from './error-log'

/**
 * Retrata os itens de quem está saindo. Nunca derruba a saída: falha é
 * registrada e a pessoa sai do mesmo jeito (sair é direito dela; o retrato
 * é conveniência do Admin).
 */
export async function recordDeparture(admin: SupabaseClient, circleId: string, departedId: string): Promise<number> {
  try {
    const { data: membro } = await admin
      .from('circle_members')
      .select('household_status')
      .eq('circle_id', circleId)
      .eq('user_id', departedId)
      .maybeSingle()
    // Só quem MORA na casa leva itens dela. Membro do círculo que não mora
    // nunca teve itens somados.
    if (membro?.household_status !== 'confirmed') return 0

    const house = await loadHouse(admin, departedId)
    if (house.accountIds.length <= 1) return 0 // morava sozinha: não há casa para deixar

    const items = departureSnapshot(
      house.items.map(i => ({ id: i.id, profileId: i.profileId, locationId: i.locationId, label: i.label, quantity: i.quantity, unit: i.unit })),
      house.locations as HouseLocationInput[],
      departedId,
    )
    if (!items.length) return 0

    const { error } = await admin.from('household_departure_items').upsert(
      items.map(i => ({ circle_id: circleId, departed_id: departedId, holding_id: i.id, label: i.label, quantity: i.quantity, unit: i.unit })),
      { onConflict: 'departed_id,holding_id', ignoreDuplicates: true },
    )
    if (error) throw new Error(`household_departure_items: ${error.message}`)
    return items.length
  } catch (e) {
    await logError('household-departure:record', e, { userId: departedId, context: { circleId } })
    return 0
  }
}

/** O círculo da casa em que o Admin mora, e se ele é Admin lá. */
async function adminCircle(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await admin
    .from('circle_members')
    .select('circle_id, role')
    .eq('user_id', userId)
    .eq('household_status', 'confirmed')
    .maybeSingle()
  return data?.role === 'Admin' ? (data.circle_id as string) : null
}

export type PendingDeparture = {
  id: string
  departedId: string
  departedName: string
  label: string
  quantity: number
  unit: string | null
  createdAt: string
}

/**
 * O que o Admin tem para decidir. `null` = quem pede não é Admin da casa.
 *
 * E13: quem saiu e voltou a confirmar antes da decisão — os pendentes dela
 * somem (e são apagados): os itens já voltaram a contar com a conta dela.
 */
export async function pendingDepartures(admin: SupabaseClient, userId: string): Promise<PendingDeparture[] | null> {
  const circleId = await adminCircle(admin, userId)
  if (!circleId) return null

  const { data, error } = await admin
    .from('household_departure_items')
    .select('id, departed_id, label, quantity, unit, created_at')
    .eq('circle_id', circleId)
    .eq('decision', 'pending')
    .order('created_at', { ascending: true })
  if (error) throw new Error(`household_departure_items: ${error.message}`)
  const rows = (data ?? []) as Array<{ id: string; departed_id: string; label: string; quantity: number | string; unit: string | null; created_at: string }>
  if (!rows.length) return []

  const ids = Array.from(new Set(rows.map(r => r.departed_id)))
  const [{ data: voltaram }, { data: perfis }] = await Promise.all([
    admin.from('circle_members').select('user_id').eq('circle_id', circleId).eq('household_status', 'confirmed').in('user_id', ids),
    admin.from('profiles').select('id, name').in('id', ids),
  ])
  const deVolta = new Set(((voltaram ?? []) as Array<{ user_id: string }>).map(v => v.user_id))
  if (deVolta.size) {
    await admin.from('household_departure_items').delete().eq('circle_id', circleId).eq('decision', 'pending').in('departed_id', Array.from(deVolta))
  }
  const nomes = new Map(((perfis ?? []) as Array<{ id: string; name: string | null }>).map(p => [p.id, p.name ?? '']))

  return rows
    .filter(r => !deVolta.has(r.departed_id))
    .map(r => ({
      id: r.id,
      departedId: r.departed_id,
      departedName: nomes.get(r.departed_id) ?? '',
      label: r.label,
      quantity: Number(r.quantity) || 0,
      unit: r.unit,
      createdAt: r.created_at,
    }))
}

export type DecideResult =
  | { ok: true }
  | { ok: false; status: 403 | 404 | 409; error: string }

/**
 * Decide um item (§3.7, E12, E14).
 *
 * `stays`: o item passa para a conta do Admin, na Casa dele, e as duas contas
 * têm `resource_inventory` recalculado — com as duas travadas, e cada uma
 * reconciliada ANTES da mudança (E24 do INVENTORY-001: o número de hoje nunca
 * é trocado pelo de agosto; reconciliar depois recriaria o item na conta dela).
 */
export async function decideDeparture(
  admin: SupabaseClient,
  userId: string,
  itemId: string,
  decision: 'stays' | 'goes',
): Promise<DecideResult> {
  const circleId = await adminCircle(admin, userId)
  if (!circleId) return { ok: false, status: 403, error: 'Só o Admin da casa decide o que fica.' }

  const { data: linha } = await admin
    .from('household_departure_items')
    .select('id, departed_id, holding_id, decision, decided_by')
    .eq('id', itemId)
    .eq('circle_id', circleId)
    .maybeSingle()
  if (!linha) return { ok: false, status: 404, error: 'Item não encontrado.' }
  if (linha.decision !== 'pending') return { ok: false, status: 409, error: 'Este item já foi decidido.' }

  const departedId = linha.departed_id as string
  const token = decision === 'stays' ? await acquireStockLock(admin, [userId, departedId].sort()) : null
  try {
    if (decision === 'stays') {
      await reconcileAccount(admin, await loadHouse(admin, userId), userId)
      await reconcileAccount(admin, await loadHouse(admin, departedId), departedId)
    }

    // Marca primeiro, condicionado a ainda estar pendente: dois Admins juntos,
    // só o primeiro vence (E14).
    const { data: marcado, error: e1 } = await admin
      .from('household_departure_items')
      .update({ decision, decided_by: userId, decided_at: new Date().toISOString() })
      .eq('id', itemId)
      .eq('decision', 'pending')
      .select('id')
    if (e1) throw new Error(`household_departure_items: ${e1.message}`)
    if (!marcado?.length) return { ok: false, status: 409, error: 'Este item já foi decidido.' }

    if (decision === 'stays') {
      const casa = await loadHouse(admin, userId)
      const destino = defaultHomeOf(casa, userId) ?? (await ensureDefaultHome(admin, userId))
      const { error: e2 } = await admin
        .from('holdings')
        .update({ profile_id: userId, location_id: destino, updated_by: userId })
        .eq('id', linha.holding_id as string)
        .eq('profile_id', departedId)
      if (e2) throw new Error(`holdings: ${e2.message}`)
      await recomputeAccount(admin, await loadHouse(admin, userId), userId)
      await recomputeAccount(admin, await loadHouse(admin, departedId), departedId)
    }
    return { ok: true }
  } finally {
    if (token) await releaseStockLock(admin, token)
  }
}
