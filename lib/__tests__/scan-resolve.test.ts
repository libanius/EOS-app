/** STOCK-ROOT-001 / ROOT-T03 — a cadeia no servidor (§4.5 v1.2). */

import {
  ACCOUNT_LIMITS,
  BANK_LIMITS,
  CACHE_TTL_MS,
  clearBankCache,
  householdKeyFor,
  resolveCode,
  type ResolveDeps,
  type SharedRow,
} from '@/lib/scan-resolve'
import type { BankAnswer, BankProduct } from '@/lib/scan-banks'
import type { Bank } from '@/lib/scan-rules'

const FOOD = '07891000100103'
const DRUG = '00300450449054'

const product = (source: Bank, name = 'Feijão Carioca'): BankProduct => ({
  source, name, brand: null, genericName: null, packageQty: 1, packageUnit: 'kg',
  categories: [], isMedicine: source === 'OPENFDA', imageUrl: null, imageCredit: null,
})

const shared: SharedRow = {
  code: FOOD, name: 'Feijão Carioca Kicaldo 1 kg', brand: 'Kicaldo', package_qty: 1, package_unit: 'kg',
  root_key: 'comida', generic_name: 'feijão carioca', food_type: 'feijao', is_medicine: false,
  image_url: null, image_credit: null, source: 'OFF', confidence: 0.95, confirmations: 1,
}

function fake(over: Partial<ResolveDeps> & { answers?: Partial<Record<Bank, BankAnswer>>; deny?: string[] } = {}) {
  let clock = 1_000_000
  const asked: Bank[] = []
  const consumed: string[] = []
  const deps: ResolveDeps = {
    readChoice: async () => null,
    readShared: async () => null,
    consume: async key => {
      consumed.push(key)
      return !(over.deny ?? []).some(d => key.startsWith(d))
    },
    ask: async bank => {
      asked.push(bank)
      return over.answers?.[bank] ?? { status: 'NOT_FOUND' }
    },
    now: () => clock,
    ...over,
  }
  return { deps, asked, consumed, tick: (ms: number) => { clock += ms } }
}

const input = (code = FOOD) => ({ code, userId: 'paulo', householdKey: 'circle:c1' })

beforeEach(() => clearBankCache())

describe('resolveCode — memórias', () => {
  it('escolha da casa vem primeiro, com a entrada do EOS ao lado; nenhum banco', async () => {
    const f = fake({ readChoice: async () => ({ root_key: 'comida', food_type: 'arroz' }), readShared: async () => shared })
    expect(await resolveCode(f.deps, input())).toEqual({ kind: 'HOUSEHOLD', choice: { root_key: 'comida', food_type: 'arroz' }, shared })
    expect(f.asked).toEqual([])
    expect(f.consumed).toEqual([])
  })
  it('memória do EOS sem gastar limite nem banco (CA 8)', async () => {
    const f = fake({ readShared: async () => shared })
    expect(await resolveCode(f.deps, input())).toEqual({ kind: 'SHARED', shared })
    expect(f.asked).toEqual([])
    expect(f.consumed).toEqual([])
  })
  it('lê a escolha pela chave da casa', async () => {
    const seen: string[] = []
    const f = fake({ readChoice: async k => { seen.push(k); return null } })
    await resolveCode(f.deps, input())
    expect(seen).toEqual(['circle:c1'])
  })
})

describe('resolveCode — bancos', () => {
  it('para no primeiro FOUND, na ordem OFF → UPCitemdb', async () => {
    const f = fake({ answers: { OFF: { status: 'FOUND', product: product('OFF') } } })
    expect(await resolveCode(f.deps, input())).toEqual({ kind: 'FOUND', product: product('OFF') })
    expect(f.asked).toEqual(['OFF'])
  })
  it('remédio dos EUA passa pelo openFDA', async () => {
    const f = fake({ answers: { OPENFDA: { status: 'FOUND', product: product('OPENFDA', 'Tylenol') } } })
    const r = await resolveCode(f.deps, input(DRUG))
    expect(r).toMatchObject({ kind: 'FOUND', product: { source: 'OPENFDA', isMedicine: true } })
    expect(f.asked).toEqual(['OFF', 'OPENFDA'])
  })
  it('ninguém conhece → NOT_FOUND (pede o nome, S6)', async () => {
    const f = fake()
    expect(await resolveCode(f.deps, input())).toEqual({ kind: 'NOT_FOUND' })
    expect(f.asked).toEqual(['OFF', 'UPCITEMDB'])
  })
  it('algum fora do ar e nenhum achou → PENDING', async () => {
    const f = fake({ answers: { OFF: { status: 'UNAVAILABLE' } } })
    expect(await resolveCode(f.deps, input())).toEqual({ kind: 'PENDING' })
  })
  it('fora do ar num e achado no outro → FOUND', async () => {
    const f = fake({ answers: { OFF: { status: 'UNAVAILABLE' }, UPCITEMDB: { status: 'FOUND', product: product('UPCITEMDB') } } })
    expect(await resolveCode(f.deps, input())).toMatchObject({ kind: 'FOUND' })
  })
  it('limite do UPCitemdb (deles) → NOT_FOUND, nada quebra (S12)', async () => {
    const f = fake({ answers: { UPCITEMDB: { status: 'LIMITED' } } })
    expect(await resolveCode(f.deps, input())).toEqual({ kind: 'NOT_FOUND' })
  })
  it('limite do EOS para um banco: pula o banco sem chamá-lo', async () => {
    const f = fake({ deny: ['scan-bank:UPCITEMDB'] })
    expect(await resolveCode(f.deps, input())).toEqual({ kind: 'NOT_FOUND' })
    expect(f.asked).toEqual(['OFF'])
  })
  it('limite da conta → LIMITED, nenhum banco', async () => {
    const f = fake({ deny: ['scan-bank:acct:paulo'] })
    expect(await resolveCode(f.deps, input())).toEqual({ kind: 'LIMITED' })
    expect(f.asked).toEqual([])
  })
  it('limites: conta (dia, minuto) e cada banco, janela longa primeiro', async () => {
    const f = fake()
    await resolveCode(f.deps, input())
    expect(f.consumed).toEqual([
      'scan-bank:acct:paulo:86400', 'scan-bank:acct:paulo:60',
      'scan-bank:OFF:60',
      'scan-bank:UPCITEMDB:86400', 'scan-bank:UPCITEMDB:60',
    ])
  })
  it('os números do spec', () => {
    expect(ACCOUNT_LIMITS).toEqual([{ limit: 100, windowSeconds: 86400 }, { limit: 20, windowSeconds: 60 }])
    expect(BANK_LIMITS.OFF).toEqual([{ limit: 90, windowSeconds: 60 }])
    expect(BANK_LIMITS.OPENFDA).toEqual([{ limit: 900, windowSeconds: 86400 }, { limit: 200, windowSeconds: 60 }])
    expect(BANK_LIMITS.UPCITEMDB).toEqual([{ limit: 95, windowSeconds: 86400 }, { limit: 6, windowSeconds: 60 }])
  })
})

describe('resolveCode — cache curto', () => {
  it('FOUND fica 15 min: a segunda leitura não chama banco nem gasta limite', async () => {
    const f = fake({ answers: { OFF: { status: 'FOUND', product: product('OFF') } } })
    await resolveCode(f.deps, input())
    f.asked.length = 0
    f.consumed.length = 0
    f.tick(CACHE_TTL_MS - 1)
    expect(await resolveCode(f.deps, input())).toMatchObject({ kind: 'FOUND' })
    expect(f.asked).toEqual([])
    expect(f.consumed).toEqual([])
  })
  it('depois de 15 min consulta de novo', async () => {
    const f = fake({ answers: { OFF: { status: 'FOUND', product: product('OFF') } } })
    await resolveCode(f.deps, input())
    f.tick(CACHE_TTL_MS + 1)
    f.asked.length = 0
    await resolveCode(f.deps, input())
    expect(f.asked).toEqual(['OFF'])
  })
  it('NOT_FOUND também fica; PENDING e LIMITED não', async () => {
    const nf = fake()
    await resolveCode(nf.deps, input())
    nf.asked.length = 0
    await resolveCode(nf.deps, input())
    expect(nf.asked).toEqual([])

    clearBankCache()
    const down = fake({ answers: { OFF: { status: 'UNAVAILABLE' } } })
    await resolveCode(down.deps, input())
    down.asked.length = 0
    await resolveCode(down.deps, input())
    expect(down.asked).toEqual(['OFF', 'UPCITEMDB'])

    clearBankCache()
    const lim = fake({ deny: ['scan-bank:acct'] })
    await resolveCode(lim.deps, input())
    const again = fake()
    await resolveCode(again.deps, input())
    expect(again.asked).toEqual(['OFF', 'UPCITEMDB'])
  })
  it('NOT_FOUND com algum banco em limite não entra no cache (Codex P2)', async () => {
    const eos = fake({ deny: ['scan-bank:UPCITEMDB'] })
    expect(await resolveCode(eos.deps, input())).toEqual({ kind: 'NOT_FOUND' })
    const theirs = fake({ answers: { UPCITEMDB: { status: 'LIMITED' } } })
    expect(await resolveCode(theirs.deps, input())).toEqual({ kind: 'NOT_FOUND' })
    const later = fake({ answers: { UPCITEMDB: { status: 'FOUND', product: product('UPCITEMDB') } } })
    expect(await resolveCode(later.deps, input())).toMatchObject({ kind: 'FOUND', product: { source: 'UPCITEMDB' } })
    expect(later.asked).toEqual(['OFF', 'UPCITEMDB'])
  })
  it('memória do EOS vence o cache (alguém classificou nesse meio tempo)', async () => {
    const f = fake({ answers: { OFF: { status: 'FOUND', product: product('OFF') } } })
    await resolveCode(f.deps, input())
    const g = fake({ readShared: async () => shared })
    expect(await resolveCode(g.deps, input())).toEqual({ kind: 'SHARED', shared })
  })
})

describe('householdKeyFor', () => {
  const admin = (row: unknown, error: unknown = null) => {
    const q: Record<string, unknown> = {}
    q.select = () => q
    q.eq = () => q
    q.maybeSingle = async () => ({ data: row, error })
    return { from: () => q } as never
  }
  it('círculo onde mora (confirmado)', async () => {
    expect(await householdKeyFor(admin({ circle_id: 'c1' }), 'paulo')).toBe('circle:c1')
  })
  it('mora sozinho → a própria conta', async () => {
    expect(await householdKeyFor(admin(null), 'paulo')).toBe('user:paulo')
  })
  it('erro de leitura não vira "mora sozinho"', async () => {
    await expect(householdKeyFor(admin(null, { message: 'x' }), 'paulo')).rejects.toThrow('circle_members')
  })
})
