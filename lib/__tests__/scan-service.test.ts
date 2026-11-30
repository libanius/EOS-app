/** STOCK-ROOT-001 / ROOT-T04 — o que a rota /api/scan/resolve faz (§4.6 v1.3). */

import { clearBankCache, type ResolveDeps, type SharedRow } from '@/lib/scan-resolve'
import { optionList, rootLabel, scanResolve, type NewSharedRow, type ScanServiceDeps } from '@/lib/scan-service'
import type { BankAnswer, BankProduct } from '@/lib/scan-banks'
import type { Bank } from '@/lib/scan-rules'

const FOOD = '07891000100103'
const DRUG = '00300450449054'

const offProduct: BankProduct = {
  source: 'OFF', name: 'Feijão Carioca Kicaldo', brand: 'Kicaldo', genericName: null,
  packageQty: 1, packageUnit: 'kg', categories: ['en:beans'], isMedicine: false,
  imageUrl: 'https://images.openfoodfacts.org/x.jpg', imageCredit: 'Open Food Facts (CC BY-SA)',
}
const fdaProduct: BankProduct = {
  source: 'OPENFDA', name: 'Tylenol', brand: 'Kenvue', genericName: 'ACETAMINOPHEN',
  packageQty: null, packageUnit: null, categories: ['HUMAN OTC DRUG'], isMedicine: true, imageUrl: null, imageCredit: null,
}

const sharedFeijao: SharedRow = {
  code: FOOD, name: 'Feijão Carioca Kicaldo', brand: 'Kicaldo', package_qty: 1, package_unit: 'kg',
  root_key: 'comida', generic_name: 'feijão carioca', food_type: 'feijao', is_medicine: false,
  image_url: null, image_credit: null, source: 'OFF', confidence: 0.93, confirmations: 0,
}

type Opts = {
  shared?: SharedRow | null
  choice?: { root_key: string; food_type: string | null } | null
  answers?: Partial<Record<Bank, BankAnswer>>
  curator?: unknown | Error
  budget?: boolean
  deny?: string[]
  insertResult?: boolean
  sharedAfterInsert?: SharedRow
}

function setup(o: Opts = {}) {
  const inserted: NewSharedRow[] = []
  const asked: Bank[] = []
  let curatorCalls = 0
  let shared = o.shared ?? null
  const resolve: ResolveDeps = {
    readChoice: async () => o.choice ?? null,
    readShared: async () => shared,
    consume: async key => !(o.deny ?? []).some(d => key.startsWith(d)),
    ask: async bank => { asked.push(bank); return o.answers?.[bank] ?? { status: 'NOT_FOUND' } },
    now: () => 1_000_000,
  }
  const deps: ScanServiceDeps = {
    resolve,
    complete: async () => {
      curatorCalls++
      if (o.curator instanceof Error) throw o.curator
      return JSON.stringify(o.curator ?? { root: 'comida', food_type: 'feijao', generic_name: 'feijão carioca', confidence: 0.93 })
    },
    curatorBudget: async () => o.budget ?? true,
    insertShared: async row => {
      inserted.push(row)
      if (o.insertResult === false) { shared = o.sharedAfterInsert ?? null; return false }
      return true
    },
  }
  return { deps, inserted, asked, curatorCalls: () => curatorCalls }
}

const req = (code = FOOD, name?: string) => ({ code, name, userId: 'paulo', householdKey: 'circle:c1' })

beforeEach(() => clearBankCache())

describe('rootLabel / optionList', () => {
  it('catálogo com os dois idiomas; raiz própria pelo nome genérico ou pela chave', () => {
    expect(rootLabel('comida')).toEqual({ key: 'comida', pt: 'Comida não perecível', en: 'Non-perishable food' })
    expect(rootLabel('custom:fio-de-nylon')).toEqual({ key: 'custom:fio-de-nylon', pt: 'Fio de nylon', en: 'Fio de nylon' })
    expect(rootLabel('custom:corda', 'corda de varal')).toMatchObject({ pt: 'Corda de varal' })
  })
  it('a atual primeiro, sem repetir, no máximo 3', () => {
    expect(optionList(['comida', 'comida', null, 'lanterna', 'pilhas', 'radio-comunicacao']).map(o => o.key))
      .toEqual(['comida', 'lanterna', 'pilhas'])
  })
})

describe('scanResolve — já conhecido', () => {
  it('memória do EOS confiável: READY, sem banco nem curador (CA 8)', async () => {
    const s = setup({ shared: sharedFeijao })
    const r = await scanResolve(s.deps, req())
    expect(r).toMatchObject({ http: 200, body: { status: 'READY', source: 'SHARED', root: { key: 'comida' }, food_type: 'feijao' } })
    expect(s.asked).toEqual([])
    expect(s.curatorCalls()).toBe(0)
    expect(s.inserted).toEqual([])
  })
  it('memória do EOS de confiança baixa e sem confirmação: CONFIRM', async () => {
    const s = setup({ shared: { ...sharedFeijao, confidence: 0.6 } })
    expect((await scanResolve(s.deps, req())).body).toMatchObject({ status: 'CONFIRM', reason: 'LOW_CONFIDENCE', options: [{ key: 'comida' }] })
  })
  it('escolha da casa vale na hora, com o produto do EOS', async () => {
    const s = setup({ shared: sharedFeijao, choice: { root_key: 'comida', food_type: 'arroz' } })
    expect((await scanResolve(s.deps, req())).body).toMatchObject({ status: 'READY', source: 'HOUSEHOLD', food_type: 'arroz', product: { name: 'Feijão Carioca Kicaldo' } })
  })
  it('correção da casa para outra raiz própria usa o rótulo dela, não o nome do EOS (Codex P2)', async () => {
    const fio = { ...sharedFeijao, root_key: 'custom:fio', generic_name: 'fio', food_type: null }
    const r = await scanResolve(setup({ shared: fio, choice: { root_key: 'custom:corda', food_type: null } }).deps, req())
    expect(r.body).toMatchObject({ root: { key: 'custom:corda', pt: 'Corda' }, options: [{ key: 'custom:corda', pt: 'Corda' }] })
    const same = await scanResolve(setup({ shared: fio, choice: { root_key: 'custom:fio', food_type: null } }).deps, req())
    expect(same.body).toMatchObject({ root: { key: 'custom:fio', pt: 'Fio' } })
  })
  it('remédio do EOS confirma; o da casa entra pronto', async () => {
    const med = { ...sharedFeijao, code: DRUG, root_key: 'remedios-reserva', food_type: null, is_medicine: true, confidence: 0.99, confirmations: 4 }
    expect((await scanResolve(setup({ shared: med }).deps, req(DRUG))).body).toMatchObject({ status: 'CONFIRM', reason: 'MEDICINE' })
    expect((await scanResolve(setup({ shared: med, choice: { root_key: 'remedios-reserva', food_type: null } }).deps, req(DRUG))).body)
      .toMatchObject({ status: 'READY', source: 'HOUSEHOLD' })
  })
  it('código conhecido ignora o nome', async () => {
    const s = setup({ shared: sharedFeijao })
    expect((await scanResolve(s.deps, req(FOOD, 'outra coisa'))).body).toMatchObject({ source: 'SHARED', product: { name: 'Feijão Carioca Kicaldo' } })
    expect(s.curatorCalls()).toBe(0)
  })
})

describe('scanResolve — novo, pelo banco', () => {
  it('curador confiante: READY e grava na memória do EOS com a foto do OFF', async () => {
    const s = setup({ answers: { OFF: { status: 'FOUND', product: offProduct } } })
    const r = await scanResolve(s.deps, req())
    expect(r).toMatchObject({ http: 200, body: { status: 'READY', source: 'CURATOR', root: { key: 'comida' }, food_type: 'feijao', product: { image_url: offProduct.imageUrl } } })
    expect(s.inserted).toEqual([{
      code: FOOD, name: 'Feijão Carioca Kicaldo', brand: 'Kicaldo', package_qty: 1, package_unit: 'kg',
      root_key: 'comida', generic_name: 'feijão carioca', food_type: 'feijao', is_medicine: false,
      image_url: offProduct.imageUrl, image_credit: 'Open Food Facts (CC BY-SA)', source: 'OFF', confidence: 0.93, confirmations: 0,
    }])
  })
  it('curador em dúvida: CONFIRM com opções, e grava assim mesmo (não fica pronto noutra casa)', async () => {
    const s = setup({ answers: { OFF: { status: 'FOUND', product: offProduct } }, curator: { root: 'comida', food_type: 'feijao', confidence: 0.6, alternatives: ['custom:feijao-enlatado'] } })
    const r = await scanResolve(s.deps, req())
    expect(r.body).toMatchObject({ status: 'CONFIRM', reason: 'LOW_CONFIDENCE' })
    expect((r.body as { options: Array<{ key: string }> }).options.map(o => o.key)).toEqual(['comida', 'custom:feijao-enlatado'])
    expect(s.inserted[0]).toMatchObject({ root_key: 'comida', confidence: 0.6 })
  })
  it('remédio do openFDA com 0,99: CONFIRM (S5), gravado como remédio', async () => {
    const s = setup({
      answers: { OPENFDA: { status: 'FOUND', product: fdaProduct } },
      curator: { root: 'remedios-reserva', is_medicine: false, confidence: 0.99 },
    })
    const r = await scanResolve(s.deps, req(DRUG))
    expect(r.body).toMatchObject({ status: 'CONFIRM', reason: 'MEDICINE', product: { is_medicine: true } })
    expect(s.inserted[0]).toMatchObject({ is_medicine: true, source: 'OPENFDA', image_url: null })
  })
  it('nome dado pela pessoa classificado como remédio: CONFIRM e gravado como remédio (Codex P2)', async () => {
    const s = setup({ curator: { root: 'remedios-reserva', is_medicine: false, confidence: 0.97 } })
    const r = await scanResolve(s.deps, req(FOOD, 'Paracetamol 500'))
    expect(r.body).toMatchObject({ status: 'CONFIRM', reason: 'MEDICINE', product: { is_medicine: true } })
    expect(s.inserted[0]).toMatchObject({ is_medicine: true, root_key: 'remedios-reserva' })
  })
  it('raiz com marca recusada: CONFIRM sem raiz, nada gravado (S17, CA 12)', async () => {
    const s = setup({ answers: { OFF: { status: 'FOUND', product: offProduct } }, curator: { root: 'custom:feijao-kicaldo', confidence: 0.97 } })
    const r = await scanResolve(s.deps, req())
    expect(r.body).toMatchObject({ status: 'CONFIRM', reason: 'NO_ROOT', root: null, options: [{ key: 'comida' }] })
    expect(s.inserted).toEqual([])
  })
  it('curador fora do ar: CONFIRM com a opção do banco, nada gravado', async () => {
    const s = setup({ answers: { OPENFDA: { status: 'FOUND', product: fdaProduct } }, curator: new Error('down') })
    const r = await scanResolve(s.deps, req(DRUG))
    expect(r.body).toMatchObject({ status: 'CONFIRM', root: null, options: [{ key: 'remedios-reserva' }], product: { is_medicine: true } })
    expect(s.inserted).toEqual([])
  })
  it('outra casa gravou primeiro: a resposta é a dela', async () => {
    const theirs = { ...sharedFeijao, food_type: 'enlatado', confirmations: 1 }
    const s = setup({ answers: { OFF: { status: 'FOUND', product: offProduct } }, insertResult: false, sharedAfterInsert: theirs })
    expect((await scanResolve(s.deps, req())).body).toMatchObject({ status: 'READY', source: 'SHARED', food_type: 'enlatado' })
  })
  it('orçamento do curador esgotado → 429', async () => {
    const s = setup({ answers: { OFF: { status: 'FOUND', product: offProduct } }, budget: false })
    expect(await scanResolve(s.deps, req())).toEqual({ http: 429, body: { status: 'LIMITED' } })
    expect(s.inserted).toEqual([])
  })
})

describe('scanResolve — ninguém conhece', () => {
  it('sem nome: ASK_NAME, sem curador', async () => {
    const s = setup()
    expect(await scanResolve(s.deps, req())).toEqual({
      http: 200, body: { status: 'ASK_NAME', code: FOOD, product: null, root: null, food_type: null, source: null, options: [] },
    })
    expect(s.curatorCalls()).toBe(0)
  })
  it('com o nome da pessoa: sem bancos, curador pelo nome, grava como PERSON (S6)', async () => {
    const s = setup({ curator: { root: 'custom:corda', generic_name: 'corda', confidence: 0.9 } })
    const r = await scanResolve(s.deps, req(FOOD, '  Corda de polipropileno 50 m  '))
    expect(r.body).toMatchObject({ status: 'READY', root: { key: 'custom:corda', pt: 'Corda' }, product: { name: 'Corda de polipropileno 50 m' } })
    expect(s.asked).toEqual([])
    expect(s.inserted[0]).toMatchObject({ source: 'PERSON', name: 'Corda de polipropileno 50 m', root_key: 'custom:corda', image_url: null })
  })
  it('nome é cortado em 120 caracteres', async () => {
    const s = setup()
    await scanResolve(s.deps, req(FOOD, 'x'.repeat(200)))
    expect(s.inserted[0].name).toHaveLength(120)
  })
  it('nome vazio é como sem nome', async () => {
    const s = setup()
    expect((await scanResolve(s.deps, req(FOOD, '   '))).body).toMatchObject({ status: 'ASK_NAME' })
  })
})

describe('scanResolve — limites e rede', () => {
  it('60 leituras por minuto por conta → 429 antes de tudo', async () => {
    const s = setup({ shared: sharedFeijao, deny: ['scan-resolve:paulo'] })
    expect(await scanResolve(s.deps, req())).toEqual({ http: 429, body: { status: 'LIMITED' } })
  })
  it('limite dos bancos da conta → 429', async () => {
    const s = setup({ deny: ['scan-bank:acct:paulo'] })
    expect(await scanResolve(s.deps, req())).toEqual({ http: 429, body: { status: 'LIMITED' } })
  })
  it('banco fora do ar e nenhum achou → 503 PENDING', async () => {
    const s = setup({ answers: { OFF: { status: 'UNAVAILABLE' } } })
    expect(await scanResolve(s.deps, req())).toEqual({ http: 503, body: { status: 'PENDING' } })
  })
})
