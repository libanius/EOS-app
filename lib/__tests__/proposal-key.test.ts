/** HOUSEHOLD-PLAN-001 §3.3b / HPLAN-T10 — E29–E33, CA 23–25. */
import { catalogRootByName, proposalKey } from '@/lib/proposal-key'

describe('proposalKey (§3.3b.4)', () => {
  it('AÇÃO usa a chave do nome (E29)', () =>
    expect(proposalKey({ name: 'Acompanhar atualizações da tempestade', kind: 'ACTION' }))
      .toEqual({ resourceKey: 'acompanhar-atualizacoes-da-tempestade', kind: 'ACTION' }))
  it('ITEM com raiz do catálogo usa a raiz (E30)', () =>
    expect(proposalKey({ name: 'Comprar baterias AA', kind: 'ITEM', root: 'pilhas' })).toEqual({ resourceKey: 'pilhas', kind: 'ITEM' }))
  it('raiz inventada pelo modelo é ignorada (E31, CA 25)', () =>
    expect(proposalKey({ name: 'Feijão enlatado', kind: 'ITEM', root: 'feijao-enlatado' })).toEqual({ resourceKey: 'custom:feijao-enlatado', kind: 'ITEM' }))
  it('sem raiz e nome de outra coisa → custom:', () =>
    expect(proposalKey({ name: 'Fio de polipropileno', kind: 'ITEM' }).resourceKey).toBe('custom:fio-de-polipropileno'))
  it('sem tipo = ITEM', () => expect(proposalKey({ name: 'Lanterna' })).toEqual({ resourceKey: 'lanterna', kind: 'ITEM' }))
  it('nunca grava a chave livre de um ITEM (CA 24)', () => {
    const k = proposalKey({ name: 'Comprar mais alimentos não perecíveis', kind: 'ITEM' }).resourceKey
    expect(k.startsWith('custom:')).toBe(true)
  })
})

describe('nome idêntico ao do catálogo (D-P9: sem acento, maiúscula e plural)', () => {
  it.each([
    ['Lanterna', 'lanterna'], ['Lanternas', 'lanterna'], ['LANTERNA', 'lanterna'],
    ['Pilha', 'pilhas'], ['Pilhas', 'pilhas'],
    ['Água potável', 'agua'], ['agua potavel', 'agua'], ['Drinking water', 'agua'],
    ['Abridor de latas manual', 'abridor-latas'], ['Batteries', 'pilhas'],
  ])('"%s" → %s', (nome, raiz) => expect(catalogRootByName(nome)).toBe(raiz))

  it.each(['Lanterna de cabeça', 'Pilhas recarregáveis AA', 'Rádio a manivela', 'Água com gás', 'Abridor de latas'])(
    '"%s" é mais específico: não liga sozinho', nome => expect(catalogRootByName(nome)).toBeNull())

  it('E33: "Lanterna" proposta cai na mesma chave das lanternas da casa', () =>
    expect(proposalKey({ name: 'Lanterna', kind: 'ITEM' }).resourceKey).toBe('lanterna'))
})

import { proposalUnit } from '@/lib/proposal-key'
describe('proposalUnit', () => {
  it('"litros" na água vira L, nunca gal', () => expect(proposalUnit('agua', 'litros')).toBe('L'))
  it('"unidade" vira un', () => expect(proposalUnit('lanterna', 'unidade')).toBe('un'))
  it('unidade de outra medida fica como veio — nunca vira nula (Codex P1, PR #47)', () => {
    expect(proposalUnit('agua', 'kg')).toBe('kg')
    expect(proposalUnit('comida', 'dias')).toBe('dias')
  })
  it('raiz própria guarda a unidade de quem escreveu', () => expect(proposalUnit('custom:corda', 'metros')).toBe('metros'))
  it('sem unidade → nula', () => expect(proposalUnit('pilhas', null)).toBeNull())
})

import { planCoverOptions } from '@/lib/stock-view'
import { requirementRowFor } from '@/lib/requirements-sync'
describe('"isto cobre aquele item do Plano" (§3.3b.6, E32)', () => {
  const it_ = (o: Partial<{ resourceKey: string; label: string; kind: string; status: string; coverage: { state: string } | null }>) =>
    ({ resourceKey: 'custom:fio-de-polipropileno', label: 'Fio de polipropileno', kind: 'ITEM', status: 'needed', coverage: { state: 'missing' }, ...o })
  it('só ITEM custom: ainda não coberto e adotado', () => {
    const out = planCoverOptions([
      it_({}),
      it_({ resourceKey: 'lanterna', label: 'Lanterna' }),
      it_({ resourceKey: 'custom:x', label: 'X', coverage: { state: 'covered' } }),
      it_({ resourceKey: 'custom:y', label: 'Y', kind: 'ACTION' }),
      it_({ resourceKey: 'custom:z', label: 'Z', status: 'proposed' }),
    ])
    expect(out).toEqual([{ key: 'custom:fio-de-polipropileno', label: 'Fio de polipropileno' }])
  })
  it('plano não lido → nenhuma opção', () => expect(planCoverOptions(null)).toEqual([]))
})

describe('requirementRowFor grava o tipo só quando quem propõe deu (CA 23)', () => {
  const base = { canonical_key: 'pilhas', item_name: 'Pilhas', tier: 'ESSENTIAL' as const, quantity: 1, unit: null, acquired: false, kit_type: 'PILOT_RECOMMENDATION' }
  it('com kind', () => expect(requirementRowFor('p', { ...base, kind: 'ACTION' }, null)).toMatchObject({ kind: 'ACTION' }))
  it('sem kind não escreve o campo (não rebaixa o tipo gravado)', () => expect(requirementRowFor('p', base, null)).not.toHaveProperty('kind'))
})

import { coverRequirement } from '@/lib/coverage'
describe('Debrief ligado ao Estoque (Codex P1, PR #47)', () => {
  const locs = [{ id: 'casa', parentId: null, name: 'Casa', kind: 'HOME' as never, isDefault: true }]
  const req = (q: number, unit: string | null, key: string) => ({ resourceKey: key, quantity: q, unit, locationScopeId: null, status: 'needed' as const })
  it('água: 12 L pedidos com 10 L em casa é parcial, não coberto', () => {
    const h = [{ locationId: 'casa', resourceKey: 'agua', label: 'Água', kind: 'CONSUMABLE' as const, quantity: 10, unit: 'L' }]
    expect(coverRequirement(req(12, proposalUnit('agua', 'L'), 'agua'), h, locs, 'casa').status).toBe('partial')
  })
  it('comida em dias-pessoa contra comida em kg: não dá para medir, nunca coberto', () => {
    const h = [{ locationId: 'casa', resourceKey: 'comida', label: 'Arroz', kind: 'CONSUMABLE' as const, quantity: 5, unit: 'kg' }]
    expect(coverRequirement(req(9, proposalUnit('comida', 'dia-pessoa'), 'comida'), h, locs, 'casa').status).toBe('unknown')
  })
})
