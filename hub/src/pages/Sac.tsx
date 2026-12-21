import { useEffect, useRef, useState } from 'react'
import { MessageSquare, Send, ExternalLink, Ruler, AlertTriangle, HelpCircle, PackageCheck } from 'lucide-react'
import { api } from '../lib/api'
import { num, timeAgo } from '../lib/format'
import { Card, Badge, Kpi, Spinner, SectionTitle, AvisoCanal } from '../components/ui'

const causaTone: Record<string, string> = { Expectativa: 'brand', 'Diferente do anúncio': 'amber', Avaria: 'blue', Entrega: 'red', Qualidade: 'red', Outros: 'slate' }

function medidasTxt(p: any) {
  const partes: string[] = []
  if (p.capac) partes.push(`capacidade de ${p.capac}`)
  const dims = [p.compr && `${p.compr} de comprimento`, p.larg && `${p.larg} de largura`, p.alt && `${p.alt} de altura`].filter(Boolean)
  if (dims.length) partes.push(`mede ${dims.join(', ')}`)
  return partes.join(' e ')
}
function draft(p: any) {
  const med = medidasTxt(p)
  const corpo = med ? `Este produto tem ${med}. ` : ''
  return `Olá! Obrigado pelo contato. ${corpo}Qualquer outra dúvida, estou à disposição. 😊`
}

export function Sac({ inicial }: { inicial?: any } = {}) {
  const [aba, setAba] = useState(inicial?.aba || 'perguntas')
  const [loja, setLoja] = useState(inicial?.loja || 'todas')
  const [d, setD] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [enviadas, setEnviadas] = useState<Set<string>>(new Set())
  const drafts = useRef<Record<string, string>>({})

  function load() {
    setLoading(true); setErr('')
    api.sac({ aba, loja }).then(setD).catch((e) => setErr(e.message)).finally(() => setLoading(false))
  }
  useEffect(load, [aba, loja])

  async function responder(p: any) {
    const text = (drafts.current[p.id] ?? draft(p)).trim()
    if (!text) return
    if (!confirm(`Enviar esta resposta ao comprador no Mercado Livre?\n\n"${text}"`)) return
    setBusy(p.id)
    try {
      const r = await api.sacResponder({ loja: p.loja, question_id: p.id, text })
      if (r.ok) setEnviadas((s) => new Set(s).add(p.id))
      else alert('Falha: ' + (r.resposta?.message || JSON.stringify(r.resposta || r).slice(0, 140)))
    } catch (e: any) { alert('Erro: ' + e.message) } finally { setBusy(null) }
  }

  const resumo = d?.resumo || []
  const totPerg = resumo.reduce((s: number, x: any) => s + (x.perguntas || 0), 0)
  const totRec = resumo.reduce((s: number, x: any) => s + (x.reclamacoes || 0), 0)
  const perguntas = (d?.perguntas || []).filter((p: any) => !enviadas.has(p.id))
  const reclamacoes = d?.reclamacoes || []

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">Pedidos & SAC</h1>
        <p className="text-sm text-slate-400">Perguntas e reclamações que precisam de resposta — com a medida real do produto à mão</p>
      </div>
      <AvisoCanal so="ML" tela="O SAC da cabine" />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Perguntas abertas" value={num(totPerg)} sub="aguardando resposta" accent="brand" icon={<HelpCircle size={18} />} />
        <Kpi label="Reclamações abertas" value={num(totRec)} sub="protegem o Buy Box" accent="rose" icon={<AlertTriangle size={18} />} />
        {resumo.map((x: any) => (
          <Kpi key={x.loja} label={x.loja} value={`${num(x.perguntas)} · ${num(x.reclamacoes)}`} sub="perguntas · reclam." accent="sky" icon={<MessageSquare size={18} />} />
        ))}
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {[['perguntas', 'Perguntas'], ['reclamacoes', 'Reclamações']].map(([v, l]) => (
            <button key={v} onClick={() => setAba(v)} className={`rounded-lg px-3 py-1.5 font-medium ${aba === v ? 'bg-brand-500 text-white' : 'text-slate-300'}`}>{l}</button>
          ))}
        </div>
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {['todas', 'Mundo UD', 'Nitron'].map((l) => (
            <button key={l} onClick={() => setLoja(l)} className={`rounded-lg px-3 py-1.5 font-medium capitalize ${loja === l ? 'bg-ink-600 text-white' : 'text-slate-400'}`}>{l}</button>
          ))}
        </div>
      </Card>

      {err && <div className="card p-4 text-rose-400">Erro: {err}</div>}
      {loading ? <Spinner label="Puxando perguntas e reclamações…" /> : aba === 'perguntas' ? (
        <div className="space-y-2.5">
          {perguntas.length === 0 && <Card className="p-10 text-center text-slate-400">Sem perguntas abertas. 🎉</Card>}
          {perguntas.map((p: any) => {
            const med = medidasTxt(p)
            return (
              <Card key={p.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <Badge tone="blue">{p.loja}</Badge>
                  {p.permalink ? <a href={p.permalink} target="_blank" className="inline-flex items-center gap-1 text-slate-300 hover:text-brand-300">{p.titulo} <ExternalLink size={11} /></a> : <span className="text-slate-300">{p.titulo}</span>}
                  <span>· há {timeAgo(p.date)}</span>
                </div>
                <div className="mt-1.5 text-sm font-semibold text-white">"{p.text}"</div>
                {med && <div className="mt-1 flex items-center gap-1.5 text-xs text-emerald-300"><Ruler size={12} /> medida real: {med}</div>}
                <textarea defaultValue={draft(p)} onChange={(e) => { drafts.current[p.id] = e.target.value }}
                  className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-slate-100 outline-none" rows={2} />
                <div className="mt-2 flex items-center justify-end gap-2">
                  <button disabled={busy === p.id} onClick={() => responder(p)} className="btn-primary"><Send size={14} /> {busy === p.id ? 'Enviando…' : 'Enviar resposta'}</button>
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <tr><th className="px-4 py-3 font-semibold">Produto</th><th className="px-3 py-3 font-semibold">Causa</th><th className="px-3 py-3 font-semibold">Motivo</th><th className="px-3 py-3 text-right font-semibold">Data</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {reclamacoes.map((x: any) => (
                <tr key={x.claim_id} className="hover:bg-white/[.02]">
                  <td className="px-4 py-2.5"><div className="truncate text-slate-200">{x.produto}</div><Badge tone="blue">{x.loja}</Badge></td>
                  <td className="px-3 py-2.5"><Badge tone={causaTone[x.causa] || 'slate'}>{x.causa}</Badge></td>
                  <td className="px-3 py-2.5 text-slate-400">{x.motivo}</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">{x.data}</td>
                </tr>
              ))}
              {reclamacoes.length === 0 && <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500">Sem reclamações abertas. 🎉</td></tr>}
            </tbody>
          </table>
          <div className="flex items-start gap-2 p-3 text-xs text-slate-400"><PackageCheck size={14} className="mt-0.5 text-amber-300" />Responder a reclamação/mediação é feito no painel do ML (protege o Buy Box). Aqui ficam listadas pra não escapar nenhuma.</div>
        </Card>
      )}
    </div>
  )
}
