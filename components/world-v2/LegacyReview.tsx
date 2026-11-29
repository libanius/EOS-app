'use client'

/**
 * "Revisar plano antigo" (HOUSEHOLD-PLAN-001 §3.8, §3.8a, HPLAN-T08).
 *
 * Só o Admin vê (a rota responde 403 para os outros e a entrada some). Uma
 * linha por vez: Trazer para o plano ou Descartar. Trazer pede Item/Ação e,
 * se Item, a raiz — NADA vem pré-marcado (D-P7): o app não adivinha o que é
 * coisa e o que é conhecimento (D-P2). Linha que estava marcada no antigo
 * pergunta "Ainda tem?" (Item) ou "Já foi feita?" (Ação) depois de trazida.
 */

import { useCallback, useEffect, useState } from 'react'

type Pendente = { id: string; label: string; wasMarked: boolean; quantity: number; unit: string | null; source: string }
type Raiz = { key: string; label: string }
type Pergunta = { key: string; kind: 'ITEM' | 'ACTION' }

const T = {
  pt: {
    entry: (n: number) => `Revisar plano antigo · ${n}`,
    lead: 'Linhas do checklist antigo que não estão no plano da casa. Traga o que ainda vale; descarte o resto.',
    of: (i: number, n: number) => `${i} de ${n}`,
    marked: 'Estava marcado como “tenho/feito” no antigo.',
    name: 'Nome no plano',
    kind: 'É um item ou uma ação?',
    item: 'Item (uma coisa)',
    action: 'Ação (algo a fazer)',
    root: 'Que item do Estoque é?',
    pick: 'Escolha…',
    other: 'Outro nome (o nome acima)',
    bring: 'Trazer para o plano',
    discard: 'Descartar',
    close: 'Fechar',
    stillHave: 'Ainda tem? Registrar no Estoque',
    done: 'Já foi feita?',
    yesHave: 'Sim, registrar',
    yesDone: 'Sim, já foi feita',
    no: 'Não',
    already: 'Já está no plano da casa.',
    error: 'Não foi possível gravar. Tente de novo.',
    from: { EDU: 'veio do EDU', PILOT: 'veio do Pilot' } as Record<string, string>,
  },
  en: {
    entry: (n: number) => `Review old plan · ${n}`,
    lead: 'Rows from the old checklist that are not in the household plan. Bring what still matters; discard the rest.',
    of: (i: number, n: number) => `${i} of ${n}`,
    marked: 'It was checked as “have/done” in the old list.',
    name: 'Name in the plan',
    kind: 'Is it an item or an action?',
    item: 'Item (a thing)',
    action: 'Action (something to do)',
    root: 'Which Stock item is it?',
    pick: 'Choose…',
    other: 'Other name (the name above)',
    bring: 'Bring to the plan',
    discard: 'Discard',
    close: 'Close',
    stillHave: 'Do you still have it? Record in Stock',
    done: 'Was it done?',
    yesHave: 'Yes, record it',
    yesDone: 'Yes, it was done',
    no: 'No',
    already: 'It is already in the household plan.',
    error: 'Could not save. Try again.',
    from: { EDU: 'came from EDU', PILOT: 'came from the Pilot' } as Record<string, string>,
  },
}

export default function LegacyReview({ pt, onChanged }: { pt: boolean; onChanged: () => void }) {
  const c = pt ? T.pt : T.en
  const [itens, setItens] = useState<Pendente[]>([])
  const [raizes, setRaizes] = useState<Raiz[]>([])
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState<'ITEM' | 'ACTION' | null>(null)
  const [raiz, setRaiz] = useState('')
  const [pergunta, setPergunta] = useState<Pergunta | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState(false)
  const [gravando, setGravando] = useState(false)
  const [total, setTotal] = useState(0)

  const atual = itens[0] ?? null

  const load = useCallback(async () => {
    const res = await fetch('/api/plan/legacy', { cache: 'no-store' }).catch(() => null)
    // 403 = não é o Admin: a entrada simplesmente não existe (E27).
    if (!res?.ok) { setItens([]); return }
    const data = (await res.json().catch(() => null)) as { items?: Pendente[]; roots?: Raiz[] } | null
    const lista = Array.isArray(data?.items) ? data.items : []
    setItens(lista)
    setTotal(t => Math.max(t, lista.length))
    setRaizes(Array.isArray(data?.roots) ? data.roots : [])
  }, [])

  useEffect(() => { void load() }, [load])

  // Linha nova na tela: nada pré-marcado (D-P7).
  useEffect(() => {
    setNome(atual?.label ?? '')
    setTipo(null)
    setRaiz('')
  }, [atual?.id, atual?.label])

  const proxima = useCallback(async () => {
    setPergunta(null)
    await load()
    onChanged()
  }, [load, onChanged])

  const revisar = useCallback(async (body: Record<string, unknown>) => {
    if (!atual) return
    setGravando(true); setErro(false); setAviso(null)
    const res = await fetch(`/api/plan/legacy/${atual.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null)
    setGravando(false)
    if (res?.status === 409) { await proxima(); return } // já revisada (E25)
    if (!res?.ok) { setErro(true); return }
    const r = (await res.json().catch(() => null)) as { decision?: string; key?: string; kind?: 'ITEM' | 'ACTION'; existed?: boolean; wasMarked?: boolean } | null
    if (r?.decision === 'brought' && r.existed) setAviso(c.already)
    if (r?.decision === 'brought' && r.wasMarked && r.key && r.kind) { setPergunta({ key: r.key, kind: r.kind }); return }
    await proxima()
  }, [atual, c.already, proxima])

  const responder = useCallback(async (sim: boolean) => {
    if (!pergunta) return
    if (sim) {
      setGravando(true); setErro(false)
      const op = pergunta.kind === 'ITEM' ? 'have' : 'done'
      const res = await fetch(`/api/plan/${encodeURIComponent(pergunta.key)}/${op}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lang: pt ? 'pt' : 'en' }),
      }).catch(() => null)
      setGravando(false)
      if (!res?.ok) { setErro(true); return }
    }
    await proxima()
  }, [pergunta, proxima, pt])

  if (!itens.length && !pergunta) {
    return aviso ? <p style={S.aviso} role="status">{aviso}</p> : null
  }

  if (!aberto) {
    return (
      <button type="button" style={S.entrada} onClick={() => setAberto(true)}>
        {c.entry(itens.length)} ›
      </button>
    )
  }

  const pronto = tipo === 'ACTION' || (tipo === 'ITEM' && raiz !== '' && (raiz !== 'custom' || nome.trim() !== ''))

  return (
    <section style={S.card} aria-label={c.entry(itens.length)}>
      <div style={S.topo}>
        <strong style={S.titulo}>{c.entry(itens.length)}</strong>
        <button type="button" style={S.fechar} onClick={() => setAberto(false)}>{c.close}</button>
      </div>

      {pergunta ? (
        <div style={S.bloco}>
          <p style={S.texto}>{pergunta.kind === 'ITEM' ? c.stillHave : c.done}</p>
          <div style={S.botoes}>
            <button type="button" style={S.primario} disabled={gravando} onClick={() => void responder(true)}>
              {pergunta.kind === 'ITEM' ? c.yesHave : c.yesDone}
            </button>
            <button type="button" style={S.secundario} disabled={gravando} onClick={() => void responder(false)}>{c.no}</button>
          </div>
        </div>
      ) : atual && (
        <div style={S.bloco}>
          <p style={S.leve}>{c.lead}</p>
          <p style={S.leve}>{c.of(total - itens.length + 1, total)}{c.from[atual.source] ? ` · ${c.from[atual.source]}` : ''}</p>
          <p style={S.original}>{atual.label}</p>
          {atual.wasMarked && <p style={S.leve}>{c.marked}</p>}

          <label style={S.rotulo}>
            {c.name}
            <input style={S.campo} value={nome} maxLength={160} onChange={e => setNome(e.target.value)} />
          </label>

          <p style={S.rotulo}>{c.kind}</p>
          <div style={S.botoes} role="radiogroup" aria-label={c.kind}>
            {(['ITEM', 'ACTION'] as const).map(k => (
              <button key={k} type="button" role="radio" aria-checked={tipo === k}
                style={tipo === k ? { ...S.opcao, ...S.opcaoOn } : S.opcao}
                onClick={() => { setTipo(k); if (k === 'ACTION') setRaiz('') }}>
                {k === 'ITEM' ? c.item : c.action}
              </button>
            ))}
          </div>

          {tipo === 'ITEM' && (
            <label style={S.rotulo}>
              {c.root}
              <select style={S.campo} value={raiz} onChange={e => setRaiz(e.target.value)}>
                <option value="">{c.pick}</option>
                {raizes.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
                <option value="custom">{c.other}</option>
              </select>
            </label>
          )}

          <div style={S.botoes}>
            <button type="button" style={S.primario} disabled={!pronto || gravando}
              onClick={() => void revisar({ action: 'bring', kind: tipo, root: tipo === 'ITEM' ? raiz : undefined, label: nome })}>
              {c.bring}
            </button>
            <button type="button" style={S.secundario} disabled={gravando} onClick={() => void revisar({ action: 'discard' })}>{c.discard}</button>
          </div>
        </div>
      )}

      {aviso && <p style={S.aviso} role="status">{aviso}</p>}
      {erro && <p style={S.erro} role="alert">{c.error}</p>}
    </section>
  )
}

// §6: botões com 56 px e texto de 17 px no mínimo.
const botao: React.CSSProperties = { minHeight: 56, padding: '0 18px', borderRadius: 10, fontSize: 17, fontWeight: 600, cursor: 'pointer' }
const S: Record<string, React.CSSProperties> = {
  entrada: { ...botao, width: '100%', textAlign: 'left', marginBottom: 12, border: '1px solid rgba(0,229,160,0.35)', background: 'rgba(0,229,160,0.08)', color: 'var(--tx)' },
  card: { border: '1px solid var(--bd)', borderRadius: 12, background: 'var(--sf)', padding: 16, marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 12 },
  topo: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  titulo: { fontSize: 17, color: 'var(--tx)' },
  fechar: { minHeight: 44, padding: '0 12px', background: 'transparent', border: 'none', color: 'var(--mu)', fontSize: 15, cursor: 'pointer' },
  bloco: { display: 'flex', flexDirection: 'column', gap: 12 },
  leve: { margin: 0, fontSize: 14, color: 'var(--mu)' },
  original: { margin: 0, fontSize: 17, color: 'var(--tx)', fontWeight: 600 },
  texto: { margin: 0, fontSize: 17, color: 'var(--tx)' },
  rotulo: { display: 'flex', flexDirection: 'column', gap: 6, margin: 0, fontSize: 15, color: 'var(--tx)' },
  campo: { minHeight: 56, padding: '0 12px', borderRadius: 10, border: '1px solid var(--bd)', background: 'var(--sf2)', color: 'var(--tx)', fontSize: 17 },
  botoes: { display: 'flex', flexWrap: 'wrap', gap: 8 },
  opcao: { ...botao, flex: '1 1 140px', border: '1px solid var(--bd)', background: 'transparent', color: 'var(--mu)' },
  opcaoOn: { borderColor: 'rgba(0,229,160,0.6)', background: 'rgba(0,229,160,0.14)', color: 'var(--tx)' },
  primario: { ...botao, flex: '1 1 160px', border: 'none', background: 'var(--ac)', color: '#0a0a0f' },
  secundario: { ...botao, flex: '1 1 120px', border: '1px solid var(--bd)', background: 'transparent', color: 'var(--tx)' },
  aviso: { margin: '0 0 12px', fontSize: 15, color: 'var(--mu)' },
  erro: { margin: 0, fontSize: 15, color: '#f59e0b' },
}
