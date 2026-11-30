/**
 * Tipo e raiz de um item PROPOSTO ao Plano (HOUSEHOLD-PLAN-001 §3.3b, §4.8, D-P9).
 *
 * Quem propõe (o modelo, escolhendo da lista do catálogo, ou o código do
 * gerador) diz o tipo e a raiz; esta é a ÚNICA regra que o servidor aplica,
 * igual para as cinco portas (Pilot, EDU, Alertas, Debrief, gerador de kit):
 *
 *   AÇÃO                        → chave do nome (como antes)
 *   ITEM com raiz do catálogo   → a raiz
 *   ITEM sem raiz válida        → raiz do catálogo de nome IDÊNTICO (sem contar
 *                                 acento, maiúscula e plural), senão custom:<nome>
 *   sem tipo                    → ITEM (só fica feito com o Estoque)
 *
 * Nada de nome parecido: "Lanterna de cabeça" não vira `lanterna` (D-P7).
 */

import { canonicalKey } from './checklist'
import { RESOURCE_CATALOG, catalogEntry, customKey, unitsFor } from './resource-catalog'

export type ProposalKind = 'ITEM' | 'ACTION'

/** Uma palavra no singular: "lanternas" → "lanterna", "comunicadores" → "comunicador". */
function singular(word: string): string {
  if (word.length > 4 && /[rzl]es$/.test(word)) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s')) return word.slice(0, -1)
  return word
}

/** O nome comparável: sem acento, sem maiúscula, cada palavra no singular. */
export function comparableName(name: string): string {
  return canonicalKey(name).split('-').filter(Boolean).map(singular).join('-')
}

const BY_NAME = new Map<string, string>()
for (const c of RESOURCE_CATALOG) {
  for (const n of [c.key, c.label.pt, c.label.en]) {
    const k = comparableName(n)
    if (k && !BY_NAME.has(k)) BY_NAME.set(k, c.key)
  }
}

/** A raiz do catálogo cujo nome é exatamente este (sem acento, maiúscula, plural), ou null. */
export function catalogRootByName(name: string): string | null {
  return BY_NAME.get(comparableName(name)) ?? null
}

export function normalizeKind(kind: unknown): ProposalKind {
  return kind === 'ACTION' ? 'ACTION' : 'ITEM'
}

export function proposalKey(p: { name: string; kind?: unknown; root?: unknown }): { resourceKey: string; kind: ProposalKind } {
  const kind = normalizeKind(p.kind)
  if (kind === 'ACTION') return { resourceKey: canonicalKey(p.name), kind }
  const root = typeof p.root === 'string' ? p.root.trim() : ''
  if (root && catalogEntry(root)) return { resourceKey: root, kind }
  return { resourceKey: catalogRootByName(p.name) ?? customKey(p.name), kind }
}

/** A lista que vai no pedido ao modelo: "agua (Água potável)", uma por linha. */
export function rootListForPrompt(pt: boolean): string {
  return RESOURCE_CATALOG.map(c => `${c.key} (${pt ? c.label.pt : c.label.en})`).join('; ')
}

const SINONIMOS: Record<string, string> = {
  l: 'L', lt: 'L', litro: 'L', litros: 'L', liter: 'L', liters: 'L', litre: 'L', litres: 'L',
  gal: 'gal', galao: 'gal', galoes: 'gal', gallon: 'gal', gallons: 'gal',
  un: 'un', unid: 'un', unidade: 'un', unidades: 'un', unit: 'un', units: 'un', pc: 'un', pcs: 'un', peca: 'un', pecas: 'un',
  g: 'g', grama: 'g', gramas: 'g', gram: 'g', grams: 'g',
  kg: 'kg', quilo: 'kg', quilos: 'kg', kilo: 'kg', kilos: 'kg', kilograma: 'kg', kilogramas: 'kg',
  usd: 'USD', brl: 'BRL',
}

/**
 * A unidade de um ITEM proposto, na língua do Estoque. O gerador escreve
 * "litros"/"unidade"; a raiz aceita "L"/"un". Sinônimo reconhecido vira a
 * unidade da raiz; qualquer outra unidade FICA COMO VEIO — a cobertura então
 * diz "não dá para medir", nunca "coberto". Anular seria pior: nula conta na
 * unidade da raiz (§3.3), e "3 dias" de comida virava "3 g" coberto por 3 g
 * (Codex P1, PR #47). Nunca troca a medida: 6 "litros" nunca vira 6 "gal".
 */
export function proposalUnit(resourceKey: string, unit: unknown): string | null {
  if (typeof unit !== 'string' || !unit.trim()) return null
  const raw = unit.trim()
  const entry = catalogEntry(resourceKey)
  if (!entry) return raw // raiz própria: a unidade é a de quem escreveu
  const aceitas = unitsFor(resourceKey)
  if (aceitas.includes(raw)) return raw
  const norm = SINONIMOS[canonicalKey(raw).replace(/-/g, '')]
  return norm && aceitas.includes(norm) ? norm : raw
}
