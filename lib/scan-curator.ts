/**
 * O curador por IA (STOCK-ROOT-001 §3.7, §4.6; v1.3, D-250).
 *
 * O modelo SUGERE a raiz; `checkCurator` é quem decide o que vale. Remédio nunca
 * vira "não remédio", raiz própria com marca ou tamanho é recusada (S17) e o tipo
 * de comida só existe na raiz `comida`.
 */

import { canonicalKey } from './checklist'
import { FOOD_TYPES, type FoodType } from './inventory'
import { catalogRootByName, rootListForPrompt } from './proposal-key'
import { CUSTOM_PREFIX, catalogEntry, customKey } from './resource-catalog'

export const CURATOR_TIMEOUT_MS = 8000

export type CuratorInput = {
  name: string
  brand: string | null
  categories: string[]
  packageQty: number | null
  packageUnit: string | null
  isMedicine: boolean
}

export type CuratorResult = {
  root: string | null
  genericName: string | null
  foodType: FoodType | null
  confidence: number
  isMedicine: boolean
  alternatives: string[]
}

/* ── Pedido ao modelo ──────────────────────────────────────────────────── */

export function curatorMessages(input: CuratorInput): Array<{ role: 'system' | 'user'; content: string }> {
  const system = [
    'Você é o curador de produtos do EOS, um app de preparação para emergências.',
    'Classifique o produto numa RAIZ: o que a coisa é, não a marca.',
    `Raízes do catálogo (use a chave): ${rootListForPrompt(true)}.`,
    `Tipos de comida: ${FOOD_TYPES.join(', ')}.`,
    'Regras:',
    '- Prefira uma raiz do catálogo.',
    '- Comida é sempre "comida", com "food_type" de um dos tipos.',
    '- Remédio é "remedios-reserva" com "is_medicine": true.',
    '- Só quando nada do catálogo serve, use "custom:<nome genérico>": sem marca, sem tamanho, sem número (ex.: "custom:corda").',
    '- Até 2 raízes alternativas em "alternatives".',
    '- "confidence" de 0 a 1, honesta: abaixo de 0.85 se tiver dúvida.',
    'Responda SOMENTE JSON: {"root": string, "generic_name": string, "food_type": string|null, "confidence": number, "is_medicine": boolean, "alternatives": string[]}',
  ].join('\n')
  const pkg = input.packageQty && input.packageUnit ? `${input.packageQty} ${input.packageUnit}` : 'desconhecido'
  const user = [
    `Nome: ${input.name}`,
    `Marca: ${input.brand ?? 'desconhecida'}`,
    `Categorias: ${input.categories.slice(0, 8).join(', ') || 'nenhuma'}`,
    `Embalagem: ${pkg}`,
    `O banco diz que é remédio: ${input.isMedicine ? 'sim' : 'não'}`,
  ].join('\n')
  return [{ role: 'system', content: system }, { role: 'user', content: user }]
}

/* ── Conferência (a regra que vale) ────────────────────────────────────── */

const UNIT_WORDS = new Set(['g', 'kg', 'mg', 'ml', 'l', 'lt', 'oz', 'lb', 'lbs', 'gal', 'ct', 'pack', 'pk', 'un', 'cl', 'litro', 'litros', 'grama', 'gramas'])

/** Raiz própria aceitável: genérica, sem marca e sem tamanho (S17). */
export function isGenericSlug(slug: string, brand: string | null): boolean {
  if (!slug || slug.length > 40) return false
  if (/\d/.test(slug)) return false
  const words = slug.split('-').filter(Boolean)
  if (!words.length || words.length > 4) return false
  if (words.some(w => UNIT_WORDS.has(w))) return false
  const brandWords = canonicalKey(brand ?? '').split('-').filter(w => w.length >= 3)
  if (brandWords.some(b => words.includes(b))) return false
  return true
}

/** Uma raiz sugerida → raiz aceita, ou null. */
export function checkRoot(raw: unknown, brand: string | null): string | null {
  if (typeof raw !== 'string') return null
  const s = raw.trim()
  if (!s) return null
  if (catalogEntry(s)) return s
  const name = s.startsWith(CUSTOM_PREFIX) ? s.slice(CUSTOM_PREFIX.length).replace(/-/g, ' ') : s
  const byName = catalogRootByName(name)
  if (byName) return byName
  const key = customKey(name)
  if (!key) return null
  return isGenericSlug(key.slice(CUSTOM_PREFIX.length), brand) ? key : null
}

const clamp01 = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0)

export function checkCurator(raw: unknown, input: Pick<CuratorInput, 'brand' | 'isMedicine'>): CuratorResult {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const root = checkRoot(r.root, input.brand)
  let foodType: FoodType | null = null
  if (root === 'comida') {
    foodType = (FOOD_TYPES as readonly string[]).includes(r.food_type as string) ? (r.food_type as FoodType) : 'outro'
  }
  const generic = typeof r.generic_name === 'string' && r.generic_name.trim() ? r.generic_name.trim().slice(0, 60) : null
  const alts: string[] = []
  if (Array.isArray(r.alternatives)) {
    for (const a of r.alternatives) {
      const k = checkRoot(a, input.brand)
      if (k && k !== root && !alts.includes(k)) alts.push(k)
      if (alts.length === 2) break
    }
  }
  return {
    root,
    genericName: generic,
    foodType,
    confidence: clamp01(r.confidence),
    // Raiz de remédio é remédio, diga o modelo o que disser (Codex P2, PR #51).
    isMedicine: input.isMedicine || r.is_medicine === true || root === 'remedios-reserva',
    alternatives: alts,
  }
}

/* ── Chamada ───────────────────────────────────────────────────────────── */

/** Recebe as mensagens e devolve o texto JSON do modelo (ou lança). */
export type Complete = (messages: ReturnType<typeof curatorMessages>, signal: AbortSignal) => Promise<string>

/** O curador inteiro. `null` = falhou (erro, tempo, JSON inválido): a linha pede confirmação. */
export async function curate(input: CuratorInput, complete: Complete): Promise<CuratorResult | null> {
  try {
    const text = await complete(curatorMessages(input), AbortSignal.timeout(CURATOR_TIMEOUT_MS))
    return checkCurator(JSON.parse(text) as unknown, input)
  } catch {
    return null
  }
}

/** O `complete` real, com o modelo do app. */
export async function openAiComplete(messages: ReturnType<typeof curatorMessages>, signal: AbortSignal): Promise<string> {
  const { getOpenAIClient, getOpenAIModel, generationParams } = await import('./openai')
  const model = getOpenAIModel()
  const res = await getOpenAIClient().chat.completions.create(
    {
      model,
      messages,
      response_format: { type: 'json_object' },
      ...generationParams(model, { maxOutputTokens: 300, temperature: 0 }),
    },
    { signal },
  )
  return res.choices[0]?.message?.content ?? ''
}
