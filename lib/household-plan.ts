/**
 * O Plano da casa — funções puras (HOUSEHOLD-PLAN-001 §4.6, HPLAN-T04).
 *
 * Nenhuma leitura de banco aqui. Quem monta os dados é a rota (HPLAN-T05);
 * este arquivo só decide, e por isso dá para provar por teste que:
 *
 *   - as três contas da casa leem o MESMO plano e a MESMA porcentagem;
 *   - "feito" de ITEM vem do Estoque, nunca da caixinha (§3.3);
 *   - AÇÃO conta na porcentagem e nunca toca o Estoque (D-P4);
 *   - plano vazio é "não medido" (`null`), não 0% (E8);
 *   - quem pode o quê é uma tabela só (§3.4).
 */

import type { EosLocation, Holding } from './holdings'
import { locationSubtree } from './holdings'
import { coverRequirement, resourceIsConsumable, type CoverageStatus } from './coverage'
import type { RequirementStatus, Provenance } from './requirements'
import type { PlanKind } from './plan-kind'
import { unitsFor } from './resource-catalog'

/* ── Entradas ──────────────────────────────────────────────────────────── */

/** Uma linha de `requirements`, de qualquer conta confirmada da casa. */
export type PlanRowInput = {
  id: string
  profileId: string
  resourceKey: string
  label: string
  kind: PlanKind
  status: RequirementStatus
  quantity: number | null
  unit: string | null
  kitId: string | null
  scenarioId: string | null
  locationScopeId: string | null
  provenance: Provenance
  updatedAt: string
  /** Opcionais: só a leitura do servidor preenche, para a forma legada de `/api/checklist`. */
  tier?: 'ESSENTIAL' | 'MODERATE' | 'EXCELLENT'
  provenanceRef?: string | null
}

/** Um lugar da casa, com quem é o dono e, se for mochila, o item que ela é. */
export type HouseLocationInput = EosLocation & { profileId: string; holdingId: string | null }

/* ── Saída ─────────────────────────────────────────────────────────────── */

export type HousePlanItem = {
  /** Chave do item no Plano da casa: raiz + kit + cenário (§3.1). */
  key: string
  resourceKey: string
  kind: PlanKind
  label: string
  /** Para ITEM, já derivado do Estoque (§3.3). */
  status: RequirementStatus
  /** Só ITEM: quanto a casa tem do que precisa. */
  coverage: { state: CoverageStatus; have: number | null; need: number } | null
  /** Quem deu a última palavra (a linha mais recente). */
  by: { profileId: string; name: string; isMe: boolean }
  updatedAt: string
  provenance: Provenance
  /** A linha que deu a última palavra — base para as escritas e para a forma legada. */
  row: PlanRowInput
}

export type HousePlan = {
  items: HousePlanItem[]
  /** (ITENS cobertos + AÇÕES feitas) ÷ (ITENS + AÇÕES adotados). `null` = nada adotado (E8). */
  pct: number | null
  itemsDone: number
  itemsTotal: number
  actionsDone: number
  actionsTotal: number
  /** Sugestões esperando alguém com papel adotar (E15). */
  proposals: number
}

/* ── O Plano ───────────────────────────────────────────────────────────── */

/** Raiz virtual que junta as Casas de todas as contas (E20 do INVENTORY-001). */
const CASA = '__casa__'

export function planKey(r: Pick<PlanRowInput, 'resourceKey' | 'kitId' | 'scenarioId'>): string {
  return `${r.resourceKey}|${r.kitId ?? ''}|${r.scenarioId ?? ''}`
}

/**
 * O status de ITEM vem do Estoque (§3.3).
 *
 * Só mexe em `needed`/`met`: `proposed` continua esperando alguém adotar e
 * `not_applicable` é decisão de pessoa. `partial` não é feito (E5) e `unknown`
 * nunca sobe para feito (docs/37 §24).
 */
export function derivedStatus(status: RequirementStatus, coverage: CoverageStatus): RequirementStatus {
  if (status !== 'needed' && status !== 'met') return status
  return coverage === 'covered' ? 'met' : 'needed'
}

/**
 * Monta o Plano da casa.
 *
 * `holdings`/`locations` são os de TODAS as contas confirmadas; `homeRootIds`
 * são as Casas padrão delas. Tudo que está sob alguma Casa — mochilas pessoais
 * incluídas, enquanto a pessoa mora aqui (§3.6) — cobre o Plano.
 */
export function housePlan(input: {
  rows: PlanRowInput[]
  holdings: Holding[]
  locations: EosLocation[]
  homeRootIds: string[]
  names: Map<string, string>
  me: string
}): HousePlan {
  const { rows, names, me } = input
  /*
   * Sem unidade, conta na unidade da raiz — a mesma que o "Tenho" grava no
   * Estoque (§3.3). Achado da HPLAN-T09: a Loratadine do Paulo (`unit` nula)
   * e os remédios da casa (`un`) davam `unknown` na cobertura, e o Plano da
   * casa ficava em 0% com o remédio em casa. Vale dos dois lados: item do
   * Estoque sem unidade também conta na unidade da raiz.
   */
  const holdings: Holding[] = input.holdings.map(h => (h.unit ? h : { ...h, unit: unitsFor(h.resourceKey)[0] }))
  const homes = new Set(input.homeRootIds)
  // As Casas viram filhas de uma raiz só, para a cobertura enxergar a casa inteira.
  const locations: EosLocation[] = [
    { id: CASA, parentId: null, name: 'Casa', kind: 'HOME', isDefault: true },
    ...input.locations.map(l => (homes.has(l.id) ? { ...l, parentId: CASA } : l)),
  ]

  // A última palavra da casa por item (§3.1).
  const ultima = new Map<string, PlanRowInput>()
  for (const r of rows) {
    const k = planKey(r)
    const atual = ultima.get(k)
    if (!atual || r.updatedAt > atual.updatedAt) ultima.set(k, r)
  }

  const items: HousePlanItem[] = []
  for (const [key, r] of Array.from(ultima.entries())) {
    let status = r.status
    let coverage: HousePlanItem['coverage'] = null
    if (r.kind === 'ITEM') {
      const c = coverRequirement(
        { resourceKey: r.resourceKey, quantity: r.quantity ?? 0, unit: r.unit || unitsFor(r.resourceKey)[0], locationScopeId: r.locationScopeId, status: r.status },
        holdings,
        locations,
        CASA,
      )
      coverage = { state: c.status, have: c.have, need: c.need }
      /*
       * Durável com quantidade: "3 lanternas, uma por pessoa" com 2 em casa é
       * "2 de 3", não feito (E5, CA 4 — Codex P1, PR #41). `coverRequirement`
       * trata durável como presença de propósito (docs/37 §15.1: um torniquete
       * serve qualquer kit), e isso continua valendo para pedido de 1; acima
       * de 1, o Plano conta as unidades.
       */
      const pedido = r.quantity ?? 0
      if (c.status !== 'not_applicable' && pedido > 1 && !resourceIsConsumable(r.resourceKey, r.unit, holdings)) {
        const escopo = locationSubtree(locations, r.locationScopeId ?? CASA)
        const tem = holdings
          .filter(h => h.resourceKey === r.resourceKey && escopo.has(h.locationId))
          .reduce((soma, h) => soma + (Number.isFinite(h.quantity) ? Math.max(0, h.quantity) : 0), 0)
        const state: CoverageStatus = tem >= pedido ? 'covered' : tem > 0 ? 'partial' : 'missing'
        coverage = { state, have: tem, need: pedido }
      }
      status = derivedStatus(r.status, coverage.state)
    }
    items.push({
      key,
      resourceKey: r.resourceKey,
      kind: r.kind,
      label: r.label,
      status,
      coverage,
      by: { profileId: r.profileId, name: names.get(r.profileId) ?? '', isMe: r.profileId === me },
      updatedAt: r.updatedAt,
      provenance: r.provenance,
      row: r,
    })
  }
  items.sort((a, b) => a.label.localeCompare(b.label))

  const adotados = (k: PlanKind) => items.filter(i => i.kind === k && (i.status === 'needed' || i.status === 'met'))
  const itens = adotados('ITEM')
  const acoes = adotados('ACTION')
  const itemsDone = itens.filter(i => i.status === 'met').length
  const actionsDone = acoes.filter(i => i.status === 'met').length
  const total = itens.length + acoes.length

  return {
    items,
    pct: total ? Math.round(((itemsDone + actionsDone) / total) * 100) : null,
    itemsDone,
    itemsTotal: itens.length,
    actionsDone,
    actionsTotal: acoes.length,
    proposals: items.filter(i => i.status === 'proposed').length,
  }
}

/* ── Quem pode o quê (§3.4) — a única cópia ────────────────────────────── */

export type HouseRole = 'Admin' | 'Editor' | 'Viewer'

export type PlanAction =
  | 'view'
  | 'stock_write'
  | 'action_toggle'
  | 'propose'
  | 'adopt'
  | 'not_applicable'
  | 'edit_plan'
  | 'departure_decide'
  | 'legacy_review'

const TABELA: Record<PlanAction, HouseRole[]> = {
  view: ['Admin', 'Editor', 'Viewer'],
  stock_write: ['Admin', 'Editor', 'Viewer'],
  action_toggle: ['Admin', 'Editor', 'Viewer'],
  propose: ['Admin', 'Editor', 'Viewer'],
  adopt: ['Admin', 'Editor'],
  not_applicable: ['Admin', 'Editor'],
  edit_plan: ['Admin', 'Editor'],
  departure_decide: ['Admin'],
  legacy_review: ['Admin'],
}

/**
 * `role = null` é a conta que mora sozinha (E18): ela é a casa inteira e pode
 * tudo no próprio Plano. Papel desconhecido (texto que não é nenhum dos três)
 * não pode nada além de ver — o lado seguro de um dado estranho.
 */
export function canDo(role: string | null, action: PlanAction): boolean {
  if (role === null) return true
  if (role !== 'Admin' && role !== 'Editor' && role !== 'Viewer') return action === 'view'
  return TABELA[action].includes(role)
}

/* ── Retrato da saída (§3.7) ───────────────────────────────────────────── */

export type DepartureItemInput = {
  id: string
  profileId: string
  locationId: string
  label: string
  quantity: number
  unit: string | null
}

/**
 * Os itens de quem sai que estavam na Casa dela, para o Admin decidir.
 *
 * Fica de fora, e vai com a pessoa sem pergunta (D-P3):
 *   - a mochila pessoal (o item que é um lugar) e tudo dentro dela;
 *   - o que está fora de qualquer Casa da casa (carro, outro endereço).
 * `locations` são os lugares de todas as contas confirmadas.
 * Itens de outras contas nunca entram.
 */
export function departureSnapshot(
  items: DepartureItemInput[],
  locations: HouseLocationInput[],
  departedId: string,
): DepartureItemInput[] {
  const filhos = new Map<string, string[]>()
  for (const l of locations) {
    if (!l.parentId) continue
    filhos.set(l.parentId, [...(filhos.get(l.parentId) ?? []), l.id])
  }
  const subarvore = (raiz: string) => {
    const out = new Set<string>()
    const fila = [raiz]
    while (fila.length) {
      const id = fila.pop() as string
      if (out.has(id)) continue
      out.add(id)
      fila.push(...(filhos.get(id) ?? []))
    }
    return out
  }

  // TODAS as Casas da casa, não só a de quem sai: um item dela guardado na
  // Casa do Paulo também é decisão do Admin (Codex P2, PR #41).
  const casa = new Set<string>()
  for (const l of locations) if (l.isDefault) subarvore(l.id).forEach(id => casa.add(id))

  const mochilas = locations.filter(l => l.holdingId)
  const dentroDeMochila = new Set<string>()
  for (const m of mochilas) subarvore(m.id).forEach(id => dentroDeMochila.add(id))
  const itensQueSaoMochila = new Set(mochilas.map(m => m.holdingId as string))

  return items.filter(
    i =>
      i.profileId === departedId &&
      casa.has(i.locationId) &&
      !dentroDeMochila.has(i.locationId) &&
      !itensQueSaoMochila.has(i.id),
  )
}
