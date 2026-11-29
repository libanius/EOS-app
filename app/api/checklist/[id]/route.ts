/**
 * PATCH / DELETE /api/checklist/{id} — o item do Plano DA CASA, pela rota legada (HPLAN-T06).
 *
 * `id` é a chave do item no Plano (ou, em resposta antiga em cache, o uuid de
 * uma linha da casa). PATCH com `status` vira a operação do Plano equivalente
 * (adotar, não se aplica, reabrir, "Tenho", feita…); PATCH com nome,
 * quantidade, unidade ou tier é edição (Admin/Editor). A raiz (`resource_key`)
 * NÃO acompanha mais o nome: ela liga o Plano ao Estoque (D-244) — antes,
 * renomear "Lanterna" para "Lanternas" desligava o item do estoque.
 */
import { type NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { readHousePlan } from '@/lib/household-plan-server'
import { parseEdit, StockError, writePlan } from '@/lib/household-plan-write'
import { legacyItem, opForLegacyStatus, resolvePlanKey } from '@/lib/plan-legacy'
import { ACQUISITION_STATUSES, type AcquisitionStatus } from '@/lib/acquisition'
import { logError } from '@/lib/error-log'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Params = { params: Promise<{ id: string }> }

async function contexto(id: string) {
  const supabase = await createClient()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) return { erro: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const admin = createAdminClient()
  if (!admin) return { erro: NextResponse.json({ error: 'Serviço indisponível.' }, { status: 503 }) }
  const plan = await readHousePlan(admin, user.id)
  if (!plan.known) return { erro: NextResponse.json({ error: 'Não foi possível ler a casa agora.' }, { status: 503 }) }
  const key = await resolvePlanKey(admin, plan.accountIds, id)
  const item = key ? plan.items.find(i => i.key === key) : undefined
  if (!key || !item) return { erro: NextResponse.json({ error: 'Item fora do Plano da casa.' }, { status: 404 }) }
  return { userId: user.id, admin, key, item }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  const { id } = await params
  try {
    const c = await contexto(id)
    if ('erro' in c) return c.erro
    const r = await writePlan(c.admin, c.userId, c.key, 'delete')
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status })
    return NextResponse.json({ ok: true })
  } catch (e) {
    if (e instanceof StockError) return NextResponse.json({ error: e.message }, { status: e.status })
    await logError('api/checklist/[id]:delete', e, { context: { id } })
    return NextResponse.json({ error: 'Não foi possível apagar.' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const { id } = await params
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })

  try {
    const c = await contexto(id)
    if ('erro' in c) return c.erro

    let r
    if (body.status !== undefined) {
      if (!ACQUISITION_STATUSES.includes(body.status as AcquisitionStatus)) {
        return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
      }
      const op = opForLegacyStatus(c.item, body.status as string)
      if (!op) return NextResponse.json({ error: 'Transição não permitida.' }, { status: 409 })
      r = await writePlan(c.admin, c.userId, c.key, op)
    } else {
      const edit = parseEdit({ label: body.item_name, quantity: body.quantity, unit: body.unit, tier: body.tier })
      if (!edit) return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })
      r = await writePlan(c.admin, c.userId, c.key, 'edit', { edit })
    }
    if (!r.ok) return NextResponse.json({ error: r.error, covering: r.covering }, { status: r.status })
    // Sem os campos de kit: a tela mescla esta resposta no item que já tem, e o
    // kit não muda numa edição — devolvê-lo nulo jogaria o item para a base.
    if (!r.item) return NextResponse.json({ ok: true, item: null })
    const { kit_type: _kt, kit_slug: _ks, shared: _sh, ...item } = legacyItem(r.item, null, false)
    void _kt; void _ks; void _sh
    return NextResponse.json({ ok: true, item })
  } catch (e) {
    if (e instanceof StockError) return NextResponse.json({ error: e.message }, { status: e.status })
    await logError('api/checklist/[id]:patch', e, { context: { id } })
    return NextResponse.json({ error: 'Não foi possível gravar.' }, { status: 500 })
  }
}
