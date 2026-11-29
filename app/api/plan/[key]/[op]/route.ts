/**
 * POST /api/plan/{key}/{op} — mudar um item do Plano da casa (HOUSEHOLD-PLAN-001 §4.3).
 *
 * op: adopt · not-applicable · reopen · done · undone · have · need.
 * `key` = raiz|kit|cenário, codificada na URL. Papéis em `lib/household-plan.ts`.
 */
import { NextResponse, type NextRequest } from 'next/server'
import { planWriteResponse } from '@/lib/plan-route'
import type { PlanOp } from '@/lib/household-plan-write'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const OPS: Record<string, PlanOp> = {
  adopt: 'adopt',
  'not-applicable': 'not_applicable',
  reopen: 'reopen',
  done: 'done',
  undone: 'undone',
  have: 'have',
  need: 'need',
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ key: string; op: string }> }) {
  const { key, op } = await params
  const operacao = OPS[op]
  if (!operacao) return NextResponse.json({ error: 'Operação desconhecida.' }, { status: 404 })
  const body = (await req.json().catch(() => ({}))) as { quantity?: unknown; lang?: unknown }
  return planWriteResponse(decodeURIComponent(key), operacao, {
    quantity: typeof body.quantity === 'number' ? body.quantity : undefined,
    lang: body.lang === 'en' ? 'en' : 'pt',
  })
}
