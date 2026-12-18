import { useEffect, useState } from 'react'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell, PieChart, Pie, AreaChart, Area,
} from 'recharts'
import { DollarSign, ShoppingCart, Boxes, CheckCircle2, AlertTriangle, Star, CalendarDays, Loader2 } from 'lucide-react'
import { api } from '../lib/api'
import { brl, num, pct } from '../lib/format'
import { Card, Kpi, Badge, Spinner, SectionTitle } from '../components/ui'

const COLORS = ['#6474ff', '#22c55e', '#f59e0b', '#38bdf8', '#f43f5e']

export function Dashboard({ onPend }: { onPend: (n: number) => void }) {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  const [sp, setSp] = useState<any>(null)
  const [per, setPer] = useState<Periodo>(() => lerPeriodo())
  const [pv, setPv] = useState<any>(null)
  const [pvErr, setPvErr] = useState('')
  const [pvLoad, setPvLoad] = useState(false)

  useEffect(() => {
    const [de, ate] = intervalo(per)
    if (per.p === 'custom' && (!de || !ate)) return
    localStorage.setItem('dash_periodo', JSON.stringify(per))
    setPvLoad(true); setPvErr('')
    let vivo = true
    api.vendas(de || undefined, ate || undefined)
      .then((r) => { if (vivo) setPv(r) })
      .catch((e) => { if (vivo) setPvErr(e.message) })
      .finally(() => { if (vivo) setPvLoad(false) })
    return () => { vivo = false }
  }, [per.p, per.de, per.ate])

  useEffect(() => {
    api.saudeShopee().then(setSp).catch((e) => setSp({ error: e.message }))
    api.dashboard().then((r) => { setD(r); onPend(r.pendentes?.n || 0) }).catch((e) => setErr(e.message))
  }, [])

  if (err) return <div className="card p-6 text-rose-400">Erro: {err}</div>
  if (!d) return <Spinner label="Puxando dados ao vivo…" />

  // números do período escolhido (hub-vendas); enquanto não chega, cai na base inteira do dashboard
  const v = d.vendas
  const a = pv?.atual
  const receita = a ? Number(a.receita) : Number(v.receita)
  const pedidos = a ? Number(a.pedidos) : Number(v.pedidos)
  const qtd = a ? Number(a.qtd) : Number(v.qtd)
  const ticket = pedidos ? receita / pedidos : 0
  // só compara se o período anterior está todo dentro da base (senão a comparação engana)
  const comp = pv && pv.anterior && pv.base && pv.anterior.de >= pv.base.de ? pv.anterior : null
  const MKN: Record<string, string> = { MERCADO_LIVRE: 'Mercado Livre', SHOPEE: 'Shopee', TIKTOK_SHOP: 'TikTok Shop' }
  const CORC: Record<string, string> = { 'Mercado Livre': '#6474ff', Shopee: '#22c55e', 'TikTok Shop': '#f59e0b' }
  const canais = (pv
    ? (pv.canal || []).map((c: any) => ({ name: MKN[c.mk] || c.mk, value: Number(c.qtd), receita: Number(c.receita) }))
    : [{ name: 'Mercado Livre', value: Number(v.ml) }, { name: 'Shopee', value: Number(v.shopee) }]
  ).map((c: any, i: number) => ({ ...c, cor: CORC[c.name] || COLORS[i % COLORS.length] }))
  const empresas = pv
    ? (pv.empresa || []).map((e: any) => ({ name: e.emp, value: Number(e.qtd) }))
    : [{ name: 'Mundo UD', value: Number(v.mundoud) }, { name: 'Nitron', value: Number(v.nitron) }]
  const abc = ((pv ? pv.abc : d.abc) || []).map((x: any) => ({ name: `Classe ${x.classe}`, receita: Number(x.receita), n: x.n }))
  const top = (pv ? pv.top : d.top) || []
  const serie = (pv?.serie || []).map((x: any) => ({ dia: x.dia, receita: Number(x.receita), pedidos: Number(x.pedidos) }))
  const anunciosAtivos = (d.reputacao || []).reduce((s: number, r: any) => s + (Number(r.ativos) || 0), 0)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Visão geral</h1>
        <p className="text-sm text-slate-400">Dados ao vivo do hub · Nitron + Mundo UD</p>
      </div>

      <FiltroPeriodo per={per} setPer={setPer} pv={pv} load={pvLoad} err={pvErr} />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Receita" value={brl(receita)} sub={<>{num(qtd)} unidades vendidas{comp && <Delta a={receita} b={Number(comp.receita)} />}</>} accent="emerald" icon={<DollarSign size={18} />} />
        <Kpi label="Pedidos" value={num(pedidos)} sub={<>Ticket médio {brl(ticket)}{comp && <Delta a={pedidos} b={Number(comp.pedidos)} />}</>} accent="sky" icon={<ShoppingCart size={18} />} />
        <Kpi label="Anúncios ativos" value={anunciosAtivos ? num(anunciosAtivos) : '—'} sub="ML · Nitron + Mundo UD" accent="brand" icon={<Boxes size={18} />} />
        <Kpi label="Aprovações pendentes" value={num(d.pendentes?.n)} sub={`${brl(d.pendentes?.impacto)} em impacto`} accent="amber" icon={<CheckCircle2 size={18} />} />
      </div>

      {serie.length > 1 && (
        <Card className="p-5">
          <SectionTitle right={<span className="text-xs text-slate-500">{comp ? `período anterior: ${brl(comp.receita)} · ${num(comp.pedidos)} pedidos` : ''}</span>}>Receita por dia</SectionTitle>
          <ResponsiveContainer width="100%" height={190}>
            <AreaChart data={serie} margin={{ left: 10, right: 10 }}>
              <defs>
                <linearGradient id="gRec" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6474ff" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#6474ff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="dia" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} tickFormatter={dataCurta} minTickGap={24} />
              <YAxis stroke="#64748b" fontSize={11} tickFormatter={(x) => brl(x)} tickLine={false} axisLine={false} width={70} />
              <Tooltip
                contentStyle={{ background: '#121829', border: '1px solid rgba(255,255,255,.08)', borderRadius: 12, color: '#fff' }}
                labelFormatter={(l: any) => dataLonga(l)}
                formatter={(val: any, _n, p: any) => [`${brl(val)} · ${num(p.payload.pedidos)} pedidos`, 'Receita']}
              />
              <Area isAnimationActive={false} type="monotone" dataKey="receita" stroke="#6474ff" strokeWidth={2} fill="url(#gRec)" />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
      )}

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
                  {canais.map((c: any, i: number) => <Cell key={i} fill={c.cor} />)}
                </Pie>
                <Tooltip contentStyle={{ background: '#121829', border: '1px solid rgba(255,255,255,.08)', borderRadius: 12 }} formatter={(x: any) => num(x)} />
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-2 text-sm">
              {canais.map((c: any, i: number) => (
                <div key={c.name} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.cor }} />
                  <span className="text-slate-300">{c.name}</span>
                  <span className="ml-auto pl-3 font-semibold text-white" title={c.receita != null ? brl(c.receita) : undefined}>{num(c.value)}</span>
                </div>
              ))}
              <div className="mt-2 border-t border-white/5 pt-2 text-xs text-slate-400">
                {empresas.map((e: any) => `${e.name} ${num(e.value)}`).join(' · ')}
                <div className="mt-0.5 text-[10px] text-slate-500">unidades vendidas</div>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>Reputação das contas</SectionTitle>
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Mercado Livre</div>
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
          <SaudeShopee d={sp} />
        </Card>

        <Card className="p-5">
          <SectionTitle right={<span className="text-xs text-slate-500">por receita</span>}>Top produtos</SectionTitle>
          <div className="space-y-1.5">
            {top.length === 0 && <div className="py-6 text-center text-sm text-slate-500">Sem vendas no período.</div>}
            {top.slice(0, 7).map((t: any, i: number) => (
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

// ---- Saúde das contas Shopee (account_health oficial da Shopee) ----
const NOTA: Record<number, { t: string; tone: string }> = {
  1: { t: 'Ruim', tone: 'red' }, 2: { t: 'Precisa melhorar', tone: 'amber' }, 3: { t: 'Bom', tone: 'green' }, 4: { t: 'Excelente', tone: 'green' },
}
const MET: Record<string, { n: string; dica: string }> = {
  response_rate: { n: 'Resposta no chat', dica: 'Responda o chat em até 12 h' },
  saturday_shipment_rate: { n: 'Envio aos sábados', dica: 'Despache pedidos também aos sábados' },
  avg_preparation_time_ps: { n: 'Tempo de preparo', dica: 'Despache em menos de 1 dia útil' },
  late_shipment_rate: { n: 'Envio atrasado', dica: 'Despache dentro do prazo' },
  non_fulfillment_rate: { n: 'Pedidos não cumpridos', dica: 'Evite cancelar por falta de estoque' },
  cancellation_rate: { n: 'Cancelamentos', dica: 'Mantenha o estoque da Shopee em dia' },
  return_refund_rate: { n: 'Devoluções', dica: 'Revise fotos e medidas dos anúncios' },
  shop_rating: { n: 'Nota da loja', dica: 'Peça avaliação e resolva reclamações' },
  pre_order_listing_rate: { n: 'Anúncios em pré-venda', dica: 'Reduza anúncios com prazo estendido' },
  severe_listing_violations: { n: 'Violações graves', dica: 'Corrija os anúncios apontados pela Shopee' },
  other_listing_violations: { n: 'Outras violações', dica: 'Corrija os anúncios apontados pela Shopee' },
}
function fmtMet(v: number, u: number) {
  if (u === 2) return `${String(Math.round(v * 10) / 10).replace('.', ',')}%`
  if (u === 4) return `${String(Math.round(v * 100) / 100).replace('.', ',')} dia${v === 1 ? '' : 's'}`
  return String(Math.round(v * 100) / 100).replace('.', ',')
}
const COMP: Record<string, string> = { '<': '<', '<=': '≤', '>': '>', '>=': '≥' }
// metrica que ainda passa mas ja esta a 75%+ do limite maximo
const perto = (m: any) => (m.meta.comp === '<' || m.meta.comp === '<=') && Number(m.meta.valor) > 0 && Number(m.atual) >= 0.75 * Number(m.meta.valor)
function passa(v: number, comp: string, alvo: number) {
  return comp === '<' ? v < alvo : comp === '<=' ? v <= alvo : comp === '>' ? v > alvo : comp === '>=' ? v >= alvo : true
}

function SaudeShopee({ d }: { d: any }) {
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        Shopee
        <a href="https://seller.shopee.com.br/portal/accounthealth/home" target="_blank" rel="noreferrer" className="ml-auto normal-case tracking-normal text-brand-300 hover:underline">Abrir Saúde da Conta na Shopee ↗</a>
      </div>
      {!d && <div className="rounded-xl bg-white/[.03] p-3 text-xs text-slate-400">Consultando a Shopee…</div>}
      {d?.error && <div className="rounded-xl bg-white/[.03] p-3 text-xs text-rose-300">Não foi possível ler a Shopee: {d.error}</div>}
      <div className="space-y-3">
        {(d?.contas || []).map((c: any) => {
          const mets = (c.metricas || []).filter((m: any) => m.pai === 0 && m.atual != null && m.meta && MET[m.nome])
            .map((m: any) => ({ ...m, ok: passa(Number(m.atual), m.meta.comp, Number(m.meta.valor)) }))
          const ruins = mets.filter((m: any) => !m.ok), boas = mets.filter((m: any) => m.ok)
          const nota = NOTA[c.nota] || null
          const pts = c.pontos ? Object.values(c.pontos).reduce((a: number, x: any) => a + (Number(x) || 0), 0) as number : null
          return (
            <div key={c.shop_id} className="rounded-xl bg-white/[.03] p-3">
              <div className="flex items-center gap-3">
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-orange-500/15 text-orange-300"><Star size={16} /></div>
                <div>
                  <div className="font-semibold text-white">{c.loja}{c.nome && c.nome !== c.loja && <span className="ml-1.5 text-xs font-normal text-slate-500">{c.nome}</span>}</div>
                  <div className="text-xs text-slate-400">{c.ativos != null ? `${num(c.ativos)} anúncios ativos` : 'anúncios: sem dados'}{c.status && c.status !== 'NORMAL' && <span className="ml-1 text-rose-300">· loja {c.status}</span>}</div>
                </div>
                <div className="ml-auto flex items-center gap-2">
                  {pts != null && pts > 0 && <Badge tone="red">{pts} pts de penalidade</Badge>}
                  {(c.punicoes || []).length > 0 && <Badge tone="red">{c.punicoes.length} punição ativa</Badge>}
                  {nota ? <Badge tone={nota.tone}>{nota.tone === 'amber' && <AlertTriangle size={12} />} {nota.t}</Badge> : <Badge>sem nota</Badge>}
                </div>
              </div>
              {c.erro && <div className="mt-2 text-xs text-rose-300">Shopee respondeu: {c.erro}</div>}
              {ruins.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {ruins.map((m: any) => (
                    <div key={m.id} className="flex items-center gap-2 rounded-lg bg-rose-500/[.07] px-2.5 py-1.5 text-xs">
                      <span className="whitespace-nowrap font-semibold text-rose-300">{MET[m.nome].n}</span>
                      <span className="whitespace-nowrap font-semibold text-white">{fmtMet(Number(m.atual), m.unidade)}</span>
                      <span className="whitespace-nowrap text-slate-500">meta {COMP[m.meta.comp] || m.meta.comp} {fmtMet(Number(m.meta.valor), m.unidade)}</span>
                      <span className="ml-auto truncate text-right text-slate-400" title={MET[m.nome].dica}>{MET[m.nome].dica}</span>
                    </div>
                  ))}
                </div>
              )}
              {boas.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {boas.map((m: any) => (
                    <span key={m.id} title={`meta ${COMP[m.meta.comp] || m.meta.comp} ${fmtMet(Number(m.meta.valor), m.unidade)}`}
                      className={`rounded-md px-2 py-0.5 text-[11px] ${perto(m) ? 'bg-amber-500/10 text-amber-300' : 'bg-emerald-500/10 text-emerald-300'}`}>
                      {MET[m.nome].n} {fmtMet(Number(m.atual), m.unidade)}{perto(m) && ` · perto do limite (${COMP[m.meta.comp] || m.meta.comp} ${fmtMet(Number(m.meta.valor), m.unidade)})`}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---- Filtro de período (Visão geral) ----
type Periodo = { p: '7d' | '30d' | 'mes' | 'mespass' | 'tudo' | 'custom'; de?: string; ate?: string }
const PRESETS: { p: Periodo['p']; t: string }[] = [
  { p: '7d', t: 'Últimos 7 dias' }, { p: '30d', t: 'Últimos 30 dias' }, { p: 'mes', t: 'Este mês' },
  { p: 'mespass', t: 'Mês passado' }, { p: 'tudo', t: 'Toda a base' },
]
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function intervalo(per: Periodo): [string | null, string | null] {
  const h = new Date(); const hoje = iso(h)
  const menos = (n: number) => { const x = new Date(h); x.setDate(x.getDate() - n); return iso(x) }
  // 7 e 30 dias = dias completos (até ontem), para a comparação com o período anterior ser justa
  if (per.p === '7d') return [menos(7), menos(1)]
  if (per.p === '30d') return [menos(30), menos(1)]
  if (per.p === 'mes') return [iso(new Date(h.getFullYear(), h.getMonth(), 1)), hoje]
  if (per.p === 'mespass') return [iso(new Date(h.getFullYear(), h.getMonth() - 1, 1)), iso(new Date(h.getFullYear(), h.getMonth(), 0))]
  if (per.p === 'custom') return [per.de || null, per.ate || null]
  return [null, null]
}
function lerPeriodo(): Periodo {
  try { const x = JSON.parse(localStorage.getItem('dash_periodo') || ''); if (x && x.p) return x } catch { /* padrão */ }
  return { p: '30d' }
}
const dataCurta = (s: string) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '')
const dataLonga = (s: string) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '')

function Delta({ a, b }: { a: number; b: number }) {
  if (!b) return null
  const d = (a - b) / b
  const up = d >= 0
  return <span className={`ml-1.5 font-semibold ${up ? 'text-emerald-400' : 'text-rose-400'}`} title="comparado ao período anterior de mesmo tamanho">{up ? '▲' : '▼'} {pct(Math.abs(d))}</span>
}

function FiltroPeriodo({ per, setPer, pv, load, err }: { per: Periodo; setPer: (p: Periodo) => void; pv: any; load: boolean; err: string }) {
  const [de0, ate0] = intervalo(per)
  const [de, setDe] = useState(per.de || de0 || '')
  const [ate, setAte] = useState(per.ate || ate0 || '')
  const min = pv?.base?.de || '2026-06-09'
  const max = iso(new Date())
  const aplicar = (d1: string, d2: string) => { if (d1 && d2) setPer({ p: 'custom', de: d1 <= d2 ? d1 : d2, ate: d1 <= d2 ? d2 : d1 }) }
  return (
    <div className="card flex flex-wrap items-center gap-2 p-3">
      <CalendarDays size={16} className="ml-1 text-slate-400" />
      {PRESETS.map((x) => (
        <button key={x.p} onClick={() => { setPer({ p: x.p }); const [a, b] = intervalo({ p: x.p }); if (a && b) { setDe(a); setAte(b) } }}
          className={`rounded-lg px-3 py-1.5 text-sm transition ${per.p === x.p ? 'bg-brand-500 text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>{x.t}</button>
      ))}
      <div className={`flex items-center gap-1.5 rounded-lg px-2 py-1 ${per.p === 'custom' ? 'bg-brand-500/15 ring-1 ring-brand-500/40' : 'bg-white/5'}`}>
        <span className="text-xs text-slate-400">De</span>
        <input type="date" value={de} min={min} max={max} onChange={(e) => { setDe(e.target.value); aplicar(e.target.value, ate) }}
          className="rounded-md bg-transparent px-1 py-0.5 text-sm text-white [color-scheme:dark] focus:outline-none" />
        <span className="text-xs text-slate-400">até</span>
        <input type="date" value={ate} min={min} max={max} onChange={(e) => { setAte(e.target.value); aplicar(de, e.target.value) }}
          className="rounded-md bg-transparent px-1 py-0.5 text-sm text-white [color-scheme:dark] focus:outline-none" />
      </div>
      <div className="ml-auto flex items-center gap-2 text-xs text-slate-400">
        {load && <Loader2 size={14} className="animate-spin" />}
        {err ? <span className="text-rose-300">Erro ao filtrar: {err}</span>
          : pv && <span>{dataLonga(pv.de)} a {dataLonga(pv.ate)} · {pv.dias} dia{pv.dias === 1 ? '' : 's'}{pv.base && pv.de <= pv.base.de && <span className="text-slate-500"> · base começa em {dataLonga(pv.base.de)}</span>}</span>}
      </div>
    </div>
  )
}
