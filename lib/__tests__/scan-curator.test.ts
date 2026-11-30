/** STOCK-ROOT-001 / ROOT-T04 — curador: o modelo sugere, o servidor decide (§4.6 v1.3). */

import { checkCurator, checkRoot, curate, curatorMessages, isGenericSlug, type CuratorInput } from '@/lib/scan-curator'

const IN: CuratorInput = {
  name: 'Feijão Carioca Kicaldo 1 kg', brand: 'Kicaldo', categories: ['en:beans'],
  packageQty: 1, packageUnit: 'kg', isMedicine: false,
}

describe('curatorMessages', () => {
  it('leva a lista de raízes, os tipos de comida e os dados do produto', () => {
    const [sys, user] = curatorMessages(IN)
    expect(sys.role).toBe('system')
    expect(sys.content).toContain('comida (Comida não perecível)')
    expect(sys.content).toContain('remedios-reserva')
    expect(sys.content).toContain('feijao')
    expect(sys.content).toMatch(/SOMENTE JSON/)
    expect(user.content).toContain('Nome: Feijão Carioca Kicaldo 1 kg')
    expect(user.content).toContain('Marca: Kicaldo')
    expect(user.content).toContain('Embalagem: 1 kg')
    expect(user.content).toContain('remédio: não')
  })
})

describe('isGenericSlug / checkRoot', () => {
  it('aceita raiz do catálogo como veio', () => {
    expect(checkRoot('lanterna', null)).toBe('lanterna')
    expect(checkRoot('comida', 'Kicaldo')).toBe('comida')
  })
  it('nome idêntico ao catálogo vira a raiz do catálogo', () => {
    expect(checkRoot('custom:lanternas', null)).toBe('lanterna')
    expect(checkRoot('Pilhas e baterias', null)).toBe('pilhas')
  })
  it('raiz própria genérica vira custom:<slug>', () => {
    expect(checkRoot('custom:corda', null)).toBe('custom:corda')
    expect(checkRoot('fio de nylon', 'Coats')).toBe('custom:fio-de-nylon')
  })
  it('recusa marca, número, unidade e nome comprido (S17)', () => {
    expect(checkRoot('custom:feijao-kicaldo', 'Kicaldo')).toBeNull()
    expect(checkRoot('custom:fita-3m', '3M')).toBeNull()
    expect(checkRoot('custom:agua-500ml', null)).toBeNull()
    expect(checkRoot('custom:agua-ml', null)).toBeNull()
    expect(checkRoot('custom:uma-coisa-muito-especifica-demais', null)).toBeNull()
    expect(isGenericSlug('a'.repeat(41), null)).toBe(false)
  })
  it('palavra curta da marca (menos de 3 letras) não conta', () => {
    expect(checkRoot('custom:fita-adesiva', 'GE')).toBe('custom:fita-adesiva')
  })
  it('vazio ou não-texto → null', () => {
    expect(checkRoot('', null)).toBeNull()
    expect(checkRoot(42, null)).toBeNull()
    expect(checkRoot('custom:', null)).toBeNull()
  })
})

describe('checkCurator', () => {
  it('comida com tipo válido', () => {
    expect(checkCurator({ root: 'comida', food_type: 'feijao', generic_name: 'feijão carioca', confidence: 0.93, is_medicine: false, alternatives: ['custom:feijao-enlatado'] }, IN))
      .toEqual({ root: 'comida', genericName: 'feijão carioca', foodType: 'feijao', confidence: 0.93, isMedicine: false, alternatives: ['custom:feijao-enlatado'] })
  })
  it('comida sem tipo válido vira "outro"; tipo fora da comida some', () => {
    expect(checkCurator({ root: 'comida', food_type: 'pizza', confidence: 0.9 }, IN).foodType).toBe('outro')
    expect(checkCurator({ root: 'lanterna', food_type: 'feijao', confidence: 0.9 }, IN).foodType).toBeNull()
  })
  it('o curador não transforma remédio em não-remédio', () => {
    expect(checkCurator({ root: 'remedios-reserva', is_medicine: false, confidence: 0.99 }, { brand: null, isMedicine: true }).isMedicine).toBe(true)
    expect(checkCurator({ root: 'remedios-reserva', is_medicine: true, confidence: 0.99 }, { brand: null, isMedicine: false }).isMedicine).toBe(true)
  })
  it('raiz de remédio é sempre remédio, mesmo se o modelo disser que não (Codex P2)', () => {
    expect(checkCurator({ root: 'remedios-reserva', confidence: 0.99 }, { brand: null, isMedicine: false }).isMedicine).toBe(true)
    expect(checkCurator({ root: 'remedios-reserva', is_medicine: false, confidence: 0.99 }, { brand: null, isMedicine: false }).isMedicine).toBe(true)
  })
  it('confiança fora de 0–1 ou não-número vira 0', () => {
    for (const c of [1.2, -0.1, '0.9', null, Number.NaN]) {
      expect(checkCurator({ root: 'comida', confidence: c }, IN).confidence).toBe(0)
    }
  })
  it('raiz com marca recusada → null, alternativas conferidas, sem repetir, no máximo 2', () => {
    const r = checkCurator({
      root: 'custom:feijao-kicaldo', confidence: 0.95,
      alternatives: ['comida', 'comida', 'custom:feijao-kicaldo', 'custom:feijao-enlatado', 'custom:outro-feijao'],
    }, IN)
    expect(r.root).toBeNull()
    expect(r.alternatives).toEqual(['comida', 'custom:feijao-enlatado'])
  })
  it('nome genérico até 60 caracteres', () => {
    expect(checkCurator({ root: 'comida', generic_name: 'x'.repeat(80) }, IN).genericName).toHaveLength(60)
  })
  it('lixo vira raiz nula, sem quebrar', () => {
    expect(checkCurator('nada', IN)).toEqual({ root: null, genericName: null, foodType: null, confidence: 0, isMedicine: false, alternatives: [] })
  })
})

describe('curate', () => {
  it('lê o JSON do modelo e confere', async () => {
    const r = await curate(IN, async () => JSON.stringify({ root: 'comida', food_type: 'feijao', confidence: 0.9 }))
    expect(r).toMatchObject({ root: 'comida', foodType: 'feijao', confidence: 0.9 })
  })
  it('erro, JSON inválido ou tempo esgotado → null', async () => {
    expect(await curate(IN, async () => { throw new Error('openai down') })).toBeNull()
    expect(await curate(IN, async () => 'não é json')).toBeNull()
    expect(await curate(IN, async () => { throw Object.assign(new Error('aborted'), { name: 'TimeoutError' }) })).toBeNull()
  })
  it('passa um sinal de tempo máximo ao modelo', async () => {
    let got: AbortSignal | null = null
    await curate(IN, async (_m, signal) => { got = signal; return '{}' })
    expect(got).toBeInstanceOf(AbortSignal)
    expect((got as unknown as AbortSignal).aborted).toBe(false)
  })
})
