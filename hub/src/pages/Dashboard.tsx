import { useEffect, useState } from 'react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, PieChart, Pie,
} from 'recharts'
import { DollarSign, ShoppingCart, Boxes, CheckCircle2, AlertTriangle, Star } from 'lucide-react'
import { api } from '../lib/api'
import { brl, num, pct } from '../lib/format'
import { Card, Kpi, Badge, Spinner, SectionTitle } from '../components/ui'

const COLORS = ['#6474ff', '#22c55e', '#f59e0b', '#38bdf8', '#f43f5e']

export function Dashboard({ onPend }: { onPend: (n: number) => void }) {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    api.dashboard().then((r) => { setD(r); onPend(r.pendentes?.n || 0) }).catch((e) => setErr(e.message))
  }, [])

  if (err) return <div className="card p-6 text-rose-400">Erro: {err}</div>
  if (!d) return <Spinner label="Puxando dados ao vivo…" />

  const v = d.vendas
  const ticket = v.pedidos ? Number(v.receita) / Number(v.pedidos) : 0
  const canais = [
    { name: 'Mercado Livre', value: Number(v.ml) },
    { name: 'Shopee', value: Number(v.shopee) },
  ]
  const empresas = [
    { name: 'Mundo UD', value: Number(v.mundoud) },
    { name: 'Nitron', value: Number(v.nitron) },
  ]
  const abc = (d.abc || []).map((a: any) => ({ name: `Classe ${a.classe}`, receita: Number(a.receita), n: a.n }))
  const anunciosAtivos = (d.reputacao || []).reduce((s: number, r: any) => s + (Number(r.ativos) || 0), 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Visão geral</h1>
        <p className="text-sm text-slate-400">Dados ao vivo do hub · Nitron + Mundo UD</p>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Receita (base)" value={brl(v.receita)} sub={`${num(v.qtd)} unidades vendidas`} accent="emerald" icon={<DollarSign size={18} />} />
        <Kpi label="Pedidos" value={num(v.pedidos)} sub={`Ticket médio ${brl(ticket)}`} accent="sky" icon={<ShoppingCart size={18} />} />
        <Kpi label="Anúncios ativos" value={anunciosAtivos ? num(anunciosAtivos) : '—'} sub="ML · Nitron + Mundo UD" accent="brand" icon={<Boxes size={18} />} />
        <Kpi label="Aprovações pendentes" value={num(d.pendentes?.n)} sub={`${brl(d.pendentes?.impacto)} em impacto`} accent="amber" icon={<CheckCircle2 size={18} />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <SectionTitle>Curva ABC — receita por classe</SectionTitle>
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={abc} margin={{ left: 10, right: 10 }}>
              <XAxis dataKey="name" stroke="#64748b" fontSize={12} tickLine={false} axisLine={false} />
              <YAxis stroke="#64748b" fontSize={11} tickFormatter={(x) => brl(x)} tickLine={false} axisLine={false} width={70} />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,.04)' }}
                contentStyle={{ background: '#121829', border: '1px solid rgba(255,255,255,.08)', borderRadius: 12, color: '#fff' }}
                formatter={(val: any, _n, p: any) => [`${brl(val)} · ${p.payload.n} SKUs`, 'Receita']}
              />
              <Bar dataKey="receita" radius={[8, 8, 0, 0]}>
                {abc.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card className="p-5">
          <SectionTitle>Vendas por canal</SectionTitle>
          <div className="flex items-center">
            <ResponsiveContainer width="55%" height={170}>
              <PieChart>
                <Pie data={canais} dataKey="value" innerRadius={42} outerRadius={64} paddingAngle={3} stroke="none">
                  {canais.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: '#121829', border: '1px solid rgba(255,255,255,.08)', borderRadius: 12 }} formatter={(x: any) => num(x)} />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-2 text-sm">
              {canais.map((c, i) => (
                <div key={c.name} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLORS[i] }} />
                  <span className="text-slate-300">{c.name}</span>
                  <span className="ml-auto font-semibold text-white">{num(c.value)}</span>
                </div>
              ))}
              <div className="mt-2 border-t border-white/5 pt-2 text-xs text-slate-400">
                Mundo UD {num(empresas[0].value)} · Nitron {num(empresas[1].value)}
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>Reputação das contas</SectionTitle>
          <div className="space-y-3">
            {(d.reputacao || []).map((r: any) => (
              <div key={r.loja} className="flex items-center gap-3 rounded-xl bg-white/[.03] p-3">
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-brand-500/15 text-brand-300"><Star size={16} /></div>
                <div>
                  <div className="font-semibold text-white">{r.loja}</div>
                  <div className="text-xs text-slate-400">{r.ativos != null ? `${num(r.ativos)} anúncios ativos` : 'sem dados no momento'}</div>
                </div>
                <div className="ml-auto flex items-center gap-2">
                  {r.delayed_rate != null && Number(r.delayed_rate) > 0.05 && (
                    <Badge tone="amber"><AlertTriangle size={12} /> atrasos {pct(r.delayed_rate)}</Badge>
                  )}
                  {r.claims_rate != null && <Badge tone={Number(r.claims_rate) > 0.03 ? 'red' : 'green'}>reclam. {pct(r.claims_rate)}</Badge>}
                  <LevelDot level={r.level} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle right={<span className="text-xs text-slate-500">por receita</span>}>Top produtos</SectionTitle>
          <div className="space-y-1.5">
            {(d.top || []).slice(0, 7).map((t: any, i: number) => (
              <div key={t.referencia} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/[.03]">
                <span className="w-5 text-center text-xs font-bold text-slate-500">{i + 1}</span>
                <div className="min-w-0">
                  <div className="truncate text-sm text-slate-200">{t.titulo || t.referencia}</div>
                  <div className="text-[11px] text-slate-500">{t.referencia} · {num(t.pedidos)} pedidos</div>
                </div>
                <div className="ml-auto font-semibold text-white">{brl(t.receita)}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

function LevelDot({ level }: { level: string | null }) {
  const map: Record<string, string> = {
    '5_green': '#22c55e', '4_light_green': '#84cc16', '3_yellow': '#f59e0b', '2_orange': '#fb923c', '1_red': '#f43f5e',
  }
  const c = level ? map[level] || '#64748b' : '#64748b'
  return <span className="inline-flex items-center gap-1.5 text-xs text-slate-300"><span className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{level ? level.replace(/_/g, ' ') : '—'}</span>
}
