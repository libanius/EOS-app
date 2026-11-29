import { planKindChanges, ruleKind, type PlanRow } from '@/lib/plan-kind'

const row = (id: string, resourceKey: string, kind: 'ITEM' | 'ACTION' = 'ITEM'): PlanRow => ({ id, resourceKey, label: resourceKey, kind })

describe('regra automática', () => {
  it('raiz do catálogo é ITEM', () => expect(ruleKind('lanterna')).toBe('ITEM'))
  it('nome livre é AÇÃO', () => expect(ruleKind('buscar-abrigo-seguro')).toBe('ACTION'))
})

describe('planKindChanges (HPLAN-T03)', () => {
  it('nome livre vira AÇÃO pela regra', () => {
    const [c] = planKindChanges([row('1', 'buscar-abrigo-seguro')], {})
    expect(c.to).toEqual({ kind: 'ACTION', resourceKey: 'buscar-abrigo-seguro' })
    expect(c.source).toBe('regra')
  })

  it('correção do dono liga o item do Pilot à raiz do catálogo', () => {
    const [c] = planKindChanges([row('2', 'garantir-7-dias-de-loratadine-para-voce')], {
      '2': { kind: 'ITEM', rootKey: 'remedios-reserva', why: 'remédio' },
    })
    expect(c.to).toEqual({ kind: 'ITEM', resourceKey: 'remedios-reserva' })
    expect(c.source).toBe('dono')
  })

  it('linha que já está certa não aparece (idempotente)', () => {
    expect(planKindChanges([row('3', 'lanterna')], {})).toEqual([])
    expect(planKindChanges([row('4', 'remedios-reserva')], { '4': { kind: 'ITEM', rootKey: 'remedios-reserva', why: '' } })).toEqual([])
    expect(planKindChanges([row('5', 'buscar-abrigo', 'ACTION')], {})).toEqual([])
  })

  it('raiz inexistente é recusada', () => {
    expect(() => planKindChanges([row('6', 'x')], { '6': { kind: 'ITEM', rootKey: 'nao-existe', why: '' } })).toThrow(/não está no catálogo/)
  })

  it('AÇÃO com raiz é recusada', () => {
    expect(() => planKindChanges([row('7', 'x')], { '7': { kind: 'ACTION', rootKey: 'pilhas', why: '' } })).toThrow(/AÇÃO não tem raiz/)
  })
})
