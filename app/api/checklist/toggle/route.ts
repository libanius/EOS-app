/**
 * POST /api/checklist/toggle — `{ canonicalKey, acquired }` no Plano DA CASA (HPLAN-T06).
 *
 * A caixinha legada vira operação do Plano, para TODOS os itens da casa com a
 * mesma raiz (o comportamento de sempre: marcar "água" na Bug Out marca na casa):
 *   - AÇÃO: feita / não feita (qualquer morador);
 *   - ITEM: "Tenho" cria o item no estoque (§3.3, E16); desmarcar com item na
 *     casa responde 409 com os itens — tirar do estoque é sempre explícito.
 * Papéis e casa em `lib/household-plan-write.ts`.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { readHousePlan } from '@/lib/household-plan-server'
import { StockError, writePlan } from '@/lib/household-plan-write'
import { opForToggle } from '@/lib/plan-legacy'
import { logError } from '@/lib/error-log'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const body = (await req.json().catch(() => null)) as { canonicalKey?: unknown; acquired?: unknown } | null
  if (!body || typeof body.canonicalKey !== 'string' || !body.canonicalKey || typeof body.acquired !== 'boolean') {
    return NextResponse.json({ error: 'Invalid body' }, { status: 400 })
  }
  const admin = createAdminClient()
  if (!admin) return NextResponse.json({ error: 'Serviço indisponível.' }, { status: 503 })

  try {
    const plan = await readHousePlan(admin, user.id)
    if (!plan.known) return NextResponse.json({ error: 'Não foi possível ler a casa agora.' }, { status: 503 })
    const alvos = plan.items.filter(i => i.resourceKey === body.canonicalKey)
    if (!alvos.length) return NextResponse.json({ error: 'Item fora do Plano da casa.' }, { status: 404 })

    let updated = 0
    // ITEM: um "Tenho" basta para a raiz — o estoque é da casa, não do kit.
    const feitos = new Set<string>()
    for (const item of alvos) {
      const op = opForToggle(item.kind, body.acquired as boolean)
      if (item.kind === 'ITEM' && feitos.has(op)) continue
      const r = await writePlan(admin, user.id, item.key, op)
      if (!r.ok) return NextResponse.json({ error: r.error, covering: r.covering }, { status: r.status })
      if (item.kind === 'ITEM') feitos.add(op)
      updated++
    }
    return NextResponse.json({ ok: true, updated })
  } catch (e) {
    if (e instanceof StockError) return NextResponse.json({ error: e.message }, { status: e.status })
    await logError('api/checklist/toggle', e, { userId: user.id })
    return NextResponse.json({ error: 'Não foi possível gravar.' }, { status: 500 })
  }
}
