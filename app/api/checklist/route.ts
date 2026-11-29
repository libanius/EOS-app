/**
 * GET /api/checklist — o Plano DA CASA na forma legada (HPLAN-T06).
 *
 * Desde o cutover (D-176) vinha de `requirements` da conta logada; agora vem
 * do Plano da casa (`readHousePlan`), o mesmo que o World lê em `/api/plan`.
 * A forma é a mesma de antes, com `kind`, `plan_key`, `by` e `coverage` ao
 * lado. O `id` é a chave do item no Plano (ver `lib/plan-legacy.ts`).
 */
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { readHousePlan } from '@/lib/household-plan-server'
import { legacyChecklist } from '@/lib/plan-legacy'
import { StockError } from '@/lib/inventory-server'
import { logError } from '@/lib/error-log'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  if (!admin) return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 503 })
  try {
    const plan = await readHousePlan(admin, user.id)
    return NextResponse.json(await legacyChecklist(admin, plan), { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    if (e instanceof StockError) return NextResponse.json({ error: e.message }, { status: e.status })
    await logError('api/checklist', e, { userId: user.id })
    return NextResponse.json({ error: 'Falha ao ler o plano da casa.' }, { status: 500 })
  }
}
