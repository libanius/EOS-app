import { type NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { type ChecklistTier } from '@/lib/checklist'
import { proposalKey, proposalUnit } from '@/lib/proposal-key'
import { syncRequirements } from '@/lib/requirements-sync'
import { newRowStatusFor, onlyNewForViewer } from '@/lib/household-plan-server'

interface SaveBody {
  kitType: string
  /** HPLAN-T10 (§3.3b, §4.8): `kind` ausente = ITEM; `root` só vale se for do catálogo. */
  items: { name: string; tier?: ChecklistTier; quantity?: number; unit?: string | null; kind?: unknown; root?: unknown }[]
}

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: SaveBody
  try { body = (await req.json()) as SaveBody }
  catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }) }

  if (!body.kitType || !Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ error: 'kitType and items required' }, { status: 400 })
  }

  // HPLAN-T06: Viewer propõe; quem adota é Admin/Editor (§3.4).
  const status = await newRowStatusFor(supabase, user.id)
  const todas = body.items
    .filter((i) => i.name?.trim())
    .map((i) => {
      const { resourceKey, kind } = proposalKey({ name: i.name.trim(), kind: i.kind, root: i.root })
      return {
        profile_id: user.id,
        kit_type: body.kitType,
        canonical_key: resourceKey,
        item_name: i.name.trim(),
        tier: (i.tier ?? 'ESSENTIAL') as ChecklistTier,
        quantity: i.quantity ?? 1,
        unit: kind === 'ITEM' ? proposalUnit(resourceKey, i.unit) : (i.unit ?? null),
        acquired: false,
        status,
        kind,
      }
    })

  const rows = status === 'proposed' ? await onlyNewForViewer(user.id, todas) : todas

  // Viewer salvando só o que a casa já tem no Plano: nada a propor, e não é erro.
  if (rows.length === 0 && todas.length > 0) return NextResponse.json({ ok: true, saved: 0 })
  if (rows.length === 0) {
    return NextResponse.json({ error: 'No valid items' }, { status: 400 })
  }

  /*
   * Cutover (D-176): grava só em `requirements`. `checklists` está congelada.
   *
   * `syncRequirement` continua sendo a porta — ela já lê-então-escreve, já
   * resolve o kit sob demanda e já está provada contra o banco
   * (`npm run test:dual-write`). O que muda é o papel: era espelho, virou a
   * escrita.
   */
  await syncRequirements(supabase, user.id, rows)

  return NextResponse.json({ ok: true, saved: rows.length })
}
