/** POST /api/scan/commit — grava a lista do scanner no Estoque (STOCK-ROOT-001 §4.7). */
import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { defaultHomeOf, isHouseLocation, serializeHouse, StockError, withStockWrite } from '@/lib/inventory-server'
import { stockRoute } from '@/lib/inventory-route'
import { enforceRateLimit } from '@/lib/rate-limit'
import { householdKeyFor, serverResolveDeps, type SharedRow } from '@/lib/scan-resolve'
import { COMMITS_PER_MINUTE, CommitForbidden, parseCommit, planCommit, recomputeShared, type CommitPlan, type RecomputeDeps, type SharedVersion } from '@/lib/scan-commit'
import { logError } from '@/lib/error-log'
import type { HouseholdChoice } from '@/lib/scan-rules'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function readMemory(admin: SupabaseClient, codes: string[]) {
  const products = new Map<string, SharedRow>()
  const choices = new Map<string, HouseholdChoice[]>()
  if (!codes.length) return { products, choices }
  const deps = serverResolveDeps(admin)
  for (const code of codes) {
    const p = await deps.readShared(code)
    if (p) products.set(code, p)
  }
  const { data, error } = await admin
    .from('household_product_choices')
    .select('household_key, code, root_key, food_type')
    .in('code', codes)
  if (error) throw new Error(`household_product_choices: ${error.message}`)
  for (const r of (data ?? []) as Array<HouseholdChoice & { code: string }>) {
    const list = choices.get(r.code) ?? []
    list.push({ household_key: r.household_key, root_key: r.root_key, food_type: r.food_type })
    choices.set(r.code, list)
  }
  return { products, choices }
}

async function execute(admin: SupabaseClient, plan: CommitPlan, userId: string): Promise<Map<string, string>> {
  const ids = new Map<string, string>()
  if (plan.insertProducts.length) {
    const { error } = await admin.from('product_codes').upsert(plan.insertProducts, { onConflict: 'code', ignoreDuplicates: true })
    if (error) throw new Error(`product_codes insert: ${error.message}`)
  }
  for (const h of plan.insertHoldings) {
    const { tempId, ...row } = h
    const { data, error } = await admin
      .from('holdings')
      .insert({ ...row, created_by: userId, updated_by: userId })
      .select('id')
      .single()
    if (error) throw new Error(`holdings insert: ${error.message}`)
    ids.set(tempId, (data as { id: string }).id)
  }
  for (const u of plan.updateHoldings) {
    const { error } = await admin.from('holdings').update({ quantity: u.quantity, updated_by: userId }).eq('id', u.id)
    if (error) throw new Error(`holdings update: ${error.message}`)
  }
  if (plan.upsertChoices.length) {
    const rows = plan.upsertChoices.map(c => ({ ...c, decided_at: new Date().toISOString() }))
    const { error } = await admin.from('household_product_choices').upsert(rows, { onConflict: 'household_key,code' })
    if (error) throw new Error(`household_product_choices upsert: ${error.message}`)
  }
  for (const code of plan.recomputeCodes) {
    const r = await recomputeShared(recomputeDeps(admin), code)
    // A escolha da casa já está gravada; a próxima gravação daquele código recalcula de novo.
    if (r === 'GAVE_UP') await logError('api/scan/commit:recompute', new Error('product_codes mudou 3 vezes seguidas'), { userId, context: { code } })
  }
  return ids
}

function recomputeDeps(admin: SupabaseClient): RecomputeDeps {
  return {
    async read(code) {
      const [p, c] = await Promise.all([
        admin.from('product_codes').select('root_key, food_type, confirmations, updated_at').eq('code', code).maybeSingle(),
        admin.from('household_product_choices').select('household_key, root_key, food_type').eq('code', code),
      ])
      if (p.error) throw new Error(`product_codes: ${p.error.message}`)
      if (c.error) throw new Error(`household_product_choices: ${c.error.message}`)
      const e = p.data as (SharedVersion & { confirmations: number | string }) | null
      return {
        entry: e ? { ...e, confirmations: Number(e.confirmations ?? 0) } : null,
        choices: (c.data ?? []) as HouseholdChoice[],
      }
    },
    async write(code, version, next) {
      const { data, error } = await admin
        .from('product_codes')
        .update({ ...next, updated_at: new Date().toISOString() })
        .eq('code', code)
        .eq('updated_at', version)
        .select('code')
      if (error) throw new Error(`product_codes update: ${error.message}`)
      return Array.isArray(data) && data.length > 0
    },
  }
}

export async function POST(req: Request) {
  return stockRoute(req, 'api/scan/commit', async ({ userId, admin, body }) => {
    const rl = await enforceRateLimit(`scan-commit:${userId}`, { limit: COMMITS_PER_MINUTE, windowSeconds: 60 })
    if (!rl.success) return NextResponse.json({ error: 'Muitas gravações seguidas. Tente daqui a pouco.' }, { status: 429 })

    const parsed = parseCommit(body)
    if (!parsed.ok) throw new StockError(parsed.status, parsed.error)
    const request = parsed.value

    const householdKey = await householdKeyFor(admin, userId)
    const codes = Array.from(new Set(request.lines.map(l => l.code).filter((c): c is string => !!c)))
    const { products, choices } = await readMemory(admin, codes)

    const { result, house } = await withStockWrite(
      admin,
      userId,
      h => (request.mode === 'in' ? [userId] : h.accountIds),
      async h => {
        const locationId = request.locationId ?? defaultHomeOf(h, userId)
        if (!locationId || !isHouseLocation(h, locationId)) throw new StockError(403, 'Lugar fora da sua casa.')
        let plan: CommitPlan
        try {
          plan = planCommit({
            request, locationId, userId, householdKey, products, choices, locations: h.locations,
            items: h.items.map(i => ({
              id: i.id, profileId: i.profileId, locationId: i.locationId, resourceKey: i.resourceKey,
              barcode: i.barcode ?? null, quantity: i.quantity, unit: i.unit, foodType: i.foodType, label: i.label,
            })),
          })
        } catch (e) {
          if (e instanceof CommitForbidden) throw new StockError(403, e.message)
          throw e
        }
        const ids = await execute(admin, plan, userId)
        return {
          written: plan.written.map(w => ({ ...w, holdingId: ids.get(w.holdingId) ?? w.holdingId })),
          pending: plan.pending,
        }
      },
    )

    return NextResponse.json({ ...result, house: serializeHouse(house) })
  })
}
