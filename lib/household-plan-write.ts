/**
 * Escritas no Plano da casa (HOUSEHOLD-PLAN-001 §4.3, HPLAN-T06).
 *
 * Toda escrita passa por aqui, venha de `/api/plan/...` ou das rotas legadas
 * de `/api/checklist`. A ordem é sempre a mesma:
 *
 *   1. montar a casa (`loadHouse`) — casa ilegível = 503, nunca um palpite;
 *   2. montar o Plano da casa e achar o item pela chave (raiz + kit + cenário);
 *   3. conferir o papel (`canDo`, a tabela única do §3.4) e o tipo do item;
 *   4. escrever.
 *
 * ONDE se escreve (§4.3, v1.3):
 *   - mudança de estado ou edição grava na linha DE QUEM AGE (cria se não
 *     existir). A leitura da casa vale a linha mais recente, então a última
 *     palavra aparece com o nome certo ("marcado por Paola");
 *   - "Tenho" de ITEM cria o item no Estoque (§3.3, E16) — o status vem dele;
 *   - apagar tira o item do Plano da casa: apaga a linha de TODAS as contas
 *     (Admin/Editor; mesmo princípio do D-I5, em que a casa toda edita o
 *     estoque). Apagar só a minha linha deixaria o item vivo pela linha dela.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { canDo, housePlan, type HousePlanItem, type PlanAction } from './household-plan'
import { houseHoldings, myRole, readHouseRows } from './household-plan-server'
import { coveringItems } from './inventory'
import {
  defaultHomeOf,
  ensureDefaultHome,
  loadHouse,
  serializeHouse,
  StockError,
  withStockWrite,
} from './inventory-server'
import { catalogEntry, categoryOf, unitsFor } from './resource-catalog'

export type PlanOp =
  | 'adopt'
  | 'not_applicable'
  | 'reopen'
  | 'done'
  | 'undone'
  | 'have'
  | 'need'
  | 'edit'
  | 'delete'

export const PLAN_OPS: PlanOp[] = ['adopt', 'not_applicable', 'reopen', 'done', 'undone', 'have', 'need', 'edit', 'delete']

/** Que permissão do §3.4 cada operação exige. */
const PERMISSAO: Record<PlanOp, PlanAction> = {
  adopt: 'adopt',
  not_applicable: 'not_applicable',
  reopen: 'not_applicable',
  done: 'action_toggle',
  undone: 'action_toggle',
  have: 'stock_write',
  need: 'stock_write',
  edit: 'edit_plan',
  delete: 'edit_plan',
}

export type PlanEdit = {
  label?: string
  quantity?: number
  unit?: string | null
  tier?: 'ESSENTIAL' | 'MODERATE' | 'EXCELLENT'
}

export type PlanWriteResult =
  | { ok: true; item: HousePlanItem | null }
  | { ok: false; status: 400 | 403 | 404 | 409 | 422; error: string; covering?: unknown[] }

const TIERS = ['ESSENTIAL', 'MODERATE', 'EXCELLENT'] as const

/** Valida o corpo de uma edição; `null` = inválido. */
export function parseEdit(body: unknown): PlanEdit | null {
  if (!body || typeof body !== 'object') return null
  const b = body as Record<string, unknown>
  const out: PlanEdit = {}
  if (b.label !== undefined) {
    if (typeof b.label !== 'string' || !b.label.trim()) return null
    out.label = b.label.trim().slice(0, 160)
  }
  if (b.quantity !== undefined) {
    const q = Number(b.quantity)
    if (!Number.isFinite(q) || q < 0) return null
    out.quantity = q
  }
  if (b.unit !== undefined) {
    out.unit = typeof b.unit === 'string' && b.unit.trim() ? b.unit.trim().slice(0, 24) : null
  }
  if (b.tier !== undefined) {
    if (!TIERS.includes(b.tier as (typeof TIERS)[number])) return null
    out.tier = b.tier as PlanEdit['tier']
  }
  return Object.keys(out).length ? out : null
}

/**
 * Grava na linha de quem age (cria se não existir), copiando o item da casa.
 * `resource_key` NUNCA muda: é a raiz que liga o Plano ao Estoque (D-244).
 */
async function writeMyRow(
  admin: SupabaseClient,
  userId: string,
  item: HousePlanItem,
  patch: Record<string, string | number | null>,
): Promise<void> {
  const r = item.row
  let q = admin.from('requirements').select('id').eq('profile_id', userId).eq('resource_key', r.resourceKey)
  q = r.kitId ? q.eq('kit_id', r.kitId) : q.is('kit_id', null)
  q = r.scenarioId ? q.eq('scenario_id', r.scenarioId) : q.is('scenario_id', null)
  const { data: mine, error: readError } = await q.maybeSingle()
  if (readError) throw new Error(`requirements: ${readError.message}`)

  /*
   * O item da casa INTEIRO vai para a linha de quem age, e só então o patch.
   * A casa lê a linha mais recente inteira, sem juntar campos: atualizar só o
   * campo pedido numa linha velha ressuscitaria o nome, a quantidade ou o
   * estado antigos dela (Codex P1, PR #43).
   */
  const casa = {
    label: r.label,
    kind: r.kind,
    status: r.status,
    quantity: r.quantity ?? 1,
    unit: r.unit,
    tier: r.tier ?? 'ESSENTIAL',
    location_scope_id: r.locationScopeId,
    provenance: r.provenance,
    provenance_ref: r.provenanceRef ?? null,
  }
  const now = new Date().toISOString()
  if (mine?.id) {
    const { error } = await admin.from('requirements').update({ ...casa, ...patch, updated_at: now }).eq('id', mine.id).eq('profile_id', userId)
    if (error) throw new Error(`requirements update: ${error.message}`)
    return
  }
  const { error } = await admin.from('requirements').insert({
    profile_id: userId,
    resource_key: r.resourceKey,
    kit_id: r.kitId,
    scenario_id: r.scenarioId,
    ...casa,
    ...patch,
    updated_at: now,
  })
  if (error) throw new Error(`requirements insert: ${error.message}`)
}

/** O estado que cada operação de estado grava, dado o estado atual da casa. */
export function nextStatus(op: PlanOp, item: Pick<HousePlanItem, 'kind' | 'status'>): { to: string } | { error: string; status: 409 | 422 } {
  switch (op) {
    case 'adopt':
      return item.status === 'proposed' ? { to: 'needed' } : { error: 'Só uma proposta pode ser adotada.', status: 409 }
    case 'not_applicable':
      return item.status === 'not_applicable' ? { error: 'Já está como "não se aplica".', status: 409 } : { to: 'not_applicable' }
    case 'reopen':
      return item.status === 'not_applicable' ? { to: 'needed' } : { error: 'Só "não se aplica" pode ser reaberto.', status: 409 }
    case 'done':
      if (item.kind !== 'ACTION') return { error: 'Item físico fica feito pelo estoque: use "Tenho".', status: 422 }
      return item.status === 'needed' || item.status === 'met' ? { to: 'met' } : { error: 'Adote a ação antes de marcar.', status: 409 }
    case 'undone':
      if (item.kind !== 'ACTION') return { error: 'Item físico fica feito pelo estoque.', status: 422 }
      return item.status === 'met' || item.status === 'needed' ? { to: 'needed' } : { error: 'Ação não adotada.', status: 409 }
    default:
      return { error: 'Operação sem estado.', status: 422 }
  }
}

export async function writePlan(
  admin: SupabaseClient,
  userId: string,
  key: string,
  op: PlanOp,
  body: { edit?: PlanEdit; quantity?: number; lang?: 'pt' | 'en' } = {},
): Promise<PlanWriteResult> {
  const house = await loadHouse(admin, userId) // StockError 503 sobe para a rota
  const role = await myRole(admin, userId, house.accountIds.length)
  if (!canDo(role, PERMISSAO[op])) {
    return { ok: false, status: 403, error: 'Quem adota, edita ou apaga é o Admin ou Editor da casa.' }
  }

  const plano = () => readHouseRows(admin, house.accountIds).then(rows =>
    housePlan({ rows, holdings: houseHoldings(house), locations: house.locations, homeRootIds: house.homeRootIds, names: house.names, me: userId }),
  )
  const item = (await plano()).items.find(i => i.key === key)
  if (!item) return { ok: false, status: 404, error: 'Item fora do Plano da casa.' }

  if (op === 'have' || op === 'need') {
    if (item.kind !== 'ITEM') return { ok: false, status: 422, error: 'Ação não vai para o estoque: marque como feita.' }
    if (op === 'need') {
      // "Ainda não tenho" com item na casa não apaga nada sozinho (SIGNAL-002 E5):
      // devolve os itens para a tela perguntar o que remover.
      const covering = coveringItems(house.items, house.locations, house.homeRootIds, item.resourceKey)
      if (covering.length) {
        const view = serializeHouse(house)
        return {
          ok: false,
          status: 409,
          error: 'A casa tem este item no estoque. Remova pelo estoque.',
          covering: view.items.filter(i => covering.some(c => c.id === i.id)),
        }
      }
      return { ok: true, item }
    }
    // "Tenho" (§3.3, E16): cria no estoque; trava a casa inteira, senão dois
    // toques juntos criavam dois itens (mesma regra do Sinal, PR #20).
    const quantidade = Number.isFinite(body.quantity) && (body.quantity as number) > 0 ? (body.quantity as number) : 1
    const linhas = await readHouseRows(admin, house.accountIds)
    await withStockWrite(admin, userId, h => h.accountIds, async stock => {
      /*
       * Dentro da trava, com o estoque RELIDO: se a casa já cobre o item, não
       * cria nada. Sem isto, dois "Tenho" juntos (ou um reenvio) criavam dois
       * itens e inflavam a autonomia (Codex P1, PR #43; mesma regra do Sinal).
       */
      const agora = housePlan({ rows: linhas, holdings: houseHoldings(stock), locations: stock.locations, homeRootIds: stock.homeRootIds, names: stock.names, me: userId })
        .items.find(i => i.key === key)
      if (agora?.coverage?.state === 'covered') return
      const entry = catalogEntry(item.resourceKey)
      const home = defaultHomeOf(stock, userId) ?? (await ensureDefaultHome(admin, userId))
      const { error } = await admin.from('holdings').insert({
        profile_id: userId,
        location_id: home,
        resource_key: item.resourceKey,
        label: entry ? entry.label[body.lang ?? 'pt'] : item.label,
        kind: entry?.kind ?? 'DURABLE',
        quantity: quantidade,
        unit: unitsFor(item.resourceKey)[0],
        category: categoryOf(item.resourceKey),
        provenance: 'MANUAL',
        created_by: userId,
        updated_by: userId,
      })
      if (error) throw new Error(`holdings insert: ${error.message}`)
    })
    const fresh = await loadHouse(admin, userId)
    const rows = await readHouseRows(admin, fresh.accountIds)
    const p = housePlan({ rows, holdings: houseHoldings(fresh), locations: fresh.locations, homeRootIds: fresh.homeRootIds, names: fresh.names, me: userId })
    return { ok: true, item: p.items.find(i => i.key === key) ?? null }
  }

  if (op === 'edit') {
    if (!body.edit) return { ok: false, status: 400, error: 'Nada para editar.' }
    const patch: Record<string, string | number | null> = {}
    if (body.edit.label !== undefined) patch.label = body.edit.label
    if (body.edit.quantity !== undefined) patch.quantity = body.edit.quantity
    if (body.edit.unit !== undefined) patch.unit = body.edit.unit
    if (body.edit.tier !== undefined) patch.tier = body.edit.tier
    await writeMyRow(admin, userId, item, patch)
  } else if (op === 'delete') {
    let q = admin.from('requirements').delete().in('profile_id', house.accountIds).eq('resource_key', item.row.resourceKey)
    q = item.row.kitId ? q.eq('kit_id', item.row.kitId) : q.is('kit_id', null)
    q = item.row.scenarioId ? q.eq('scenario_id', item.row.scenarioId) : q.is('scenario_id', null)
    const { error } = await q
    if (error) throw new Error(`requirements delete: ${error.message}`)
    return { ok: true, item: null }
  } else {
    const next = nextStatus(op, item)
    if ('error' in next) return { ok: false, status: next.status, error: next.error }
    await writeMyRow(admin, userId, item, { status: next.to })
  }

  return { ok: true, item: (await plano()).items.find(i => i.key === key) ?? null }
}

export { StockError }
