/**
 * A lista do scanner no aparelho (STOCK-ROOT-001 §4.8, v1.5, D-252).
 *
 * Puro: o que cada leitura, resposta do servidor e toque fazem na lista. A tela
 * (`components/stock/ScannerSheet.tsx`) só chama estas funções e desenha.
 */

import { catalogEntry } from './resource-catalog'
import { applyExit, entryQuantity, exitTarget, normalizeGtin } from './scan-rules'
import type { ScanResolveBody, RootLabel } from './scan-service'
import type { Pending } from './scan-commit'
import type { ApiHouse } from './stock-view'

export type Mode = 'in' | 'out'
export type LineStatus = 'LOADING' | 'READY' | 'CONFIRM' | 'ASK_NAME' | 'PENDING' | 'ERROR'
type Measure = { qty: number; unit: string }

export type CartLine = {
  code: string
  format: string | null
  qty: number
  lastReadAt: number
  status: LineStatus
  /** Erro para mostrar (429, 500). */
  error: 'LIMITED' | 'FAILED' | null
  /** A última resposta de `/api/scan/resolve`. */
  answer: ScanResolveBody | null
  root: string | null
  rootLabel: RootLabel | null
  foodType: string | null
  confirmed: boolean
  size: Measure | null
  amount: Measure | null
  holdingId: string | null
  /** O que o servidor pediu ao Concluir (§4.7). */
  server: Pending | null
  fromCache: boolean
}

export const SAME_READ_MS = 2000
export const MAX_QTY = 99

/* ── Leitura ───────────────────────────────────────────────────────────── */

export type ReadResult = { lines: CartLine[]; outcome: 'NEW' | 'MORE' | 'IGNORED' | 'INVALID'; code: string | null }

/** Uma leitura da câmera ou do campo "Digitar o código" (S2, S3). */
export function addRead(lines: CartLine[], raw: string, format: string | null, now: number): ReadResult {
  const code = normalizeGtin(raw, format)
  if (!code) return { lines, outcome: 'INVALID', code: null }
  const at = lines.findIndex(l => l.code === code)
  if (at >= 0) {
    const l = lines[at]
    if (now - l.lastReadAt < SAME_READ_MS) return { lines, outcome: 'IGNORED', code }
    const next = lines.slice()
    next[at] = { ...l, qty: Math.min(MAX_QTY, l.qty + 1), lastReadAt: now }
    return { lines: next, outcome: 'MORE', code }
  }
  const line: CartLine = {
    code, format, qty: 1, lastReadAt: now, status: 'LOADING', error: null, answer: null,
    root: null, rootLabel: null, foodType: null, confirmed: false, size: null, amount: null,
    holdingId: null, server: null, fromCache: false,
  }
  return { lines: [line, ...lines], outcome: 'NEW', code }
}

const patch = (lines: CartLine[], code: string, f: (l: CartLine) => CartLine): CartLine[] =>
  lines.map(l => (l.code === code ? f(l) : l))

/** O código como vem impresso: sem os zeros que o GTIN-14 põe na frente (EAN-8, UPC-A ou EAN-13). */
export function printedCode(code: string): string {
  const s = code.replace(/^0+/, '')
  return s.length <= 8 ? s.padStart(8, '0') : s.length <= 12 ? s.padStart(12, '0') : s
}

/* ── Resposta de /api/scan/resolve ─────────────────────────────────────── */

export type ResolveOutcome =
  | { http: number; body: unknown }
  | { offline: true }

export function applyResolve(lines: CartLine[], code: string, out: ResolveOutcome, fromCache = false): CartLine[] {
  return patch(lines, code, l => {
    if ('offline' in out || out.http === 503) return { ...l, status: 'PENDING', error: null }
    if (out.http === 429) return { ...l, status: 'ERROR', error: 'LIMITED' }
    const b = out.body as ScanResolveBody | null
    if (out.http !== 200 || !b || !b.status) return { ...l, status: 'ERROR', error: 'FAILED' }
    if (b.status === 'ASK_NAME') return { ...l, status: 'ASK_NAME', error: null, answer: b }
    return {
      ...l,
      status: b.status,
      error: null,
      answer: b,
      // Uma escolha que a pessoa já fez nesta linha vale mais que a resposta nova.
      root: l.confirmed ? l.root : b.root?.key ?? null,
      rootLabel: l.confirmed ? l.rootLabel : b.root ?? null,
      foodType: l.confirmed ? l.foodType : b.food_type ?? null,
      fromCache,
    }
  })
}

/* ── Toques na linha ───────────────────────────────────────────────────── */

export function chooseRoot(lines: CartLine[], code: string, root: RootLabel, foodType: string | null): CartLine[] {
  return patch(lines, code, l => ({
    ...l, root: root.key, rootLabel: root, foodType: root.key === 'comida' ? foodType : null, confirmed: true,
    server: l.server?.reason === 'NEEDS_CONFIRM' ? null : l.server,
  }))
}

export function setFoodType(lines: CartLine[], code: string, foodType: string): CartLine[] {
  return patch(lines, code, l => ({ ...l, foodType, confirmed: true }))
}

export function setQty(lines: CartLine[], code: string, qty: number): CartLine[] {
  return patch(lines, code, l => ({ ...l, qty: Math.max(1, Math.min(MAX_QTY, Math.round(qty) || 1)) }))
}

export function removeLine(lines: CartLine[], code: string): CartLine[] {
  return lines.filter(l => l.code !== code)
}

export function setSize(lines: CartLine[], code: string, size: Measure): CartLine[] {
  return patch(lines, code, l => ({ ...l, size, server: l.server?.reason === 'NEEDS_SIZE' ? null : l.server }))
}

export function setAmount(lines: CartLine[], code: string, amount: Measure): CartLine[] {
  return patch(lines, code, l => ({ ...l, amount, server: l.server?.reason === 'NEEDS_AMOUNT' ? null : l.server }))
}

export function setHolding(lines: CartLine[], code: string, holdingId: string): CartLine[] {
  return patch(lines, code, l => ({
    ...l, holdingId, server: l.server && (l.server.reason === 'ASK' || l.server.reason === 'CONFIRM_ROOT') ? null : l.server,
  }))
}

/** Volta a consultar: as linhas "A classificar" quando a rede volta, ou "Tentar de novo". */
export function markLoading(lines: CartLine[], code: string): CartLine[] {
  return patch(lines, code, l => ({ ...l, status: 'LOADING', error: null }))
}

/* ── Saída: o que a folha já sabe antes de Concluir (§4.8) ─────────────── */

export type ExitPreview =
  | { kind: 'WAIT' }
  | { kind: 'ITEM'; holdingId: string; label: string; locationId: string; before: number; after: number | null; unit: string | null }
  | { kind: 'ASK' | 'CONFIRM_ROOT'; options: Array<{ holdingId: string; label: string; locationId: string; quantity: number; unit: string | null }> }
  | { kind: 'NONE' }

export function exitPreview(house: ApiHouse, line: CartLine, locationId: string): ExitPreview {
  if (!line.root) return { kind: 'WAIT' }
  const items = house.items.map(i => ({
    id: i.id, profileId: i.profileId, locationId: i.locationId, resourceKey: i.resourceKey,
    barcode: i.barcode ?? null, quantity: i.quantity, unit: i.unit, foodType: i.foodType, label: i.label,
  }))
  const byId = new Map(items.map(i => [i.id, i]))
  let chosen = line.holdingId ? byId.get(line.holdingId) ?? null : null
  if (!chosen) {
    const t = exitTarget({
      holdings: items, locations: house.locations, code: line.code, root: line.root,
      foodType: line.root === 'comida' ? line.foodType : null, locationId, profileId: house.me,
    })
    if (t.kind === 'NONE') return t
    if (t.kind === 'ASK' || t.kind === 'CONFIRM_ROOT') {
      return {
        kind: t.kind,
        options: t.options.map(o => ({
          holdingId: o.id, label: byId.get(o.id)?.label ?? '', locationId: o.locationId, quantity: o.quantity, unit: o.unit,
        })),
      }
    }
    chosen = byId.get(t.holding.id) ?? null
  }
  if (!chosen) return { kind: 'NONE' }
  const take = takeOf(line, chosen.unit, chosen.resourceKey)
  const out = take ? applyExit(chosen, { quantity: take.qty, unit: take.unit }) : null
  return {
    kind: 'ITEM', holdingId: chosen.id, label: chosen.label, locationId: chosen.locationId,
    before: chosen.quantity, after: out ? out.quantity : null, unit: chosen.unit,
  }
}

/** Quanto sai: o que a pessoa disse; senão a embalagem; senão unidades (§4.7 Saída passo 3). */
function takeOf(line: CartLine, itemUnit: string | null, itemRoot: string): Measure | null {
  if (line.amount) return line.amount
  const pkg = line.answer?.product?.package ?? null
  const q = entryQuantity({ root: line.root ?? itemRoot, packageQty: pkg?.qty ?? null, packageUnit: pkg?.unit ?? null }, line.qty)
  if (q.ok) return { qty: q.quantity, unit: q.unit }
  const countRoot = (catalogEntry(itemRoot)?.measure ?? 'count') === 'count'
  return countRoot && (itemUnit === null || itemUnit === 'un') ? { qty: line.qty, unit: 'un' } : null
}

/* ── Concluir ──────────────────────────────────────────────────────────── */

/** A linha pode ir no Concluir (§4.8)? */
export function lineReady(line: CartLine, mode: Mode, preview?: ExitPreview): boolean {
  if (!line.root) return false
  if (!(line.status === 'READY' || (line.status === 'CONFIRM' && line.confirmed))) return false
  if (line.root === 'comida' && !line.foodType) return false
  const s = line.server
  if (s) {
    if (s.reason === 'NONE' || s.reason === 'INVALID') return false
    if (s.reason === 'NEEDS_SIZE' && !line.size) return false
    if (s.reason === 'NEEDS_AMOUNT' && !line.amount) return false
    if ((s.reason === 'ASK' || s.reason === 'CONFIRM_ROOT') && !line.holdingId) return false
    if (s.reason === 'NEEDS_CONFIRM' && !line.confirmed) return false
  }
  if (mode === 'out' && preview) {
    if (preview.kind === 'NONE' || preview.kind === 'WAIT') return false
    if ((preview.kind === 'ASK' || preview.kind === 'CONFIRM_ROOT') && !line.holdingId) return false
  }
  return true
}

export type CommitBody = { mode: Mode; locationId: string; lines: Array<Record<string, unknown>> }

/** Uma linha enviada: o código e quantas embalagens foram no pedido. */
export type Sent = { code: string; qty: number }

/** O pedido a `/api/scan/commit` e a ordem das linhas enviadas (o `index` da resposta). */
export function commitRequest(lines: CartLine[], mode: Mode, locationId: string, ready: (l: CartLine) => boolean): { body: CommitBody; sent: Sent[] } {
  const go = lines.filter(ready)
  return {
    sent: go.map(l => ({ code: l.code, qty: l.qty })),
    body: {
      mode,
      locationId,
      lines: go.map(l => {
        const p = l.answer?.product ?? null
        const base: Record<string, unknown> = { code: l.code, root: l.root, qty: l.qty, confirmed: l.confirmed }
        if (l.foodType) base.food_type = l.foodType
        if (mode === 'in') {
          if (p?.name) base.name = p.name
          if (p?.brand) base.brand = p.brand
          if (l.size) base.size = l.size
        } else {
          if (l.holdingId) base.holdingId = l.holdingId
          if (l.amount) base.amount = l.amount
        }
        return base
      }),
    },
  }
}

export type CommitResponse = {
  written: Array<{ index: number; action: string; holdingId: string; quantity: number; unit: string | null; short?: number }>
  pending: Pending[]
}

export type CommitSummary = { written: number; shorts: Array<{ name: string; short: number; unit: string | null }> }

/**
 * Tira da lista o que foi gravado; as pendentes ganham a pergunta do servidor.
 * Leitura feita enquanto gravava não se perde (Codex P2, PR #53): a linha
 * gravada fica com o que passou da quantidade enviada.
 */
export function applyCommit(lines: CartLine[], sent: Sent[], res: CommitResponse): { lines: CartLine[]; summary: CommitSummary } {
  const done = new Map<string, number>()
  const shorts: CommitSummary['shorts'] = []
  for (const w of res.written) {
    const s = sent[w.index]
    if (!s) continue
    done.set(s.code, s.qty)
    if (w.short && w.short > 0) {
      const l = lines.find(x => x.code === s.code)
      shorts.push({ name: l?.answer?.product?.name ?? s.code, short: w.short, unit: w.unit })
    }
  }
  const pendingBy = new Map<string, Pending>()
  for (const p of res.pending) {
    const s = sent[p.index]
    if (s) pendingBy.set(s.code, p)
  }
  const next: CartLine[] = []
  for (const l of lines) {
    const sentQty = done.get(l.code)
    if (sentQty !== undefined) {
      // Gravada: só fica o que foi lido depois de enviar.
      if (l.qty > sentQty) next.push({ ...l, qty: l.qty - sentQty, server: null, holdingId: null, amount: null })
      continue
    }
    const p = pendingBy.get(l.code)
    if (!p) { next.push(l); continue }
    // A pergunta é nova: a resposta antiga (item, quantidade) não vale mais.
    next.push({
      ...l, server: p,
      holdingId: p.reason === 'ASK' || p.reason === 'CONFIRM_ROOT' ? null : l.holdingId,
      amount: p.reason === 'NEEDS_AMOUNT' ? null : l.amount,
      size: p.reason === 'NEEDS_SIZE' ? null : l.size,
      confirmed: p.reason === 'NEEDS_CONFIRM' ? false : l.confirmed,
    })
  }
  return { lines: next, summary: { written: done.size, shorts } }
}

/* ── Memória do aparelho (S7, S8) ──────────────────────────────────────── */

export const DEVICE_CACHE_MAX = 300
export type DeviceCache = Record<string, { at: number; body: ScanResolveBody }>

export const deviceCacheKey = (accountId: string) => `eos.scan.known.v1.${accountId}`

/** Guarda só respostas com raiz (`READY` ou `CONFIRM`); o mais antigo sai depois de 300. */
export function cachePut(cache: DeviceCache, body: ScanResolveBody, now: number): DeviceCache {
  if ((body.status !== 'READY' && body.status !== 'CONFIRM') || !body.root) return cache
  const next: DeviceCache = { ...cache, [body.code]: { at: now, body } }
  const keys = Object.keys(next)
  if (keys.length > DEVICE_CACHE_MAX) {
    keys.sort((a, b) => next[a].at - next[b].at)
    for (const k of keys.slice(0, keys.length - DEVICE_CACHE_MAX)) delete next[k]
  }
  return next
}

export function cacheGet(cache: DeviceCache, code: string): ScanResolveBody | null {
  return cache[code]?.body ?? null
}

/** Lê o que veio do `localStorage`, descartando o que não tem a forma certa. */
export function parseDeviceCache(raw: string | null): DeviceCache {
  if (!raw) return {}
  try {
    const v = JSON.parse(raw) as unknown
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
    const out: DeviceCache = {}
    for (const [k, e] of Object.entries(v as Record<string, unknown>)) {
      const x = e as { at?: unknown; body?: { code?: unknown; status?: unknown; root?: unknown } }
      if (typeof x?.at === 'number' && x.body && x.body.code === k && (x.body.status === 'READY' || x.body.status === 'CONFIRM') && x.body.root) {
        out[k] = x as DeviceCache[string]
      }
    }
    return out
  } catch {
    return {}
  }
}
