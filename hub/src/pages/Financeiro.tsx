import { useEffect, useState } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, Tooltip, Cell } from 'recharts'
import { Wallet, TrendingUp, Percent, Receipt, AlertTriangle } from 'lucide-react'
import { api } from '../lib/api'
import { brl, num } from '../lib/format'
import { Card, Badge, Kpi, Spinner, SectionTitle } from '../components/ui'
import { useFiltro, mkNome, dataBR } from '../lib/filtro'

const CANAL: Record<string, { l: string; c: string }> = {
  MERCADO_LIVRE: { l: 'Mercado Livre', c: '#f2c14e' }, SHOPEE: { l: 'Shopee', c: '#ff6a3d' }, TIKTOK_SHOP: { l: 'TikTok', c: '#22d3ee' },
}
const n = (v: any) => Number(v) || 0
const mpct = (margem: any, receita: any) => { const r = n(receita); return r > 0 ? (n(margem) / r) * 100 : 0 }

export function Financeiro() {
  const f = useFiltro()
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  const [load, setLoad] = useState(true)

  useEffect(() => {
    setLoad(true); setErr('')
    api.vendas(f.de || undefined, f.ate || undefined, f.mk, 'fin').then(setD).catch((e) => setErr(e.message)).finally(() => setLoad(false))
  }, [f.de, f.ate, f.mk])

  if (err) return <div className="card p-6 text-rose-400">Erro: {err}</div>
  if (!d) return <Spinner label="Apurando o resultado…" />
  if (!n((d.total || {}).receita)) return <div className="card p-8 text-center text-slate-400">Sem vendas para {f.mk === 'todos' ? 'os canais' : mkNome(f.mk)} em {f.rotulo}.</div>

  const t = d.total || {}
  const recT = n(t.receita)
  const margemPct = mpct(t.margem, t.receita)
  const comp = d.anterior && d.base && d.anterior.de >= d.base.de && n(d.anterior.receita) > 0 ? d.anterior : null
  const dlt = (a: number, b: number) => (b ? <span className={a >= b ? 'text-emerald-400' : 'text-rose-400'}> {a >= b ? '▲' : '▼'} {Math.abs(((a - b) / Math.abs(b)) * 100).toFixed(1)}%</span> : null)

  const canalChart = (d.canais || []).map((ch: any) => ({ name: (CANAL[ch.mk] || { l: ch.mk }).l, margem: n(ch.margem), receita: n(ch.receita), c: (CANAL[ch.mk] || { c: '#64748b' }).c }))

  return (
    <div className={`space-y-6 transition-opacity ${load ? 'opacity-60' : ''}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Financeiro · resultado real</h1>
          <p className="text-sm text-slate-400">Quanto sobra de verdade por canal e loja — receita menos taxa, custo e imposto (margem de contribuição)</p>
        </div>
        <div className="text-right text-xs text-slate-400">
          <div className="font-semibold text-slate-200">{f.mk === 'todos' ? 'Todos os canais' : mkNome(f.mk)} · {dataBR(d.de)} a {dataBR(d.ate)}</div>
          {comp && <div>período anterior ({dataBR(d.anterior.de)} a {dataBR(d.anterior.ate)}): receita {brl(comp.receita)} · margem {brl(comp.margem)}</div>}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Receita (produtos)" value={brl(t.receita)} sub={<>{num(t.pedidos)} pedidos · {num(t.itens)} itens{comp && dlt(n(t.receita), n(comp.receita))}</>} accent="brand" icon={<Wallet size={18} />} />
        <Kpi label="Margem de contribuição" value={brl(t.margem)} sub={<>após taxa + custo + imposto{comp && dlt(n(t.margem), n(comp.margem))}</>} accent={n(t.margem) >= 0 ? 'emerald' : 'rose'} icon={<TrendingUp size={18} />} />
        <Kpi label="Margem %" value={`${margemPct.toFixed(1)}%`} sub="sobre a receita" accent={margemPct >= 15 ? 'emerald' : margemPct >= 8 ? 'amber' : 'rose'} icon={<Percent size={18} />} />
        <Kpi label="Custos do período" value={brl(n(t.taxa) + n(t.custo) + n(t.imposto))} sub={`taxa ${brl(t.taxa)} · custo ${brl(t.custo)} · imposto ${brl(t.imposto)}`} accent="amber" icon={<Receipt size={18} />} />
      </div>

      {/* QUEBRA DA MARGEM (cascata simples) */}
      <Card className="p-5">
        <SectionTitle right={<span className="text-xs text-slate-500">cobertura de custo {num(t.cob_custo)}%</span>}>Como a receita vira margem</SectionTitle>
        <div className="space-y-2">
          {[
            { l: 'Receita (produtos)', v: n(t.receita), tone: 'text-white', bar: '#6474ff' },
            { l: '− Taxa marketplace', v: -n(t.taxa), tone: 'text-rose-300', bar: '#ff6a3d' },
            { l: '− Custo dos produtos', v: -n(t.custo), tone: 'text-rose-300', bar: '#f59e0b' },
            { l: '− Imposto (regime da loja)', v: -n(t.imposto), tone: 'text-rose-300', bar: '#f43f5e' },
            { l: '= Margem de contribuição', v: n(t.margem), tone: 'text-emerald-300 font-bold', bar: '#22c55e' },
          ].map((row, i) => {
            const w = recT > 0 ? Math.min(100, (Math.abs(row.v) / recT) * 100) : 0
            return (
              <div key={i} className="flex items-center gap-3">
                <div className="w-48 shrink-0 text-sm text-slate-300">{row.l}</div>
                <div className="h-4 flex-1 overflow-hidden rounded bg-white/5"><div className="h-full rounded" style={{ width: `${w}%`, background: row.bar }} /></div>
                <div className={`w-28 shrink-0 text-right text-sm ${row.tone}`}>{brl(row.v)}</div>
              </div>
            )
          })}
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          Taxa estimada pela regra de cada canal (Shopee 20% + taxa fixa por faixa · ML 13% · TikTok 10% + PTE 6%). Custo real do Sankhya (cobertura {num(t.cob_custo)}%). Imposto pelo regime (Nitron 27,25% / Mundo UD 8%). Frete informado no período: {brl(d.frete)} (fora da margem — varia quem paga).
        </p>
      </Card>

      {/* POR CANAL + POR LOJA */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>Margem por canal</SectionTitle>
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={canalChart}>
              <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: 'rgba(255,255,255,.04)' }} contentStyle={{ background: '#121829', border: '1px solid rgba(255,255,255,.08)', borderRadius: 12 }} formatter={(v: any, _n: any, p: any) => [`${brl(v)} · ${mpct(p.payload.margem, p.payload.receita).toFixed(1)}%`, 'Margem']} />
              <Bar dataKey="margem" radius={[8, 8, 0, 0]}>{canalChart.map((e: any, i: number) => <Cell key={i} fill={e.c} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="mt-2 space-y-1">
            {(d.canais || []).map((ch: any) => (
              <div key={ch.mk} className="flex items-center gap-2 text-sm">
                <span className="h-2 w-2 rounded-full" style={{ background: (CANAL[ch.mk] || { c: '#64748b' }).c }} />
                <span className="flex-1 text-slate-300">{(CANAL[ch.mk] || { l: ch.mk }).l}</span>
                <span className="text-slate-400">{brl(ch.receita)}</span>
                <span className={`w-16 text-right font-semibold ${n(ch.margem) >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{brl(ch.margem)}</span>
                <Badge tone={mpct(ch.margem, ch.receita) >= 15 ? 'green' : mpct(ch.margem, ch.receita) >= 8 ? 'amber' : 'red'}>{mpct(ch.margem, ch.receita).toFixed(0)}%</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle>Resultado por loja</SectionTitle>
          <div className="space-y-2">
            {(d.lojas || []).map((l: any) => {
              const p = mpct(l.margem, l.receita)
              return (
                <div key={l.loja} className="rounded-xl bg-white/[.03] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{l.loja}</span>
                    <Badge tone={p >= 15 ? 'green' : p >= 8 ? 'amber' : 'red'}>{p.toFixed(1)}% margem</Badge>
                  </div>
                  <div className="mt-1 flex items-end justify-between">
                    <span className="text-xs text-slate-500">receita {brl(l.receita)} · {num(l.pedidos)} pedidos</span>
                    <span className={`text-lg font-extrabold ${n(l.margem) >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{brl(l.margem)}</span>
                  </div>
                </div>
              )
            })}
          </div>
          <p className="mt-3 text-[11px] text-slate-500">Margem de contribuição = o que sobra para pagar frete, estrutura, marketing e lucro. Abaixo de ~8% o canal/produto está apertado.</p>
        </Card>
      </div>

      {/* PIORES SKUs */}
      {(d.piores_margem || []).length > 0 && (
        <Card className="p-5">
          <SectionTitle right={<span className="text-xs text-slate-500">corrigir preço / custo / tirar do ar</span>}><span className="inline-flex items-center gap-1"><AlertTriangle size={13} className="text-rose-300" /> Produtos que mais drenam margem no período</span></SectionTitle>
          <div className="space-y-1">
            {d.piores_margem.filter((p: any) => n(p.margem) < n(p.receita) * 0.08).map((p: any, i: number) => (
              <div key={i} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/[.03]">
                <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{p.titulo}</span>
                <span className="shrink-0 text-xs text-slate-400">{num(p.un)} un · {brl(p.receita)}</span>
                <span className={`shrink-0 w-24 text-right text-sm font-bold ${n(p.margem) < 0 ? 'text-rose-400' : 'text-amber-400'}`}>{brl(p.margem)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Margem de contribuição negativa ou abaixo de 8% da receita. Abrir no Raio-X (Inteligência) para decidir preço, custo ou pausa.</p>
        </Card>
      )}
    </div>
  )
}
