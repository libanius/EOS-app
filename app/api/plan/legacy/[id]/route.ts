/**
 * POST /api/plan/legacy/{id} — trazer para o Plano ou descartar uma linha do plano antigo.
 * Corpo: { action: 'bring', kind: 'ITEM'|'ACTION', root?, label? } ou { action: 'discard' }.
 * HOUSEHOLD-PLAN-001 §3.8a, §4.7.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { reviewLegacy } from '@/lib/legacy-plan'
import { StockError } from '@/lib/inventory-server'
import { logError } from '@/lib/error-log'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Linha não encontrada.' }, { status: 404 })
  const admin = createAdminClient()
  if (!admin) return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 503 })
  try {
    const r = await reviewLegacy(admin, auth.user.id, id, await req.json().catch(() => ({})))
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status })
    return NextResponse.json(r)
  } catch (e) {
    if (e instanceof StockError) return NextResponse.json({ error: e.message }, { status: e.status })
    await logError('api/plan/legacy:review', e, { userId: auth.user.id, context: { id } })
    return NextResponse.json({ error: 'Não foi possível gravar.' }, { status: 500 })
  }
}
