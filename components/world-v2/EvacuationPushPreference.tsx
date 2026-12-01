'use client'

import { useEffect, useState } from 'react'

const endpoint = '/api/hazards/preferences'

export default function EvacuationPushPreference({ language }: { language: 'pt' | 'en' }) {
  const pt = language === 'pt'
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    const abort = new AbortController()
    fetch(endpoint, { cache: 'no-store', signal: abort.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!abort.signal.aborted && data?.official_evacuation_available === true) {
          setEnabled(data.official_evacuation_push === true)
        }
      }).catch(() => undefined)
    return () => abort.abort()
  }, [])

  if (enabled === null) return null

  const save = async (value: boolean) => {
    setSaving(true)
    setError(false)
    try {
      const response = await fetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ official_evacuation_push: value }),
      })
      if (!response.ok) throw new Error('Preference unavailable')
      setEnabled((await response.json()).official_evacuation_push === true)
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }

  return <div>
    <label>
      <input type="checkbox" checked={enabled} disabled={saving}
        onChange={event => void save(event.target.checked)} />
      {' '}{pt ? 'Usar minha localização recente para avisos de evacuação por push'
        : 'Use my recent location for evacuation push notifications'}
    </label>
    {error && <p role="status">{pt ? 'Não foi possível salvar a preferência.' : 'Could not save preference.'}</p>}
  </div>
}
