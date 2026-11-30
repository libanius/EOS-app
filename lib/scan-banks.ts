/**
 * Bancos públicos de produtos (STOCK-ROOT-001 §4.5, v1.2, D-249).
 *
 * Open Food Facts (comida, ODbL), openFDA (remédios dos EUA, domínio público) e
 * UPCitemdb (o resto, plano grátis). Cada um responde FOUND, NOT_FOUND,
 * LIMITED ou UNAVAILABLE; a leitura das respostas é pura e testada com o
 * formato real de cada banco. Nada aqui grava no banco de dados.
 */

import type { Bank } from './scan-rules'

export const BANK_TIMEOUT_MS = 4000
export const OFF_CREDIT = 'Open Food Facts (CC BY-SA)'
const UA = 'EOS Emergency Operating System/1.0 (+https://eos-app-fawn.vercel.app)'

export type BankProduct = {
  source: Bank
  name: string
  brand: string | null
  genericName: string | null
  packageQty: number | null
  packageUnit: string | null
  categories: string[]
  isMedicine: boolean
  imageUrl: string | null
  imageCredit: string | null
}

export type BankAnswer =
  | { status: 'FOUND'; product: BankProduct }
  | { status: 'NOT_FOUND' | 'LIMITED' | 'UNAVAILABLE' }

/* ── Código no formato de cada banco ───────────────────────────────────── */

/** GTIN-14 → o que o banco conhece: 13 para OFF/UPCitemdb, 12 (UPC-A) para openFDA. */
export function codeForBank(code: string, bank: Bank): string {
  if (bank === 'OPENFDA') return code.slice(2)
  return code.startsWith('0') ? code.slice(1) : code
}

/* ── Texto da embalagem → tamanho ──────────────────────────────────────── */

export type Package = { qty: number; unit: string }

/** "1,5" → 1.5; "1,000" → 1000. */
function num(raw: string): number {
  const s = /^\d{1,3}(,\d{3})+$/.test(raw) ? raw.replace(/,/g, '') : raw.replace(',', '.')
  return Number(s)
}

const MEASURE_UNIT: Array<[RegExp, string, number]> = [
  [/^fl\.?\s*oz$/, 'fl oz', 1],
  [/^kg$|^kilos?$|^quilos?$/, 'kg', 1],
  [/^mg$/, 'g', 0.001],
  [/^g$|^gr$|^gramas?$|^grams?$/, 'g', 1],
  [/^lbs?$|^pounds?$/, 'lb', 1],
  [/^oz$|^ounces?$/, 'oz', 1],
  [/^ml$|^mililitros?$|^milliliters?$/, 'ml', 1],
  [/^cl$/, 'cl', 1],
  [/^l$|^lt$|^litros?$|^liters?$|^litres?$/, 'L', 1],
  [/^gal$|^gallons?$|^gal[aã]o$/, 'gal', 1],
]
const MEASURE_RE = /(\d+(?:[.,]\d+)*)\s*(fl\.?\s*oz|kg|kilos?|quilos?|mg|gramas?|grams?|gr|g|lbs?|pounds?|ounces?|oz|ml|mililitros?|milliliters?|cl|litros?|liters?|litres?|lt|l|gallons?|gal[aã]o|gal)(?![a-z])/i
const MULTI_RE = /(\d+)\s*[x×]\s*(\d+(?:[.,]\d+)*)\s*(fl\.?\s*oz|kg|mg|g|lbs?|oz|ml|cl|l|gal)(?![a-z])/i
const COUNT_RE = /(\d+)\s*-?\s*(ct|count|pack|pk|pcs?|un|unid|unidades|units?|unidade)(?![a-z])/i

function measureUnit(raw: string): [string, number] | null {
  const t = raw.toLowerCase().trim()
  for (const [re, unit, f] of MEASURE_UNIT) if (re.test(t)) return [unit, f]
  return null
}

const r3 = (n: number) => Math.round(n * 1000) / 1000

/** O tamanho da embalagem a partir do texto do banco, ou null. */
export function parsePackage(text: unknown): Package | null {
  if (typeof text !== 'string' || !text.trim()) return null
  const t = text.replace(/ /g, ' ')

  const multi = MULTI_RE.exec(t)
  if (multi) {
    const u = measureUnit(multi[3])
    const n = Number(multi[1])
    const each = num(multi[2])
    if (u && n > 0 && each > 0) return { qty: r3(n * each * u[1]), unit: u[0] }
  }

  const m = MEASURE_RE.exec(t)
  const c = COUNT_RE.exec(t)
  if (m) {
    const u = measureUnit(m[2])
    const v = num(m[1])
    if (u && v > 0) {
      const count = c ? Number(c[1]) : 1
      return { qty: r3(v * u[1] * (count > 0 ? count : 1)), unit: u[0] }
    }
  }
  if (c) {
    const n = Number(c[1])
    if (n > 0) return { qty: n, unit: 'un' }
  }
  return null
}

/* ── Leitura de cada banco ─────────────────────────────────────────────── */

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)
const first = (v: unknown): string | null => (Array.isArray(v) ? str(v[0]) : str(v))

/** Só link https de *.openfoodfacts.org (D-S7). */
export function offImage(url: unknown): string | null {
  const s = str(url)
  if (!s) return null
  try {
    const u = new URL(s)
    if (u.protocol !== 'https:') return null
    if (u.hostname !== 'openfoodfacts.org' && !u.hostname.endsWith('.openfoodfacts.org')) return null
    return u.toString()
  } catch {
    return null
  }
}

export function parseOff(json: unknown): BankProduct | null {
  const j = json as { status?: unknown; product?: Record<string, unknown> } | null
  const p = j?.product
  if (!p || typeof p !== 'object') return null
  if (j?.status !== undefined && j.status !== 1 && j.status !== 'success' && j.status !== 'success_with_warnings') return null
  const name = str(p.product_name_pt) ?? str(p.product_name) ?? str(p.product_name_en) ?? str(p.generic_name)
  if (!name) return null

  let pkg: Package | null = null
  const q = typeof p.product_quantity === 'number' ? p.product_quantity : Number(str(p.product_quantity) ?? NaN)
  const qu = str(p.product_quantity_unit)
  if (Number.isFinite(q) && q > 0 && qu) pkg = parsePackage(`${q} ${qu}`)
  if (!pkg) pkg = parsePackage(p.quantity)

  const image = offImage(p.image_front_url)
  const brands = str(p.brands)
  return {
    source: 'OFF',
    name,
    brand: brands ? brands.split(',')[0].trim() || null : null,
    genericName: str(p.generic_name),
    packageQty: pkg?.qty ?? null,
    packageUnit: pkg?.unit ?? null,
    categories: Array.isArray(p.categories_tags) ? p.categories_tags.filter((c): c is string => typeof c === 'string') : [],
    isMedicine: false,
    imageUrl: image,
    imageCredit: image ? OFF_CREDIT : null,
  }
}

export function parseOpenFda(json: unknown): BankProduct | null {
  const r = (json as { results?: unknown[] } | null)?.results
  const rec = Array.isArray(r) ? (r[0] as { openfda?: Record<string, unknown> } | undefined) : undefined
  const o = rec?.openfda
  if (!o) return null
  const name = first(o.brand_name) ?? first(o.generic_name)
  if (!name) return null
  return {
    source: 'OPENFDA',
    name,
    brand: first(o.manufacturer_name),
    genericName: first(o.generic_name),
    packageQty: null,
    packageUnit: null,
    categories: [first(o.product_type), first(o.route)].filter((c): c is string => !!c),
    isMedicine: true,
    imageUrl: null,
    imageCredit: null,
  }
}

export function parseUpcItemDb(json: unknown): BankProduct | null {
  const items = (json as { items?: unknown[] } | null)?.items
  const it = Array.isArray(items) ? (items[0] as Record<string, unknown> | undefined) : undefined
  if (!it) return null
  const name = str(it.title)
  if (!name) return null
  const pkg = parsePackage(it.size) ?? parsePackage(name)
  const cat = str(it.category)
  return {
    source: 'UPCITEMDB',
    name,
    brand: str(it.brand),
    genericName: null,
    packageQty: pkg?.qty ?? null,
    packageUnit: pkg?.unit ?? null,
    categories: cat ? [cat] : [],
    isMedicine: false,
    imageUrl: null, // D-S7: fotos de loja, licença não aberta
    imageCredit: null,
  }
}

/* ── Chamada a cada banco ──────────────────────────────────────────────── */

export function bankUrl(bank: Bank, code: string, env: { OPENFDA_API_KEY?: string } = {}): string {
  const c = codeForBank(code, bank)
  if (bank === 'OFF') {
    const fields = 'product_name,product_name_pt,product_name_en,generic_name,brands,product_quantity,product_quantity_unit,quantity,categories_tags,image_front_url'
    return `https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=${fields}`
  }
  if (bank === 'OPENFDA') {
    const search = `openfda.upc:("${c}" OR "0${c}")`
    const key = env.OPENFDA_API_KEY ? `api_key=${encodeURIComponent(env.OPENFDA_API_KEY)}&` : ''
    return `https://api.fda.gov/drug/label.json?${key}search=${encodeURIComponent(search)}&limit=1`
  }
  return `https://api.upcitemdb.com/prod/trial/lookup?upc=${c}`
}

const PARSERS: Record<Bank, (j: unknown) => BankProduct | null> = {
  OFF: parseOff,
  OPENFDA: parseOpenFda,
  UPCITEMDB: parseUpcItemDb,
}

/** Uma consulta a um banco, com tempo máximo. Nunca lança. */
export async function askBank(
  bank: Bank,
  code: string,
  fetchImpl: typeof fetch,
  env: { OPENFDA_API_KEY?: string } = {},
): Promise<BankAnswer> {
  let res: Response
  try {
    res = await fetchImpl(bankUrl(bank, code, env), {
      headers: { 'User-Agent': UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(BANK_TIMEOUT_MS),
      cache: 'no-store',
    })
  } catch {
    return { status: 'UNAVAILABLE' }
  }
  if (res.status === 429) return { status: 'LIMITED' }
  if (res.status === 404) return { status: 'NOT_FOUND' }
  if (res.status >= 500) return { status: 'UNAVAILABLE' }
  if (!res.ok) return { status: 'NOT_FOUND' }
  let json: unknown
  try {
    json = await res.json()
  } catch {
    return { status: 'UNAVAILABLE' }
  }
  const product = PARSERS[bank](json)
  return product ? { status: 'FOUND', product } : { status: 'NOT_FOUND' }
}
