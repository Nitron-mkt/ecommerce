import { useEffect, useState } from 'react'
import { Users, Star, UserCheck, Search, ChevronLeft, ChevronRight, Info, X, Eye, Sparkles, Send, RefreshCw } from 'lucide-react'
import { api } from '../lib/api'
import { num } from '../lib/format'
import { Card, Badge, Kpi, Spinner, AvisoCanal } from '../components/ui'

const LIMIT = 30
const STATUS = [
  { v: 'todos', l: 'Todos' }, { v: 'novo', l: 'Novos' }, { v: 'selecionado', l: 'Shortlist' },
  { v: 'convidado', l: 'Convidados' }, { v: 'descartado', l: 'Descartados' },
]
const SORTS = [{ v: 'score', l: 'Score' }, { v: 'seguidores', l: 'Seguidores' }, { v: 'gmv', l: 'GMV' }]

const compact = (n: number) => {
  n = Number(n) || 0
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + 'M'
  if (n >= 1e3) return Math.round(n / 1e3) + 'K'
  return String(n)
}
const stBadge: Record<string, [string, string]> = {
  novo: ['slate', 'novo'], selecionado: ['brand', 'shortlist'], convidado: ['green', 'convidado'], descartado: ['red', 'descartado'],
}

export function Afiliados() {
  const [status, setStatus] = useState('todos')
  const [sort, setSort] = useState('score')
  const [q, setQ] = useState('')
  const [busca, setBusca] = useState('')
  const [offset, setOffset] = useState(0)
  const [d, setD] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [descBusy, setDescBusy] = useState(false)
  const [descMsg, setDescMsg] = useState('')
  const [convite, setConvite] = useState<any>(null) // {rate, dias, dry, sent, busy}

  function load() {
    setLoading(true); setErr('')
    api.afiliados({ status, sort, q: busca, offset, limit: LIMIT }).then(setD).catch((e) => setErr(e.message)).finally(() => setLoading(false))
  }
  useEffect(load, [status, sort, busca, offset])
  useEffect(() => { setOffset(0) }, [status, sort, busca])

  async function marcar(it: any, st: 'selecionado' | 'descartado') {
    setBusy(it.username)
    try {
      await api.afiliadoMarcar(it.username, st)
      setD((prev: any) => ({ ...prev, itens: prev.itens.map((x: any) => x.username === it.username ? { ...x, convite_status: st } : x) }))
    } catch (e: any) { alert('Erro: ' + e.message) } finally { setBusy(null) }
  }

  async function descobrir() {
    setDescBusy(true); setDescMsg('')
    try {
      const r = await api.afiliadoDescobrir()
      const g = (r?.resultado?.porLoja || []).reduce((s: number, x: any) => s + (x.gravados || 0), 0)
      setDescMsg(r?.ok ? `Descoberta rodou: ${g} creators atualizados.` : `Falha: ${JSON.stringify(r?.resultado || r).slice(0, 120)}`)
      load()
    } catch (e: any) { setDescMsg('Erro: ' + e.message) } finally { setDescBusy(false) }
  }
  async function enviarConvite(confirmar: boolean) {
    setConvite((v: any) => ({ ...v, busy: true }))
    try {
      const r = await api.afiliadoConvite({ rate: Math.round((convite.rate || 8.5) * 100), dias: convite.dias || 30, confirmar })
      if (confirmar) setConvite((v: any) => ({ ...v, busy: false, sent: r }))
      else setConvite((v: any) => ({ ...v, busy: false, dry: r }))
      if (confirmar) load()
    } catch (e: any) { setConvite((v: any) => ({ ...v, busy: false, dry: { error: e.message } })) }
  }

  const rs = d?.resumo || {}
  const itens = d?.itens || []
  const total = d?.total || 0

  return (
    <div className="space-y-5">
      <AvisoCanal so="TikTok" tela="Afiliados & Criadores" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Afiliados & Criadores</h1>
          <p className="text-sm text-slate-400">CRM de creators do TikTok · descoberta, shortlist e convite</p>
        </div>
        <div className="flex gap-2">
          <button onClick={descobrir} disabled={descBusy} className="btn-ghost"><RefreshCw size={15} className={descBusy ? 'animate-spin' : ''} /> {descBusy ? 'Descobrindo…' : 'Descobrir mais'}</button>
          <button disabled={!rs.selecionados} onClick={() => setConvite({ rate: 8.5, dias: 30 })} className={rs.selecionados ? 'btn-primary' : 'btn-ghost cursor-not-allowed opacity-50'}>
            <Send size={15} /> Convidar shortlist ({rs.selecionados || 0})
          </button>
        </div>
      </div>
      {descMsg && <Card className="flex items-center gap-2 p-3 text-sm text-slate-200"><Sparkles size={15} className="text-brand-300" />{descMsg}<button onClick={() => setDescMsg('')} className="ml-auto text-slate-500 hover:text-white"><X size={14} /></button></Card>}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Creators descobertos" value={num(rs.total)} sub="TikTok Brasil" accent="brand" icon={<Users size={18} />} />
        <Kpi label="Na shortlist" value={num(rs.selecionados)} sub="prontos p/ convite" accent="sky" icon={<Star size={18} />} />
        <Kpi label="Convidados" value={num(rs.convidados)} sub="colaboração enviada" accent="emerald" icon={<UserCheck size={18} />} />
        <Kpi label="Seguidores médios" value={compact(rs.seg_medio)} sub="por creator" accent="amber" icon={<Eye size={18} />} />
      </div>

      <Card className="flex items-start gap-3 border-brand-500/20 bg-brand-500/[.06] p-3">
        <Info size={16} className="mt-0.5 text-brand-300" />
        <div className="text-xs text-slate-300">
          {num(rs.total)} creators descobertos. Monte a <b>shortlist</b> (★) e o <b>convite de colaboração</b> sai pelo motor do TikTok (comissão de afiliado 8,5%, com aprovação). A <b>Shopee afiliados</b> está configurada, mas os creators dela ainda não foram colhidos — próximo passo quando quiser.
        </div>
      </Card>

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {STATUS.map((s) => (
            <button key={s.v} onClick={() => setStatus(s.v)} className={`rounded-lg px-3 py-1.5 font-medium ${status === s.v ? 'bg-brand-500 text-white' : 'text-slate-300'}`}>{s.l}</button>
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-xl bg-white/5 p-1 text-sm">
          <span className="px-2 text-xs text-slate-500">ordenar</span>
          {SORTS.map((s) => (
            <button key={s.v} onClick={() => setSort(s.v)} className={`rounded-lg px-2.5 py-1.5 font-medium ${sort === s.v ? 'bg-ink-600 text-white' : 'text-slate-400'}`}>{s.l}</button>
          ))}
        </div>
        <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-white/10 bg-ink-900/60 px-3">
          <Search size={15} className="text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setBusca(q)}
            placeholder="Buscar creator…" className="w-full bg-transparent py-2 text-sm text-white outline-none placeholder:text-slate-600" />
        </div>
      </Card>

      {err && <div className="card p-4 text-rose-400">Erro: {err}</div>}
      {loading ? <Spinner label="Carregando creators…" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Creator</th>
                <th className="px-3 py-3 text-right font-semibold">Seguidores</th>
                <th className="px-3 py-3 text-right font-semibold">GMV</th>
                <th className="px-3 py-3 text-right font-semibold">Views méd.</th>
                <th className="px-3 py-3 text-center font-semibold">Status</th>
                <th className="px-3 py-3 text-right font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {itens.map((it: any) => {
                const [tone, label] = stBadge[it.convite_status] || ['slate', it.convite_status]
                return (
                  <tr key={it.username} className="hover:bg-white/[.02]">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-3">
                        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500/40 to-brand-600/40 text-sm font-bold text-white">{(it.nickname || it.username || '?')[0].toUpperCase()}</div>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-100">{it.nickname || it.username}</div>
                          <a href={`https://www.tiktok.com/@${it.username}`} target="_blank" className="text-[11px] text-slate-500 hover:text-brand-300">@{it.username} · {it.region}</a>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-slate-200">{compact(it.follower_count)}</td>
                    <td className="px-3 py-2.5 text-right text-emerald-300">{it.gmv_range_fmt || '—'}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300">{compact(it.avg_video_view)}</td>
                    <td className="px-3 py-2.5 text-center"><Badge tone={tone}>{label}</Badge></td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button disabled={busy === it.username} onClick={() => marcar(it, 'selecionado')} title="Shortlist"
                          className={`grid h-7 w-7 place-items-center rounded-lg ${it.convite_status === 'selecionado' ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-brand-500/60 hover:text-white'}`}><Star size={13} /></button>
                        <button disabled={busy === it.username} onClick={() => marcar(it, 'descartado')} title="Descartar"
                          className="grid h-7 w-7 place-items-center rounded-lg bg-white/5 text-slate-400 hover:bg-rose-500/70 hover:text-white"><X size={13} /></button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {itens.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">Nenhum creator.</td></tr>}
            </tbody>
          </table>
        </Card>
      )}

      <div className="flex items-center justify-between text-sm text-slate-400">
        <span>{total ? `${offset + 1}–${Math.min(offset + LIMIT, total)} de ${num(total)}` : ''}</span>
        <div className="flex gap-2">
          <button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))} className="btn-ghost"><ChevronLeft size={15} /> Anterior</button>
          <button disabled={offset + LIMIT >= total} onClick={() => setOffset(offset + LIMIT)} className="btn-ghost">Próxima <ChevronRight size={15} /></button>
        </div>
      </div>

      {convite && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setConvite(null)}>
          <div className="card w-full max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center gap-2">
              <Send size={18} className="text-brand-300" />
              <h3 className="font-bold text-white">Convidar shortlist ({rs.selecionados})</h3>
              <button onClick={() => setConvite(null)} className="ml-auto text-slate-500 hover:text-white"><X size={18} /></button>
            </div>
            <p className="text-sm text-slate-300">Envia um convite de <b className="text-white">colaboração do TikTok</b> aos {rs.selecionados} creators da shortlist, oferecendo o catálogo (produtos ativos) com comissão de afiliado.</p>
            <div className="mt-3 flex items-end gap-3">
              <div><label className="text-xs text-slate-400">Comissão %</label><input type="number" step="0.5" value={convite.rate} onChange={(e) => setConvite({ ...convite, rate: Number(e.target.value), dry: null })} className="mt-1 w-24 rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-white outline-none" /></div>
              <div><label className="text-xs text-slate-400">Duração (dias)</label><input type="number" value={convite.dias} onChange={(e) => setConvite({ ...convite, dias: Number(e.target.value), dry: null })} className="mt-1 w-24 rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-white outline-none" /></div>
            </div>
            {convite.dry && !convite.dry.error && <div className="mt-3 rounded-xl bg-white/[.04] p-3 text-xs text-slate-300">Pré-visualização: <b className="text-white">{convite.dry.n_creators}</b> creators · <b className="text-white">{convite.dry.n_produtos}</b> produtos · comissão {convite.rate}% · {convite.dias} dias. Confira e clique em enviar.</div>}
            {convite.dry?.error && <div className="mt-3 rounded-xl bg-rose-500/10 p-3 text-xs text-rose-300">{String(convite.dry.error)}</div>}
            {convite.sent ? (
              <div className="mt-3 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-300">{convite.sent.ok ? 'Convite enviado pelo TikTok ✓' : 'Resposta: ' + JSON.stringify(convite.sent.resultado || convite.sent).slice(0, 140)}</div>
            ) : (
              <div className="mt-4 flex gap-2">
                <button onClick={() => enviarConvite(false)} disabled={convite.busy} className="btn-ghost flex-1">{convite.busy && !convite.dry ? '…' : 'Pré-visualizar'}</button>
                <button onClick={() => enviarConvite(true)} disabled={convite.busy || !convite.dry} className="btn-primary flex-1">{convite.busy && convite.dry ? 'Enviando…' : 'Enviar convite'}</button>
              </div>
            )}
            <p className="mt-2 text-[11px] text-slate-500">Envio real pelo TikTok (compromete comissão). Pré-visualize antes.</p>
          </div>
        </div>
      )}
    </div>
  )
}
