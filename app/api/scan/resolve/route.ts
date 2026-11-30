/** POST /api/scan/resolve — um código lido → produto, raiz e se está pronto (STOCK-ROOT-001 §4.6). */
import { type NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { enforceAiBudget } from '@/lib/rate-limit'
import { normalizeGtin } from '@/lib/scan-rules'
import { householdKeyFor, serverResolveDeps } from '@/lib/scan-resolve'
import { openAiComplete } from '@/lib/scan-curator'
import { CURATOR_BUDGET, scanResolve, type ScanServiceDeps } from '@/lib/scan-service'
import { logError } from '@/lib/error-log'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

function serviceDeps(admin: SupabaseClient): ScanServiceDeps {
  return {
    resolve: serverResolveDeps(admin),
    complete: openAiComplete,
    curatorBudget: async userId => (await enforceAiBudget(`scan-curator:${userId}`, CURATOR_BUDGET)) === null,
    async insertShared(row) {
      const { data, error } = await admin
        .from('product_codes')
        .upsert(row, { onConflict: 'code', ignoreDuplicates: true })
        .select('code')
      if (error) throw new Error(`product_codes: ${error.message}`)
      return Array.isArray(data) && data.length > 0
    },
  }
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let body: { code?: unknown; format?: unknown; name?: unknown }
  try {
    body = (await req.json()) as typeof body
  } catch {
    return NextResponse.json({ error: 'Corpo inválido.' }, { status: 400 })
  }
  const code = normalizeGtin(body.code, typeof body.format === 'string' ? body.format : null)
  if (!code) return NextResponse.json({ error: 'Código inválido.' }, { status: 422 })

  const admin = createAdminClient()
  if (!admin) return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 503 })

  try {
    const householdKey = await householdKeyFor(admin, auth.user.id)
    const out = await scanResolve(serviceDeps(admin), {
      code,
      name: typeof body.name === 'string' ? body.name : null,
      userId: auth.user.id,
      householdKey,
    })
    return NextResponse.json(out.body, { status: out.http, headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    await logError('api/scan/resolve', e, { userId: auth.user.id })
    return NextResponse.json({ error: 'Falha ao ler o código.' }, { status: 500 })
  }
}
