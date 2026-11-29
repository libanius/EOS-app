/** GET /api/household/departures — o que quem saiu deixou na Casa, para o Admin decidir (HOUSEHOLD-PLAN-001 §4.5). */
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { pendingDepartures } from '@/lib/household-departure'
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
    const items = await pendingDepartures(admin, auth.user.id)
    if (items === null) return NextResponse.json({ error: 'Só o Admin da casa vê esta lista.' }, { status: 403 })
    return NextResponse.json({ items }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    await logError('api/household/departures', e, { userId: auth.user.id })
    return NextResponse.json({ error: 'Falha ao ler.' }, { status: 500 })
  }
}
