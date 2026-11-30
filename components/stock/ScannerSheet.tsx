'use client'

/**
 * A folha do scanner (STOCK-ROOT-001 §3.2–§3.5, §4.8; ROOT-T06).
 *
 * Tela cheia por cima do Estoque: Entrada | Saída, o lugar, a câmera e a lista.
 * Nada é gravado antes de Concluir. As regras da lista estão em
 * `lib/scan-cart.ts`; aqui só a tela, a rede e o aparelho (som, memória).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { CATEGORY_LABEL, categoryOf, customKey, suggest, unitsFor, catalogEntry, type StockCategory } from '@/lib/resource-catalog'
import { FOOD_TYPES } from '@/lib/inventory'
import {
  addRead, applyCommit, applyResolve, cacheGet, cachePut, chooseRoot, commitRequest, deviceCacheKey, exitPreview,
  lineReady, markLoading, parseDeviceCache, printedCode, removeLine, setAmount, setFoodType, setHolding, setQty, setSize,
  type CartLine, type CommitResponse, type DeviceCache, type ExitPreview, type Mode,
} from '@/lib/scan-cart'
import type { RootLabel, ScanResolveBody } from '@/lib/scan-service'
import { myHomeId, placeOptions, quantityText, type ApiHouse } from '@/lib/stock-view'
import { FOOD_TYPE_LABEL } from './StockItemSheet'
import ScanCamera from './ScanCamera'
import './stock.css'

type Lang = 'pt' | 'en'

const T = {
  pt: {
    title: 'Scanner', in: 'Entrada', out: 'Saída', close: 'Fechar', where: { in: 'Guardar em', out: 'Tirar de' },
    aim: 'Aponte para o código de barras', torch: 'Lanterna',
    read: { in: 'Lidos', out: 'Saindo' }, nothingYet: 'Nada é gravado antes de Concluir.',
    eachOut: 'Cada leitura tira 1 embalagem.',
    loading: 'Consultando…', pending: 'A classificar — sem conexão', typeName: 'Digitar o nome',
    askName: 'Não conheço este código — qual o nome?', namePh: 'Ex.: Feijão carioca 1 kg', send: 'Enviar',
    confirm: 'Confirme o que é', medicine: 'Remédio — confirme o que é', other: 'Outra',
    limited: 'Muitas leituras seguidas. Espere um pouco.', failed: 'Não deu para consultar.', retry: 'Tentar de novo',
    foodType: 'Que comida é?', remove: 'Tirar da lista',
    concluir: (n: number) => (n === 1 ? 'Concluir (1 pronto)' : `Concluir (${n} prontos)`),
    concluirOut: (n: number) => (n === 1 ? 'Concluir saída (1 pronto)' : `Concluir saída (${n} prontos)`),
    offline: 'Sem conexão', saving: 'Gravando…',
    manual: 'Digitar o código', manualPh: 'Números do código', add: 'Pôr na lista', badCode: 'Código inválido.',
    cameraOff: 'A câmera não abriu. Libere a câmera para este site nos Ajustes do aparelho, ou digite o código abaixo.',
    discard: (n: number) => (n === 1 ? 'Descartar 1 leitura?' : `Descartar ${n} leituras?`), yes: 'Descartar', no: 'Continuar',
    written: (n: number) => (n === 1 ? '1 gravado' : `${n} gravados`),
    short: (name: string, q: string) => `${name}: faltaram ${q} — o item ficou com 0.`,
    saveError: 'Não foi possível gravar. Tente de novo.',
    needsSize: { mass: 'Qual o peso de cada embalagem?', volume: 'Qual o volume de cada embalagem?', money: 'Dinheiro não se escaneia.', quantity: 'Quantidade inválida.' },
    needsAmount: 'Quanto saiu?', ok: 'OK',
    where_: 'De onde saiu?', byRoot: (label: string, place: string) => `Saiu do ${label} de ${place}?`,
    none: 'A casa não tem isto no Estoque.', stays: (place: string, a: string, b: string) => `${place} · fica ${a} → ${b}`,
    staysOpen: (place: string, a: string) => `${place} · tem ${a}`, invalid: 'Não deu para gravar esta linha.',
    photo: 'Foto: Open Food Facts', pick: 'O que é?', search: 'Buscar no catálogo', ownLabel: (s: string) => `Usar “${s}”`,
    home: 'Casa', qtyLabel: 'Quantidade', unit: 'Unidade', code: 'Código', notInStock: 'Este código não está no Estoque.',
  },
  en: {
    title: 'Scanner', in: 'In', out: 'Out', close: 'Close', where: { in: 'Store in', out: 'Take from' },
    aim: 'Point at the barcode', torch: 'Flashlight',
    read: { in: 'Scanned', out: 'Going out' }, nothingYet: 'Nothing is saved until you tap Done.',
    eachOut: 'Each scan takes out 1 package.',
    loading: 'Looking up…', pending: 'To classify — offline', typeName: 'Type the name',
    askName: 'Unknown code — what is it?', namePh: 'E.g.: Pinto beans 2 lb', send: 'Send',
    confirm: 'Confirm what it is', medicine: 'Medicine — confirm what it is', other: 'Other',
    limited: 'Too many scans in a row. Wait a moment.', failed: 'Could not look it up.', retry: 'Try again',
    foodType: 'What food is it?', remove: 'Remove from list',
    concluir: (n: number) => `Done (${n} ready)`,
    concluirOut: (n: number) => `Done (${n} ready)`,
    offline: 'Offline', saving: 'Saving…',
    manual: 'Type the code', manualPh: 'Barcode digits', add: 'Add to list', badCode: 'Invalid code.',
    cameraOff: 'The camera did not open. Allow the camera for this site in your device Settings, or type the code below.',
    discard: (n: number) => (n === 1 ? 'Discard 1 scan?' : `Discard ${n} scans?`), yes: 'Discard', no: 'Keep going',
    written: (n: number) => `${n} saved`,
    short: (name: string, q: string) => `${name}: ${q} short — the item is now 0.`,
    saveError: 'Could not save. Try again.',
    needsSize: { mass: 'Weight of each package?', volume: 'Volume of each package?', money: 'Money cannot be scanned.', quantity: 'Invalid quantity.' },
    needsAmount: 'How much went out?', ok: 'OK',
    where_: 'Where did it come from?', byRoot: (label: string, place: string) => `From the ${label} in ${place}?`,
    none: 'This is not in your stock.', stays: (place: string, a: string, b: string) => `${place} · ${a} → ${b}`,
    staysOpen: (place: string, a: string) => `${place} · has ${a}`, invalid: 'This line could not be saved.',
    photo: 'Photo: Open Food Facts', pick: 'What is it?', search: 'Search the catalog', ownLabel: (s: string) => `Use “${s}”`,
    home: 'Home', qtyLabel: 'Quantity', unit: 'Unit', code: 'Code', notInStock: 'This code is not in your stock.',
  },
}

const CATEGORY_ICON: Record<StockCategory, string> = {
  agua: '💧', comida: '🥫', saude: '💊', energia: '🔋', comunicacao: '📻', documentos: '📄', casa: '🏠', equipamento: '🎒', outros: '📦',
}

type Props = {
  lang: Lang
  house: ApiHouse
  onClose: () => void
  /** O Estoque novo depois de Concluir. */
  onHouse: (house: ApiHouse) => void
}

/** Um bip curto (S2: só para leitura nova ou somada). */
function beep(ctxRef: { current: AudioContext | null }) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = ctxRef.current ?? new Ctx()
    ctxRef.current = ctx
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.value = 1320
    g.gain.value = 0.08
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.08)
  } catch { /* sem som, segue */ }
  try { navigator.vibrate?.(40) } catch { /* iPhone não vibra pela web */ }
}

export default function ScannerSheet({ lang, house, onClose, onHouse }: Props) {
  const t = T[lang]
  const [mode, setMode] = useState<Mode>('in')
  const [locationId, setLocationId] = useState(() => myHomeId(house))
  const [lines, setLines] = useState<CartLine[]>([])
  const [cameraOff, setCameraOff] = useState(false)
  const [torch, setTorch] = useState<((on: boolean) => Promise<void>) | null>(null)
  const [torchOn, setTorchOn] = useState(false)
  const [online, setOnline] = useState(true)
  const [manual, setManual] = useState('')
  const [manualError, setManualError] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState<null | 'close' | Mode>(null)
  const [picker, setPicker] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string; extra: string[] } | null>(null)
  const [flashCode, setFlashCode] = useState<string | null>(null)

  const linesRef = useRef(lines)
  linesRef.current = lines
  const cacheRef = useRef<DeviceCache>({})
  const audioRef = useRef<AudioContext | null>(null)
  const inflight = useRef(new Set<string>())

  const places = useMemo(() => placeOptions(house, t.home), [house, t.home])
  const placeName = useCallback((id: string) => places.find(p => p.id === id)?.label ?? '', [places])

  /* ── Memória do aparelho ── */
  useEffect(() => {
    try { cacheRef.current = parseDeviceCache(localStorage.getItem(deviceCacheKey(house.me))) } catch { cacheRef.current = {} }
  }, [house.me])
  const remember = useCallback((b: ScanResolveBody) => {
    cacheRef.current = cachePut(cacheRef.current, b, Date.now())
    try { localStorage.setItem(deviceCacheKey(house.me), JSON.stringify(cacheRef.current)) } catch { /* sem espaço: segue sem memória */ }
  }, [house.me])

  /* ── Consulta ao servidor (uma por código) ── */
  const resolve = useCallback(async (code: string, _format: string | null, name?: string) => {
    if (inflight.current.has(code)) return
    const fromCache = () => {
      const c = cacheGet(cacheRef.current, code)
      setLines(ls => (c ? applyResolve(ls, code, { http: 200, body: c }, true) : applyResolve(ls, code, { offline: true })))
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return fromCache()
    inflight.current.add(code)
    try {
      const res = await fetch('/api/scan/resolve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        // O código já está normalizado (14 dígitos): o formato do leitor não vai junto (§4.8).
        body: JSON.stringify({ code, ...(name ? { name } : {}) }),
      })
      const body = (await res.json().catch(() => null)) as unknown
      if (res.status === 503) return fromCache()
      if (res.ok) remember(body as ScanResolveBody)
      setLines(ls => applyResolve(ls, code, { http: res.status, body }))
    } catch {
      fromCache()
    } finally {
      inflight.current.delete(code)
    }
  }, [remember])

  /* ── A rede volta: as "A classificar" consultam de novo ── */
  useEffect(() => {
    const up = () => {
      setOnline(true)
      for (const l of linesRef.current) {
        if (l.status === 'PENDING' || l.fromCache) {
          setLines(ls => markLoading(ls, l.code))
          void resolve(l.code, l.format)
        }
      }
    }
    const down = () => setOnline(false)
    setOnline(typeof navigator === 'undefined' ? true : navigator.onLine !== false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => { window.removeEventListener('online', up); window.removeEventListener('offline', down) }
  }, [resolve])

  /* ── Uma leitura (câmera ou digitada) ── */
  const onRead = useCallback((text: string, format: string | null): boolean => {
    const r = addRead(linesRef.current, text, format, Date.now())
    if (r.outcome === 'INVALID') return false
    if (r.outcome === 'IGNORED') return true
    linesRef.current = r.lines
    setLines(r.lines)
    setNotice(null)
    beep(audioRef)
    setFlashCode(r.code)
    setTimeout(() => setFlashCode(c => (c === r.code ? null : c)), 700)
    if (r.outcome === 'NEW' && r.code) void resolve(r.code, format)
    return true
  }, [resolve])

  const submitManual = () => {
    const ok = onRead(manual, null)
    setManualError(!ok)
    if (ok) setManual('')
  }

  /* ── Fechar e trocar o modo (S13) ── */
  const requestClose = () => (lines.length ? setConfirmDiscard('close') : onClose())
  const requestMode = (m: Mode) => {
    if (m === mode) return
    if (lines.length) setConfirmDiscard(m)
    else setMode(m)
  }
  const discard = () => {
    const what = confirmDiscard
    setConfirmDiscard(null)
    setLines([])
    if (what === 'close') onClose()
    else if (what) setMode(what)
  }

  /* Arrastar o topo para baixo fecha (D-S1). */
  const drag = useRef<{ y: number; id: number } | null>(null)
  const onHeadDown = (e: ReactPointerEvent) => { drag.current = { y: e.clientY, id: e.pointerId } }
  const onHeadUp = (e: ReactPointerEvent) => {
    const d = drag.current
    drag.current = null
    if (d && d.id === e.pointerId && e.clientY - d.y > 90) requestClose()
  }

  /* ── Concluir ── */
  const previews = useMemo(() => {
    const m = new Map<string, ExitPreview>()
    if (mode === 'out') for (const l of lines) m.set(l.code, exitPreview(house, l, locationId))
    return m
  }, [mode, lines, house, locationId])
  const isReady = useCallback((l: CartLine) => lineReady(l, mode, mode === 'out' ? previews.get(l.code) : undefined), [mode, previews])
  const readyCount = lines.filter(isReady).length

  const concluir = async () => {
    if (!readyCount || saving) return
    const { body, sent } = commitRequest(lines, mode, locationId, isReady)
    setSaving(true)
    setNotice(null)
    try {
      const res = await fetch('/api/scan/commit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = (await res.json().catch(() => ({}))) as Partial<CommitResponse> & { house?: ApiHouse; error?: string }
      if (!res.ok || !data.written || !data.pending) {
        setNotice({ kind: 'error', text: data.error || t.saveError, extra: [] })
        return
      }
      const r = applyCommit(linesRef.current, sent, { written: data.written, pending: data.pending })
      setLines(r.lines)
      if (data.house) onHouse(data.house)
      const fmt = (q: number, unit: string | null) => quantityText({ quantity: q, unit, resourceKey: '' }, lang)
      setNotice({
        kind: 'ok',
        text: t.written(r.summary.written),
        extra: r.summary.shorts.map(s => t.short(s.name, fmt(s.short, s.unit))),
      })
    } catch {
      setNotice({ kind: 'error', text: t.saveError, extra: [] })
    } finally {
      setSaving(false)
    }
  }

  /* ── Uma linha ── */
  const pick = (code: string, root: RootLabel) => {
    setLines(ls => chooseRoot(ls, code, root, null))
    setPicker(null)
  }

  const renderLine = (l: CartLine) => {
    const p = l.answer?.product ?? null
    const cat = l.root ? categoryOf(l.root) : 'outros'
    const ft = l.root === 'comida' && l.foodType ? FOOD_TYPE_LABEL[l.foodType as keyof typeof FOOD_TYPE_LABEL]?.[lang] : null
    const rootText = l.rootLabel ? `→ ${l.rootLabel[lang]}${ft ? ` · ${ft.toLowerCase()}` : ''}` : null
    const preview = mode === 'out' ? previews.get(l.code) : undefined
    const server = l.server
    const options = (l.answer?.options ?? []).filter(o => o.key !== l.root || !l.confirmed)

    return (
      <li key={l.code} className={`sc-line${flashCode === l.code ? ' flash' : ''}${isReady(l) ? ' ready' : ''}`}>
        <div className="sc-line-top">
          <span className="sc-thumb" aria-hidden={!p?.image_url}>
            {p?.image_url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={p.image_url} alt="" referrerPolicy="no-referrer" loading="lazy" />
              : <span>{CATEGORY_ICON[cat]}</span>}
          </span>
          <span className="sc-line-main">
            <span className={`sc-line-name${p ? '' : ' code'}`}>{p?.name ?? `${t.code} ${printedCode(l.code)}`}</span>
            {p?.brand && <span className="sc-line-sub">{p.brand}</span>}
            {rootText && (
              <button type="button" className="sc-root" onClick={() => setPicker(l.code)} aria-label={`${t.pick} ${rootText}`}>{rootText}</button>
            )}
            {p?.image_url && <span className="sc-credit">{t.photo}</span>}
          </span>
          <span className="sc-qty" role="group" aria-label={t.qtyLabel}>
            <button type="button" className="sc-step" aria-label="−" onClick={() => (l.qty <= 1 ? setLines(ls => removeLine(ls, l.code)) : setLines(ls => setQty(ls, l.code, l.qty - 1)))}>−</button>
            <b aria-live="polite">{l.qty}</b>
            <button type="button" className="sc-step" aria-label="+" onClick={() => setLines(ls => setQty(ls, l.code, l.qty + 1))}>+</button>
          </span>
        </div>

        {l.status === 'LOADING' && <p className="sc-note">{t.loading}</p>}
        {l.status === 'ERROR' && (
          <p className="sc-note error">{l.error === 'LIMITED' ? t.limited : t.failed}{' '}
            <button type="button" className="sc-link" onClick={() => { setLines(ls => markLoading(ls, l.code)); void resolve(l.code, l.format) }}>{t.retry}</button>
          </p>
        )}
        {(l.status === 'PENDING' || l.status === 'ASK_NAME') && (
          <NameField label={l.status === 'ASK_NAME' ? t.askName : t.pending} cta={l.status === 'ASK_NAME' ? t.send : t.typeName}
            startOpen={l.status === 'ASK_NAME'} send={t.send} placeholder={t.namePh} disabled={!online}
            onSend={name => { setLines(ls => markLoading(ls, l.code)); void resolve(l.code, l.format, name) }} />
        )}

        {l.status === 'CONFIRM' && !l.confirmed && (
          <div className="sc-ask">
            <p className="sc-ask-title">{l.answer?.reason === 'MEDICINE' || p?.is_medicine ? t.medicine : t.confirm}</p>
            <div className="sc-chips">
              {options.map(o => (
                <button key={o.key} type="button" className="sc-chip" onClick={() => setLines(ls => chooseRoot(ls, l.code, o, o.key === 'comida' ? l.foodType : null))}>{o[lang]}</button>
              ))}
              <button type="button" className="sc-chip" onClick={() => setPicker(l.code)}>{t.other}</button>
            </div>
          </div>
        )}

        {l.root === 'comida' && !l.foodType && (l.status === 'READY' || l.status === 'CONFIRM') && (
          <div className="sc-ask">
            <p className="sc-ask-title">{t.foodType}</p>
            <div className="sc-chips">
              {FOOD_TYPES.map(f => (
                <button key={f} type="button" className="sc-chip" onClick={() => setLines(ls => setFoodType(ls, l.code, f))}>{FOOD_TYPE_LABEL[f][lang]}</button>
              ))}
            </div>
          </div>
        )}

        {/* Saída: o que a folha já sabe (§4.8). */}
        {preview?.kind === 'ITEM' && (
          <p className="sc-note">{preview.after === null
            ? t.staysOpen(placeName(preview.locationId), quantityText({ quantity: preview.before, unit: preview.unit, resourceKey: '' }, lang))
            : t.stays(placeName(preview.locationId), quantityText({ quantity: preview.before, unit: preview.unit, resourceKey: '' }, lang), quantityText({ quantity: preview.after, unit: preview.unit, resourceKey: '' }, lang))}</p>
        )}
        {(preview?.kind === 'ASK' || preview?.kind === 'CONFIRM_ROOT') && !server && (
          <HoldingChoice title={preview.kind === 'ASK' ? t.where_ : t.notInStock} options={preview.options} lang={lang}
            byRoot={preview.kind === 'CONFIRM_ROOT' ? t.byRoot : null} placeName={placeName} chosen={l.holdingId}
            onPick={id => setLines(ls => setHolding(ls, l.code, id))} />
        )}
        {preview?.kind === 'NONE' && !server && <p className="sc-note warn">{t.none}</p>}
        {mode === 'out' && preview?.kind === 'ITEM' && preview.after === null && !l.amount && (
          <MeasureField title={t.needsAmount} units={unitsFor(l.root ?? '')} ok={t.ok} unitLabel={t.unit}
            onSet={m => setLines(ls => setAmount(ls, l.code, m))} />
        )}

        {/* O que o servidor pediu ao Concluir (§4.7). */}
        {server?.reason === 'NEEDS_SIZE' && !l.size && (
          server.needs === 'mass' || server.needs === 'volume'
            ? <MeasureField title={t.needsSize[server.needs]} units={unitsFor(l.root ?? '')} ok={t.ok} unitLabel={t.unit}
                onSet={m => setLines(ls => setSize(ls, l.code, m))} />
            : <p className="sc-note warn">{t.needsSize[server.needs ?? 'quantity']}</p>
        )}
        {server?.reason === 'NEEDS_AMOUNT' && !l.amount && (
          <MeasureField title={t.needsAmount} units={unitsFor(l.root ?? '')} ok={t.ok} unitLabel={t.unit}
            onSet={m => setLines(ls => setAmount(ls, l.code, m))} />
        )}
        {(server?.reason === 'ASK' || server?.reason === 'CONFIRM_ROOT') && (
          <HoldingChoice title={server.reason === 'ASK' ? t.where_ : t.notInStock} options={server.options ?? []} lang={lang}
            byRoot={server.reason === 'CONFIRM_ROOT' ? t.byRoot : null} placeName={placeName} chosen={l.holdingId}
            onPick={id => setLines(ls => setHolding(ls, l.code, id))} />
        )}
        {server?.reason === 'NONE' && <p className="sc-note warn">{t.none}</p>}
        {server?.reason === 'INVALID' && <p className="sc-note warn">{t.invalid}</p>}
        {server?.reason === 'NEEDS_CONFIRM' && !l.confirmed && (
          <div className="sc-ask">
            <p className="sc-ask-title">{p?.is_medicine ? t.medicine : t.confirm}</p>
            <div className="sc-chips">
              {l.rootLabel && <button type="button" className="sc-chip" onClick={() => setLines(ls => chooseRoot(ls, l.code, l.rootLabel as RootLabel, l.foodType))}>{l.rootLabel[lang]}</button>}
              <button type="button" className="sc-chip" onClick={() => setPicker(l.code)}>{t.other}</button>
            </div>
          </div>
        )}

        {(server?.reason === 'NONE' || server?.reason === 'INVALID' || preview?.kind === 'NONE') && (
          <button type="button" className="sc-link" onClick={() => setLines(ls => removeLine(ls, l.code))}>{t.remove}</button>
        )}
      </li>
    )
  }

  const pickerLine = picker ? lines.find(l => l.code === picker) ?? null : null

  return (
    <div className="sc" role="dialog" aria-modal="true" aria-label={`${t.title} — ${mode === 'in' ? t.in : t.out}`}>
      <header className="sc-head" onPointerDown={onHeadDown} onPointerUp={onHeadUp} onPointerCancel={() => { drag.current = null }}>
        <span className="sc-grabber" aria-hidden />
        <div className="sc-head-row">
          <div className="sc-seg" role="tablist">
            <button type="button" role="tab" aria-selected={mode === 'in'} onClick={() => requestMode('in')}>{t.in}</button>
            <button type="button" role="tab" aria-selected={mode === 'out'} onClick={() => requestMode('out')}>{t.out}</button>
          </div>
          <button type="button" className="sc-x" aria-label={t.close} onClick={requestClose}>✕</button>
        </div>
        <label className="sc-place">
          <span>{t.where[mode]}</span>
          <select value={locationId} onChange={e => setLocationId(e.target.value)}>
            {places.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
      </header>

      <div className="sc-body">
        <div className="sc-cam">
          {cameraOff
            ? <p className="sc-cam-off" role="alert">{t.cameraOff}</p>
            : <ScanCamera onRead={(txt, fmt) => { onRead(txt, fmt) }} onError={() => setCameraOff(true)} onTorch={fn => setTorch(() => fn)} />}
          {!cameraOff && <p className="sc-aim">{t.aim}</p>}
          {torch && !cameraOff && (
            <button type="button" className="sc-torch" aria-pressed={torchOn}
              onClick={() => { const v = !torchOn; setTorchOn(v); void torch(v).catch(() => setTorchOn(!v)) }}>🔦 {t.torch}</button>
          )}
        </div>

        <form className={`sc-manual${cameraOff ? ' emphasis' : ''}`} onSubmit={e => { e.preventDefault(); submitManual() }}>
          <input inputMode="numeric" autoComplete="off" value={manual} placeholder={t.manualPh} aria-label={t.manual}
            onChange={e => { setManual(e.target.value.replace(/[^\d\s-]/g, '')); setManualError(false) }} />
          <button type="submit" className="st-btn" disabled={!manual.trim()}>{t.add}</button>
          {manualError && <p className="sc-note error" role="alert">{t.badCode}</p>}
        </form>

        <div className="sc-list-head">
          <b>{t.read[mode]} · {lines.length}</b>
          <span>{mode === 'out' ? t.eachOut : t.nothingYet}</span>
        </div>
        {notice && (
          <div className={`st-banner ${notice.kind}`} role="status">
            {notice.kind === 'ok' ? '✓ ' : ''}{notice.text}
            {notice.extra.map(x => <div key={x}>{x}</div>)}
          </div>
        )}
        <ul className="sc-list" aria-live="polite">{lines.map(renderLine)}</ul>
      </div>

      <footer className="sc-foot">
        <button type="button" className="st-btn primary block sc-done" disabled={!readyCount || saving || !online} onClick={() => void concluir()}>
          {!online ? t.offline : saving ? t.saving : mode === 'in' ? t.concluir(readyCount) : t.concluirOut(readyCount)}
        </button>
      </footer>

      {confirmDiscard && (
        <div className="sc-modal" role="alertdialog" aria-modal="true" aria-label={t.discard(lines.length)}>
          <div className="sc-modal-card">
            <p>{t.discard(lines.length)}</p>
            <div className="sc-modal-row">
              <button type="button" className="st-btn" onClick={() => setConfirmDiscard(null)}>{t.no}</button>
              <button type="button" className="st-btn danger" onClick={discard}>{t.yes}</button>
            </div>
          </div>
        </div>
      )}

      {pickerLine && (
        <RootPicker lang={lang} title={t.pick} searchLabel={t.search} ownLabel={t.ownLabel} close={t.close}
          onClose={() => setPicker(null)} onPick={r => pick(pickerLine.code, r)} />
      )}
    </div>
  )
}

/* ── Pedaços ───────────────────────────────────────────────────────────── */

/** "Qual o nome?" já aberto; "A classificar" abre o campo com "Digitar o nome". */
function NameField({ label, cta, send, startOpen, placeholder, disabled, onSend }: {
  label: string; cta: string; send: string; startOpen: boolean; placeholder: string; disabled: boolean; onSend: (name: string) => void
}) {
  const [open, setOpen] = useState(startOpen)
  const [v, setV] = useState('')
  return (
    <div className="sc-ask">
      <p className="sc-ask-title">{label}</p>
      {open ? (
        <form className="sc-inline" onSubmit={e => { e.preventDefault(); if (v.trim()) onSend(v.trim()) }}>
          <input value={v} maxLength={120} placeholder={placeholder} onChange={e => setV(e.target.value)} aria-label={label} />
          <button type="submit" className="st-btn" disabled={disabled || !v.trim()}>{send}</button>
        </form>
      ) : (
        <button type="button" className="sc-link" onClick={() => setOpen(true)}>{cta}</button>
      )}
    </div>
  )
}

function MeasureField({ title, units, ok, unitLabel, onSet }: { title: string; units: string[]; ok: string; unitLabel: string; onSet: (m: { qty: number; unit: string }) => void }) {
  const [q, setQ] = useState('')
  const [u, setU] = useState(units[0] ?? 'un')
  const n = Number(q.replace(',', '.'))
  return (
    <form className="sc-ask sc-inline" onSubmit={e => { e.preventDefault(); if (n > 0) onSet({ qty: n, unit: u }) }}>
      <p className="sc-ask-title">{title}</p>
      <input inputMode="decimal" value={q} onChange={e => setQ(e.target.value)} aria-label={title} />
      <select value={u} onChange={e => setU(e.target.value)} aria-label={unitLabel}>{units.map(x => <option key={x}>{x}</option>)}</select>
      <button type="submit" className="st-btn" disabled={!(n > 0)}>{ok}</button>
    </form>
  )
}

function HoldingChoice({ title, options, lang, byRoot, placeName, chosen, onPick }: {
  title: string | null
  options: Array<{ holdingId: string; label: string; locationId: string; quantity: number; unit: string | null }>
  lang: Lang
  byRoot: ((label: string, place: string) => string) | null
  placeName: (id: string) => string
  chosen: string | null
  onPick: (id: string) => void
}) {
  return (
    <div className="sc-ask">
      {title && <p className="sc-ask-title">{title}</p>}
      <div className="sc-chips">
        {options.map(o => (
          <button key={o.holdingId} type="button" className="sc-chip" aria-pressed={chosen === o.holdingId} onClick={() => onPick(o.holdingId)}>
            {byRoot ? byRoot(o.label, placeName(o.locationId)) : `${placeName(o.locationId)} · ${o.label}`}
            {' '}({quantityText({ quantity: o.quantity, unit: o.unit, resourceKey: '' }, lang)})
          </button>
        ))}
      </div>
    </div>
  )
}

function RootPicker({ lang, title, searchLabel, ownLabel, close, onClose, onPick }: {
  lang: Lang; title: string; searchLabel: string; ownLabel: (s: string) => string; close: string
  onClose: () => void; onPick: (r: RootLabel) => void
}) {
  const [q, setQ] = useState('')
  const found = q.trim() ? suggest(q, 8) : []
  const own = q.trim() ? customKey(q.trim()) : null
  return (
    <div className="sc-modal" role="dialog" aria-modal="true" aria-label={title}>
      <div className="sc-modal-card">
        <div className="sc-head-row">
          <b>{title}</b>
          <button type="button" className="sc-x" aria-label={close} onClick={onClose}>✕</button>
        </div>
        <input className="st-search" autoFocus value={q} placeholder={searchLabel} aria-label={searchLabel} onChange={e => setQ(e.target.value)} />
        <div className="sc-picker-list">
          {found.map(c => (
            <button key={c.key} type="button" className="sc-chip" onClick={() => onPick({ key: c.key, pt: c.label.pt, en: c.label.en })}>
              {c.label[lang]} <small>· {CATEGORY_LABEL[c.category][lang]}</small>
            </button>
          ))}
          {own && !catalogEntry(own) && (
            <button type="button" className="sc-chip" onClick={() => onPick({ key: own, pt: q.trim(), en: q.trim() })}>{ownLabel(q.trim())}</button>
          )}
        </div>
      </div>
    </div>
  )
}
