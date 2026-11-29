/** Resposta HTTP comum das escritas do Plano (HPLAN-T06). */
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { logError } from '@/lib/error-log'
import { StockError, writePlan, type PlanEdit, type PlanOp } from '@/lib/household-plan-write'

export async function planWriteResponse(
  key: string,
  op: PlanOp,
  body: { edit?: PlanEdit; quantity?: number; lang?: 'pt' | 'en' } = {},
): Promise<NextResponse> {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  if (!admin) return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 503 })
  try {
    const r = await writePlan(admin, auth.user.id, key, op, body)
    if (!r.ok) return NextResponse.json({ error: r.error, covering: r.covering }, { status: r.status })
    return NextResponse.json({ ok: true, item: r.item })
  } catch (e) {
    if (e instanceof StockError) return NextResponse.json({ error: e.message }, { status: e.status })
    await logError('api/plan:write', e, { userId: auth.user.id, context: { key, op } })
    return NextResponse.json({ error: 'Não foi possível gravar.' }, { status: 500 })
  }
}
