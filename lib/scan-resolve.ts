/**
 * A cadeia de um código no servidor (STOCK-ROOT-001 §3.6, §4.5; v1.2, D-249).
 *
 * memória da casa → memória do EOS → bancos públicos (com limites e cache curto).
 * O curador e a gravação na memória do EOS vêm na ROOT-T04, que chama isto.
 * As dependências entram por parâmetro para a regra ser testada sem rede.
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import { resolveOrder, type Bank } from './scan-rules'
import { askBank, type BankAnswer, type BankProduct } from './scan-banks'

/* ── Tipos ─────────────────────────────────────────────────────────────── */

export type SharedRow = {
  code: string
  name: string
  brand: string | null
  package_qty: number | null
  package_unit: string | null
  root_key: string
  generic_name: string | null
  food_type: string | null
  is_medicine: boolean
  image_url: string | null
  image_credit: string | null
  source: string
  confidence: number | null
  confirmations: number
}

export type ChoiceRow = { root_key: string; food_type: string | null }

export type ResolveOutcome =
  | { kind: 'HOUSEHOLD'; choice: ChoiceRow; shared: SharedRow }
  | { kind: 'SHARED'; shared: SharedRow }
  | { kind: 'FOUND'; product: BankProduct }
  | { kind: 'NOT_FOUND' }
  | { kind: 'PENDING' }
  | { kind: 'LIMITED' }

export type Limit = { limit: number; windowSeconds: number }

export type ResolveDeps = {
  readChoice: (householdKey: string, code: string) => Promise<ChoiceRow | null>
  readShared: (code: string) => Promise<SharedRow | null>
  /** Consome uma unidade do contador; `true` = ainda dentro do limite. */
  consume: (key: string, limit: Limit) => Promise<boolean>
  ask: (bank: Bank, code: string) => Promise<BankAnswer>
  now: () => number
}

/* ── Limites (§4.5) ────────────────────────────────────────────────────── */

const MIN = 60
const DAY = 86_400

export const ACCOUNT_LIMITS: Limit[] = [
  { limit: 100, windowSeconds: DAY },
  { limit: 20, windowSeconds: MIN },
]

export const BANK_LIMITS: Record<Bank, Limit[]> = {
  OFF: [{ limit: 90, windowSeconds: MIN }],
  OPENFDA: [{ limit: 900, windowSeconds: DAY }, { limit: 200, windowSeconds: MIN }],
  UPCITEMDB: [{ limit: 95, windowSeconds: DAY }, { limit: 6, windowSeconds: MIN }],
}

/** Todas as janelas, a mais longa primeiro (o dia acabado não gasta o minuto). */
async function within(deps: ResolveDeps, key: string, limits: Limit[]): Promise<boolean> {
  for (const l of limits) {
    if (!(await deps.consume(`${key}:${l.windowSeconds}`, l))) return false
  }
  return true
}

/* ── Cache curto (§4.5 passo 6) ────────────────────────────────────────── */

export const CACHE_TTL_MS = 15 * 60_000
export const CACHE_MAX = 500

type Cached = { at: number; answer: { kind: 'FOUND'; product: BankProduct } | { kind: 'NOT_FOUND' } }
const cache = new Map<string, Cached>()

export function clearBankCache(): void {
  cache.clear()
}

function cacheGet(code: string, now: number): Cached['answer'] | null {
  const c = cache.get(code)
  if (!c) return null
  if (now - c.at > CACHE_TTL_MS) {
    cache.delete(code)
    return null
  }
  return c.answer
}

function cachePut(code: string, answer: Cached['answer'], now: number): void {
  cache.delete(code)
  cache.set(code, { at: now, answer })
  while (cache.size > CACHE_MAX) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cache.delete(oldest)
  }
}

/* ── A cadeia ──────────────────────────────────────────────────────────── */

export async function resolveCode(
  deps: ResolveDeps,
  input: { code: string; userId: string; householdKey: string },
): Promise<ResolveOutcome> {
  const { code } = input
  const [choice, shared] = await Promise.all([deps.readChoice(input.householdKey, code), deps.readShared(code)])
  const step = resolveOrder({ code, household: choice && shared ? choice : null, shared, online: true })

  if (step.kind === 'HOUSEHOLD' && choice && shared) return { kind: 'HOUSEHOLD', choice, shared }
  if (step.kind === 'SHARED' && shared) return { kind: 'SHARED', shared }
  if (step.kind !== 'LOOKUP') return { kind: 'PENDING' }

  const now = deps.now()
  const hit = cacheGet(code, now)
  if (hit) return hit

  if (!(await within(deps, `scan-bank:acct:${input.userId}`, ACCOUNT_LIMITS))) return { kind: 'LIMITED' }

  let unavailable = false
  let limited = false
  for (const bank of step.banks) {
    if (!(await within(deps, `scan-bank:${bank}`, BANK_LIMITS[bank]))) { limited = true; continue } // LIMITED do EOS
    const a = await deps.ask(bank, code)
    if (a.status === 'FOUND') {
      const found = { kind: 'FOUND' as const, product: a.product }
      cachePut(code, found, deps.now())
      return found
    }
    if (a.status === 'UNAVAILABLE') unavailable = true
    if (a.status === 'LIMITED') limited = true
  }
  if (unavailable) return { kind: 'PENDING' }
  const nf = { kind: 'NOT_FOUND' as const }
  // Só "ninguém conhece" de verdade entra no cache: um banco pulado por limite
  // pode conhecer o código quando o limite voltar (Codex P2, PR #50).
  if (!limited) cachePut(code, nf, deps.now())
  return nf
}

/* ── Servidor: a casa e as dependências reais ──────────────────────────── */

/** `circle:<id>` do círculo onde mora (confirmado), ou `user:<id>` de quem mora sozinho. */
export async function householdKeyFor(admin: SupabaseClient, userId: string): Promise<string> {
  const { data, error } = await admin
    .from('circle_members')
    .select('circle_id')
    .eq('user_id', userId)
    .eq('household_status', 'confirmed')
    .maybeSingle()
  if (error) throw new Error(`circle_members: ${error.message}`)
  const circle = (data as { circle_id?: string } | null)?.circle_id
  return circle ? `circle:${circle}` : `user:${userId}`
}

const SHARED_COLUMNS =
  'code, name, brand, package_qty, package_unit, root_key, generic_name, food_type, is_medicine, image_url, image_credit, source, confidence, confirmations'

const n = (v: unknown): number | null => (v === null || v === undefined || v === '' ? null : Number(v))

export function serverResolveDeps(admin: SupabaseClient): ResolveDeps {
  return {
    async readChoice(householdKey, code) {
      const { data, error } = await admin
        .from('household_product_choices')
        .select('root_key, food_type')
        .eq('household_key', householdKey)
        .eq('code', code)
        .maybeSingle()
      if (error) throw new Error(`household_product_choices: ${error.message}`)
      return (data as ChoiceRow | null) ?? null
    },
    async readShared(code) {
      const { data, error } = await admin.from('product_codes').select(SHARED_COLUMNS).eq('code', code).maybeSingle()
      if (error) throw new Error(`product_codes: ${error.message}`)
      if (!data) return null
      const r = data as Record<string, unknown>
      return {
        ...(r as unknown as SharedRow),
        package_qty: n(r.package_qty),
        confidence: n(r.confidence),
        confirmations: Number(r.confirmations ?? 0),
      }
    },
    async consume(key, l) {
      const { enforceRateLimit } = await import('./rate-limit')
      const r = await enforceRateLimit(key, { limit: l.limit, windowSeconds: l.windowSeconds })
      return r.success
    },
    ask: (bank, code) => askBank(bank, code, fetch, { OPENFDA_API_KEY: process.env.OPENFDA_API_KEY }),
    now: () => Date.now(),
  }
}
