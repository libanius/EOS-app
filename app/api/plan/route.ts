/** GET /api/plan — o Plano da casa (HOUSEHOLD-PLAN-001 §4.2, HPLAN-T05). */

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { readHousePlan } from '@/lib/household-plan-server'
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
    return NextResponse.json(await readHousePlan(admin, auth.user.id), { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    await logError('api/plan', e, { userId: auth.user.id })
    return NextResponse.json({ error: 'Falha ao ler o plano da casa.' }, { status: 500 })
  }
}
