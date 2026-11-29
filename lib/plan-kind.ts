/**
 * Classificação ITEM / AÇÃO das linhas do Plano (HOUSEHOLD-PLAN-001 §3.2, HPLAN-T03).
 *
 * PURA: recebe as linhas e as correções revisadas pelo dono, devolve o que
 * mudaria. Quem escreve é `scripts/classify-plan-kinds.ts`, a seco por padrão.
 *
 * A regra automática é deliberadamente burra: `resource_key` que é raiz do
 * catálogo do estoque → ITEM; o resto → AÇÃO. Ela erra itens criados pelo
 * Pilot com nome livre ("Garantir 7 dias de Loratadine"), e é por isso que as
 * correções existem — revisadas pelo dono, linha a linha, nunca inferidas aqui
 * (spec v1.1, D-P7). O curador por LLM é o STOCK-ROOT-001, não este arquivo.
 */

import { catalogEntry } from './resource-catalog'

export type PlanKind = 'ITEM' | 'ACTION'

export type PlanRow = {
  id: string
  resourceKey: string
  label: string
  kind: PlanKind
}

/** Correção do dono para UMA linha: o tipo e, se for item, a raiz do catálogo. */
export type PlanOverride = {
  kind: PlanKind
  /** Só para ITEM: a raiz do catálogo que passa a ligar a linha ao Estoque. */
  rootKey?: string
  /** Por que — fica no relatório para quem ler depois. */
  why: string
}

export type PlanChange = {
  id: string
  label: string
  from: { kind: PlanKind; resourceKey: string }
  to: { kind: PlanKind; resourceKey: string }
  source: 'regra' | 'dono'
  why: string
}

export function ruleKind(resourceKey: string): PlanKind {
  return catalogEntry(resourceKey) ? 'ITEM' : 'ACTION'
}

/**
 * O que mudaria. Linha que já está como deveria não aparece — rodar duas vezes
 * não muda nada na segunda.
 *
 * Lança se uma correção apontar para raiz que não existe no catálogo: ligar um
 * ITEM a uma raiz inexistente faria dele um item que nunca fica coberto.
 */
export function planKindChanges(rows: PlanRow[], overrides: Record<string, PlanOverride>): PlanChange[] {
  const out: PlanChange[] = []
  for (const r of rows) {
    const o = overrides[r.id]
    if (o?.kind === 'ITEM' && o.rootKey && !catalogEntry(o.rootKey)) {
      throw new Error(`Correção da linha ${r.id}: raiz "${o.rootKey}" não está no catálogo`)
    }
    if (o?.kind === 'ACTION' && o.rootKey) {
      throw new Error(`Correção da linha ${r.id}: AÇÃO não tem raiz do catálogo`)
    }
    const kind = o ? o.kind : ruleKind(r.resourceKey)
    const resourceKey = o?.rootKey ?? r.resourceKey
    if (kind === r.kind && resourceKey === r.resourceKey) continue
    out.push({
      id: r.id,
      label: r.label,
      from: { kind: r.kind, resourceKey: r.resourceKey },
      to: { kind, resourceKey },
      source: o ? 'dono' : 'regra',
      why: o?.why ?? (kind === 'ITEM' ? 'raiz do catálogo' : 'não é raiz do catálogo'),
    })
  }
  return out
}
