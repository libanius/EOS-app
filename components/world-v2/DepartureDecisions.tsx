'use client'

/**
 * "Fulana saiu da casa — o que fica?" (HOUSEHOLD-PLAN-001 §3.7, HPLAN-T07).
 *
 * Só aparece para o Admin, e só quando há o que decidir. Cada item: "Fica com
 * a casa" (passa para a conta do Admin, na Casa dele) ou "Vai com ela" (nada
 * muda). Mochilas pessoais nunca aparecem aqui: vão com a pessoa (D-P3).
 */

import { useCallback, useEffect, useState } from 'react'
import { Card, Pill, SectionLabel } from './primitives'

type Pendente = { id: string; departedName: string; label: string; quantity: number; unit: string | null }

const T = {
  pt: {
    title: (n: string) => `${n || 'Alguém'} saiu da casa`,
    lead: (q: number) => `${q} ${q === 1 ? 'item estava' : 'itens estavam'} na Casa. O que fica?`,
    stays: 'Fica com a casa',
    goes: 'Vai com a pessoa',
    error: 'Não foi possível gravar. Tente de novo.',
  },
  en: {
    title: (n: string) => `${n || 'Someone'} left the household`,
    lead: (q: number) => `${q} ${q === 1 ? 'item was' : 'items were'} at Home. What stays?`,
    stays: 'Stays with the house',
    goes: 'Goes with them',
    error: 'Could not save. Try again.',
  },
}

export function DepartureDecisions({ pt }: { pt: boolean }) {
  const c = pt ? T.pt : T.en
  const [itens, setItens] = useState<Pendente[]>([])
  const [erro, setErro] = useState(false)
  const [gravando, setGravando] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/household/departures', { cache: 'no-store' }).catch(() => null)
    // 403 = não é Admin: a seção simplesmente não existe para essa pessoa.
    if (!res?.ok) { setItens([]); return }
    const data = (await res.json().catch(() => null)) as { items?: Pendente[] } | null
    setItens(Array.isArray(data?.items) ? data.items : [])
  }, [])

  useEffect(() => { void load() }, [load])

  const decidir = useCallback(async (id: string, decision: 'stays' | 'goes') => {
    setGravando(id)
    setErro(false)
    const res = await fetch(`/api/household/departures/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ decision }),
    }).catch(() => null)
    setGravando(null)
    if (!res?.ok && res?.status !== 409) { setErro(true); return }
    await load()
  }, [load])

  if (!itens.length) return null

  // Agrupa por quem saiu: duas saídas são dois cartões.
  const porPessoa = new Map<string, Pendente[]>()
  for (const i of itens) porPessoa.set(i.departedName, [...(porPessoa.get(i.departedName) ?? []), i])

  return (
    <>
      {Array.from(porPessoa.entries()).map(([nome, lista]) => (
        <Card key={nome} accented className="family-departure">
          <SectionLabel>{c.title(nome)}</SectionLabel>
          <p className="t-body ink-2">{c.lead(lista.length)}</p>
          {lista.map(i => (
            <div key={i.id} className="family-departure-item" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', padding: '0.75rem 0' }}>
              <strong className="t-body">
                {i.label}
                {i.quantity ? ` · ${i.quantity}${i.unit ? ` ${i.unit}` : ''}` : ''}
              </strong>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Pill primary disabled={gravando === i.id} onClick={() => void decidir(i.id, 'stays')}>{c.stays}</Pill>
                <Pill disabled={gravando === i.id} onClick={() => void decidir(i.id, 'goes')}>{c.goes}</Pill>
              </div>
            </div>
          ))}
          {erro && <p className="t-foot warn" role="alert">{c.error}</p>}
        </Card>
      ))}
    </>
  )
}
