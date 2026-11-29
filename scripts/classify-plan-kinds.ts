/**
 * Classificação ITEM / AÇÃO do Plano (HOUSEHOLD-PLAN-001 §3.2, HPLAN-T03).
 *
 *   npx tsx scripts/classify-plan-kinds.ts            simulação a seco (padrão)
 *   npx tsx scripts/classify-plan-kinds.ts --apply    escreve
 *
 * Regra: raiz do catálogo → ITEM; nome livre → AÇÃO. Exceções revisadas pelo
 * dono em `scripts/plan-kind-overrides.json` (ligam um item de nome livre à
 * raiz do catálogo). A decisão está em `lib/plan-kind.ts`, pura e testada.
 *
 * Só muda `kind` e, nas correções do dono, `resource_key`. Não cria, não apaga,
 * não mexe em status. Rodar de novo não muda nada.
 */
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { config } from 'dotenv'
import { createClient } from '@supabase/supabase-js'
import { planKindChanges, type PlanOverride, type PlanRow } from '../lib/plan-kind'

config({ path: '.env.local' })
// Não chamar de `URL`: sombreia o construtor global (Codex P1, PR #40).
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!SUPABASE_URL || !KEY) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}
const APLICAR = process.argv.includes('--apply')
const admin = createClient(SUPABASE_URL, KEY, { auth: { persistSession: false } })

async function main() {
  const raw = JSON.parse(readFileSync(resolve(process.cwd(), 'scripts/plan-kind-overrides.json'), 'utf8')) as Record<string, unknown>
  const overrides = Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith('_'))) as Record<string, PlanOverride>

  const { data, error } = await admin.from('requirements').select('id, resource_key, label, kind')
  if (error) throw new Error(`requirements: ${error.message}`)
  const rows: PlanRow[] = (data ?? []).map(r => ({ id: r.id, resourceKey: r.resource_key, label: r.label, kind: r.kind }))

  const faltando = Object.keys(overrides).filter(id => !rows.some(r => r.id === id))
  if (faltando.length) throw new Error(`Correções para linhas que não existem: ${faltando.join(', ')}`)

  const changes = planKindChanges(rows, overrides)
  console.log(`${APLICAR ? 'APLICANDO' : 'SIMULAÇÃO A SECO'} — ${rows.length} linhas, ${changes.length} mudariam\n`)
  for (const c of changes) {
    console.log(`- ${c.label}\n    ${c.from.kind} ${c.from.resourceKey}  →  ${c.to.kind} ${c.to.resourceKey}  [${c.source}: ${c.why}]`)
  }
  if (!APLICAR) {
    console.log('\nNada foi gravado. Rode com --apply depois da revisão do dono.')
    return
  }
  for (const c of changes) {
    const { error: e } = await admin
      .from('requirements')
      .update({ kind: c.to.kind, resource_key: c.to.resourceKey })
      .eq('id', c.id)
      .eq('kind', c.from.kind)
      .eq('resource_key', c.from.resourceKey)
    if (e) throw new Error(`update ${c.id}: ${e.message}`)
  }
  console.log(`\n${changes.length} linha(s) gravada(s).`)
}

main().catch(e => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
