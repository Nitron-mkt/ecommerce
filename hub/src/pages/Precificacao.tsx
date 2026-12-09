import { useEffect, useState } from 'react'
import { Search, TrendingDown, AlertTriangle, Target, Percent, ChevronLeft, ChevronRight, ArrowUpRight, Info } from 'lucide-react'
import { api } from '../lib/api'
import { brlCents, num } from '../lib/format'
import { Card, Badge, Kpi, Spinner } from '../components/ui'

const LIMIT = 30
const LOJAS = ['todas', 'Mundo UD', 'Nitron']
const SITS = [
  { v: 'prejuizo', l: 'Prejuízo' },
  { v: 'fina', l: 'Margem fina' },
  { v: 'saudavel', l: 'Saudáveis' },
  { v: 'todas', l: 'Todos' },
]

export function Precificacao() {
  const [loja, setLoja] = useState('todas')
  const [sit, setSit] = useState('prejuizo')
  const [canal, setCanal] = useState('todos')
  const [q, setQ] = useState('')
  const [busca, setBusca] = useState('')
  const [offset, setOffset] = useState(0)
  const [d, setD] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState('')

  function load() {
    setLoading(true); setErr('')
    api.precificacao({ loja, sit, canal, q: busca, offset, limit: LIMIT })
      .then(setD).catch((e) => setErr(e.message)).finally(() => setLoading(false))
  }
  useEffect(load, [loja, sit, canal, busca, offset])
  useEffect(() => { setOffset(0) }, [loja, sit, canal, busca])

  async function ajustar(it: any) {
    if (it.plataforma !== 'ML' || !it.listing_id || !(it.alvo20 > 0)) return
    if (!confirm(`Ajustar "${(it.titulo || '').slice(0, 40)}"\nde ${brlCents(it.preco_atual)} para ${brlCents(it.alvo20)} (margem ~20%)?`)) return
    setBusy(it.listing_id)
    try {
      const r = await api.produtosAcao({ loja: it.loja, item_id: it.listing_id, acao: 'preco', valor: it.alvo20 })
      if (r.ok) setD((prev: any) => ({ ...prev, itens: prev.itens.map((x: any) => x.listing_id === it.listing_id ? { ...x, preco_atual: it.alvo20, margem_pct: 20, _ajustado: true } : x) }))
      else alert('Falha: ' + (r.resposta?.message || r.http))
    } catch (e: any) { alert('Erro: ' + e.message) } finally { setBusy(null) }
  }

  const rs = d?.resumo || {}
  const itens = d?.itens || []
  const total = d?.total || 0
  const mColor = (m: number) => m == null ? 'text-slate-500' : m < 0 ? 'text-rose-300' : m < 10 ? 'text-amber-300' : 'text-emerald-300'

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">Precificação & Margem</h1>
        <p className="text-sm text-slate-400">Margem de contribuição por anúncio (custo Sankhya + taxas/frete do motor)</p>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Em prejuízo" value={num(rs.prejuizo)} sub="margem negativa" accent="rose" icon={<TrendingDown size={18} />} />
        <Kpi label="Margem fina" value={num(rs.fina)} sub="0% a 10%" accent="amber" icon={<AlertTriangle size={18} />} />
        <Kpi label="Saudáveis" value={num(rs.saudavel)} sub="≥ 10%" accent="emerald" icon={<Target size={18} />} />
        <Kpi label="Margem média" value={rs.margem_media != null ? `${rs.margem_media}%` : '—'} sub="SKUs simples" accent="brand" icon={<Percent size={18} />} />
      </div>

      <Card className="flex items-start gap-3 border-emerald-500/20 bg-emerald-500/[.06] p-3">
        <Info size={16} className="mt-0.5 text-emerald-300" />
        <div className="text-xs text-slate-300">
          <b className="text-emerald-200">Margem com a taxa real de cada canal.</b> <b>ML</b> = taxa realizada por referência (frete só se grátis ≥ R$79); <b>Shopee</b> = <b>20% + taxa fixa por faixa</b> (real, tabela do canal); <b>TikTok</b> = 10/6% + PTE. Imposto por regime: Mundo UD 8% (Simples) · Nitron 27,25% (Lucro Real). Kits ficam de fora. {rs.tiktok === 0 && <span className="text-amber-200">⚠️ os anúncios do TikTok estão sem custo casado — ligar o custo deles pra entrarem no cálculo.</span>}
        </div>
      </Card>

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {SITS.map((s) => (
            <button key={s.v} onClick={() => setSit(s.v)} className={`rounded-lg px-3 py-1.5 font-medium ${sit === s.v ? 'bg-brand-500 text-white' : 'text-slate-300'}`}>{s.l}</button>
          ))}
        </div>
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {LOJAS.map((l) => (
            <button key={l} onClick={() => setLoja(l)} className={`rounded-lg px-3 py-1.5 font-medium capitalize ${loja === l ? 'bg-ink-600 text-white' : 'text-slate-400'}`}>{l}</button>
          ))}
        </div>
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {[['todos', 'Todos canais'], ['ML', 'ML'], ['Shopee', 'Shopee'], ['TikTok', 'TikTok']].map(([v, l]) => (
            <button key={v} onClick={() => setCanal(v)} className={`rounded-lg px-3 py-1.5 font-medium ${canal === v ? 'bg-ink-600 text-white' : 'text-slate-400'}`}>{l}</button>
          ))}
        </div>
        <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-white/10 bg-ink-900/60 px-3">
          <Search size={15} className="text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setBusca(q)}
            placeholder="Buscar título ou REF…" className="w-full bg-transparent py-2 text-sm text-white outline-none placeholder:text-slate-600" />
        </div>
      </Card>

      {err && <div className="card p-4 text-rose-400">Erro: {err}</div>}
      {loading ? <Spinner label="Calculando margens…" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Produto</th>
                <th className="px-3 py-3 text-right font-semibold">Preço</th>
                <th className="px-3 py-3 text-right font-semibold">Custo</th>
                <th className="px-3 py-3 text-right font-semibold">Margem</th>
                <th className="px-3 py-3 text-right font-semibold">Break-even</th>
                <th className="px-3 py-3 text-right font-semibold">Alvo 20%</th>
                <th className="px-3 py-3 text-right font-semibold">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {itens.map((it: any, i: number) => (
                <tr key={it.listing_id || it.referencia + i} className="hover:bg-white/[.02]">
                  <td className="px-4 py-2.5">
                    <div className="truncate text-slate-200">{it.titulo || it.referencia}</div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span>{it.referencia}</span><Badge tone="slate">{it.plataforma}</Badge><Badge tone="blue">{it.loja}</Badge>
                      {it.fonte && <span className="text-[10px] text-slate-600">{it.fonte}</span>}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-200">{brlCents(it.preco_atual)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-400">{brlCents(it.custo)}</td>
                  <td className={`px-3 py-2.5 text-right font-bold ${mColor(it.margem_pct)}`}>{it.margem_pct != null ? `${it.margem_pct}%` : '—'}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{it.breakeven != null ? brlCents(it.breakeven) : '—'}</td>
                  <td className="px-3 py-2.5 text-right font-semibold text-emerald-300">{it.alvo20 != null ? brlCents(it.alvo20) : '—'}</td>
                  <td className="px-3 py-2.5 text-right">
                    {it._ajustado ? <Badge tone="green">ajustado ✓</Badge> : (it.plataforma === 'ML' && it.alvo20 > 0 ? (
                      <button disabled={busy === it.listing_id} onClick={() => ajustar(it)}
                        className="inline-flex items-center gap-1 rounded-lg bg-brand-500/80 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-400">
                        <ArrowUpRight size={12} /> → alvo
                      </button>
                    ) : <span className="text-xs text-slate-600">—</span>)}
                  </td>
                </tr>
              ))}
              {itens.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">Nada aqui.</td></tr>}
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
    </div>
  )
}
