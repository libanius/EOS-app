/** POST /api/household/departures/{id} — `{ decision: 'stays' | 'goes' }`, só Admin (HOUSEHOLD-PLAN-001 §4.5). */
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { decideDeparture } from '@/lib/household-departure'
import { StockError } from '@/lib/inventory-server'
import { logError } from '@/lib/error-log'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { decision?: unknown } | null
  if (body?.decision !== 'stays' && body?.decision !== 'goes') {
    return NextResponse.json({ error: 'decision deve ser stays ou goes.' }, { status: 400 })
  }
  const admin = createAdminClient()
  if (!admin) return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 503 })
  try {
    const r = await decideDeparture(admin, auth.user.id, id, body.decision)
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status })
    return NextResponse.json({ ok: true })
  } catch (e) {
    if (e instanceof StockError) return NextResponse.json({ error: e.message }, { status: e.status })
    await logError('api/household/departures:decide', e, { userId: auth.user.id, context: { id } })
    return NextResponse.json({ error: 'Não foi possível gravar.' }, { status: 500 })
  }
}
