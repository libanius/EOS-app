/**
 * PATCH /api/plan/{key} — editar nome, quantidade, unidade ou tier (Admin/Editor).
 * DELETE /api/plan/{key} — tirar o item do Plano da casa (Admin/Editor).
 * HOUSEHOLD-PLAN-001 §4.3. A raiz (`resource_key`) nunca muda (D-244).
 */
import { NextResponse, type NextRequest } from 'next/server'
import { planWriteResponse } from '@/lib/plan-route'
import { parseEdit } from '@/lib/household-plan-write'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

type Ctx = { params: Promise<{ key: string }> }

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { key } = await params
  const edit = parseEdit(await req.json().catch(() => null))
  if (!edit) return NextResponse.json({ error: 'Edição inválida.' }, { status: 400 })
  return planWriteResponse(decodeURIComponent(key), 'edit', { edit })
}

export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { key } = await params
  return planWriteResponse(decodeURIComponent(key), 'delete')
}
