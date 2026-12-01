'use client'

import { useEffect, useState } from 'react'
import EvacuationPushPreference from './EvacuationPushPreference'
import { countyKey, LOCAL_AUTHORITIES, SOURCE_LINKS, US_STATES, type Action, type regionalStatus } from '@/lib/evacuations/model'

type Result = ReturnType<typeof regionalStatus>
type Region = { state: string; county: string }
const labels = {
  pt: {
    title: 'Evacuações oficiais', state: 'Estado', county: 'Condado (opcional)', search: 'Pesquisar',
    loading: 'Consultando fontes oficiais…', source: 'Fonte oficial', sync: 'Última sincronização',
    reported: 'Situação informada pelo condado', updated: 'Atualização', expires: 'Expiração',
    bulletin: 'Boletim público · confirme a vigência na fonte',
    previous: 'Situação registrada anteriormente', limited: 'A cobertura das autoridades locais é parcial.',
    OFFLINE: 'Offline', ACTIVE_ALERT: 'Alerta oficial ativo', NO_ACTIVE_ALERTS: 'Sem alertas ativos na fonte consultada',
    PARTIAL_COVERAGE: 'Cobertura parcial', SOURCE_UNAVAILABLE: 'Fonte indisponível', STALE_DATA: 'Dados desatualizados',
  },
  en: {
    title: 'Official evacuations', state: 'State', county: 'County (optional)', search: 'Search',
    loading: 'Checking official sources…', source: 'Official source', sync: 'Last synchronized',
    reported: 'County-reported status', updated: 'Updated', expires: 'Expires',
    bulletin: 'Public bulletin · confirm current status with the source',
    previous: 'Previously reported status', limited: 'Coverage of local authorities is partial.',
    OFFLINE: 'Offline', ACTIVE_ALERT: 'Active official alert', NO_ACTIVE_ALERTS: 'No active alerts from the checked source',
    PARTIAL_COVERAGE: 'Partial coverage', SOURCE_UNAVAILABLE: 'Source unavailable', STALE_DATA: 'Stale data',
  },
}

const ptAction: Record<Action, string> = {
  EVACUATION_ORDER: 'Ordem de evacuação', MANDATORY_EVACUATION: 'Evacuação obrigatória',
  VOLUNTARY_EVACUATION: 'Evacuação voluntária', EVACUATION_WARNING: 'Aviso de evacuação',
  SHELTER_IN_PLACE: 'Abrigue-se no local', EVACUATION_LIFTED: 'Evacuação encerrada',
  CANCELLED: 'Cancelado', EXPIRED: 'Expirado',
}

const queryFor = ({ state, county }: Region) => '/api/evacuations?' + new URLSearchParams({ state, county })
const CACHE = 'eos-official-evacuations-v1'

export default function OfficialEvacuations({ language }: { language: 'pt' | 'en' }) {
  const t = labels[language]
  const [state, setState] = useState('')
  const [county, setCounty] = useState('')
  const [region, setRegion] = useState<Region | null>(null)
  const [view, setView] = useState<{ result: Result | null; state: 'OFFLINE' | 'SOURCE_UNAVAILABLE' | null } | null>(null)
  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    const initialState = query.get('state')?.toUpperCase() ?? ''
    if (US_STATES.includes(initialState)) {
      const initialCounty = countyKey(query.get('county') ?? '').slice(0, 100)
      setState(initialState)
      setCounty(initialCounty)
      setRegion({ state: initialState, county: initialCounty })
    }
  }, [])
  useEffect(() => {
    if (!region) return
    const url = queryFor(region)
    const abort = new AbortController()
    let requestVersion = 0
    const refresh = async () => {
      const version = ++requestVersion
      const update = (value: typeof view) => {
        if (!abort.signal.aborted && requestVersion === version) setView(value)
      }
      try {
        if (!navigator.onLine) throw new Error('Offline')
        const response = await fetch(url, { cache: 'no-store', signal: abort.signal })
        if (!response.ok) throw new Error('Source unavailable')
        const result = await response.json() as Result
        if ((result.sourceStatus === 'LIVE' || result.countySourceStatus === 'LIVE' || result.bulletinSourceStatus === 'LIVE') && (result.syncedAt || result.countySyncedAt || result.bulletinSyncedAt) && !abort.signal.aborted && requestVersion === version) {
          void window.caches?.open(CACHE).then(async cache => {
            await cache.put(url, new Response(JSON.stringify(result)))
            const keys = await cache.keys()
            await Promise.all(keys.slice(0, Math.max(0, keys.length - 12)).map(key => cache.delete(key)))
          }).catch(() => undefined)
        }
        update({ result, state: null })
      } catch {
        if (abort.signal.aborted) return
        let result: Result | null = null
        try {
          const cached = await (await caches.open(CACHE)).match(url)
          if (cached) result = await cached.json()
        } catch {
          // The browser may disable Cache Storage.
        }
        update({ result, state: navigator.onLine ? 'SOURCE_UNAVAILABLE' : 'OFFLINE' })
      }
    }
    void refresh()
    window.addEventListener('online', refresh)
    window.addEventListener('offline', refresh)
    const interval = window.setInterval(refresh, 60_000)
    return () => {
      abort.abort()
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', refresh)
      window.clearInterval(interval)
    }
  }, [region])

  const local = region?.state === 'CA' || region?.state === 'FL' ? region.state : null
  const result = view?.result
  const format = (value: string) => new Date(value).toLocaleString(language === 'pt' ? 'pt-BR' : 'en-US')
  return (
    <section style={{ marginBottom: 16, border: '1px solid #3f3f46', borderRadius: 16, padding: 12 }}>
      <h2 style={{ margin: '0 0 8px', fontSize: 16 }}>{t.title}</h2>
      <form style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'end' }} onSubmit={event => {
        event.preventDefault()
        setView(null)
        setRegion({ state, county: countyKey(county) })
      }}>
        <label>{t.state}<br />
          <select required value={state} onChange={event => setState(event.target.value)}>
            <option value="">—</option>
            {US_STATES.map(code => <option key={code} value={code}>{code}</option>)}
          </select>
        </label>
        <label>{t.county}<br />
          <input value={county} maxLength={100} onChange={event => setCounty(event.target.value)} />
        </label>
        <button type="submit" disabled={!state}>{t.search}</button>
      </form>
      {region && <p role="status">
        {region.state}{region.county ? ' · ' + region.county : ''} · {view?.state ? t[view.state] : result ? t[result.status] : t.loading}
        {result?.syncedAt && <small> · {t.sync} {format(result.syncedAt)}</small>}
      </p>}
      {region && <p>{t.limited}</p>}
      {local && result?.sourceStatus && result.sourceStatus !== 'LIVE'
        && result.status !== result.sourceStatus && !view?.state &&
        <p>{local === 'CA' ? 'Cal OES' : 'FDEM'} · {t[result.sourceStatus]}</p>}
      {result?.countySourceStatus && <p>
        Los Angeles County · {view?.state ? t[view.state] : result.countySourceStatus === 'LIVE'
          ? t.source : t[result.countySourceStatus]}
        {result.countySyncedAt && <small> · {t.sync} {format(result.countySyncedAt)}</small>}
      </p>}
      {result?.bulletinSourceStatus && result.bulletinSourceStatus !== 'LIVE' && !view?.state &&
        <p>Los Angeles Fire Department · {t[result.bulletinSourceStatus]}</p>}
      {result?.countyReport && <p>
        {t.reported} · {result.countyReport.status}
        {(view?.state || !result.countyReportCurrent) && <small> · {t.previous}</small>}
        {result.countyReport.reportDateLabel && <small> · {result.countyReport.reportDateLabel}</small>}
      </p>}
      {result?.alerts.map(alert => (
        <article key={alert.id} style={{ padding: '8px 0', borderTop: '1px solid #3f3f46' }}>
          <strong>{language === 'pt' ? ptAction[alert.action] : alert.action.replace(/_/g, ' ')}</strong>
          {alert.bulletinTitle ? <><small> · {t.bulletin}</small><p>{alert.bulletinTitle}</p></>
            : (view?.state || !alert.current) && <small> · {t.previous}</small>}
          <p>{[alert.authority, alert.city, alert.zone, alert.hazard].filter(Boolean).join(' · ')}</p>
          {alert.instructions && <p style={{ whiteSpace: 'pre-wrap' }}>{alert.instructions}</p>}
          <small>{[
            alert.updatedAt && t.updated + ' ' + format(alert.updatedAt),
            alert.expiresAt && t.expires + ' ' + format(alert.expiresAt),
          ].filter(Boolean).join(' · ')}</small>
          <p>
            <a href={alert.url} target="_blank" rel="noreferrer">{t.source}</a>
            {alert.additionalSources?.map(url => <span key={url}> · <a href={url} target="_blank" rel="noreferrer">{t.source}</a></span>)}
          </p>
        </article>
      ))}
      {region && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12 }}>
        {local && <a href={SOURCE_LINKS[local]} target="_blank" rel="noreferrer">{t.source}</a>}
        <a href="https://www.weather.gov/" target="_blank" rel="noreferrer">National Weather Service</a>
        {local && LOCAL_AUTHORITIES[local].map(authority =>
          <a key={authority.url} href={authority.url} target="_blank" rel="noreferrer">{authority.label}</a>)}
      </div>}
      <EvacuationPushPreference language={language} />
    </section>
  )
}
