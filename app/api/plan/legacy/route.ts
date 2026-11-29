/** GET /api/plan/legacy — linhas do plano antigo à espera da revisão do Admin (HOUSEHOLD-PLAN-001 §3.8a, §4.7). */
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { legacyReviewList } from '@/lib/legacy-plan'
import { StockError } from '@/lib/inventory-server'
import { logError } from '@/lib/error-log'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const admin = createAdminClient()
  if (!admin) return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 503 })
  try {
    const list = await legacyReviewList(admin, auth.user.id)
    if (!list) return NextResponse.json({ error: 'Só o Admin da casa revisa o plano antigo.' }, { status: 403 })
    return NextResponse.json(list, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    if (e instanceof StockError) return NextResponse.json({ error: e.message }, { status: e.status })
    await logError('api/plan/legacy', e, { userId: auth.user.id })
    return NextResponse.json({ error: 'Falha ao ler.' }, { status: 500 })
  }
}
