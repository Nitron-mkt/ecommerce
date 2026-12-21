import { useEffect, useState } from 'react'
import { ResponsiveContainer, BarChart, Bar, XAxis, Tooltip, Cell } from 'recharts'
import { TrendingUp, Bot, Star, AlertTriangle, Zap, Activity, Trophy, Lightbulb, RefreshCw, Target, ArrowUpRight, ArrowDownRight, Pin, Radar, Package, Gauge, Search, X } from 'lucide-react'
import { api } from '../lib/api'
import { brl, num, pct, timeAgo } from '../lib/format'
import { Card, Badge, Kpi, Spinner, SectionTitle } from '../components/ui'
import { useFiltro, mkNome } from '../lib/filtro'

const CANAL: Record<string, { l: string; c: string }> = {
  MERCADO_LIVRE: { l: 'Mercado Livre', c: '#f2c14e' }, SHOPEE: { l: 'Shopee', c: '#ff6a3d' }, TIKTOK_SHOP: { l: 'TikTok', c: '#22d3ee' },
}
const AGE: Record<string, string> = { tecnico: '🔧', anuncios: '📝', criativo: '🎨', preco: '🏷️', estoque: '📦' }
const LVL: Record<string, string> = { '5_green': '#22c55e', '4_light_green': '#84cc16', '3_yellow': '#f59e0b', '2_orange': '#fb923c', '1_red': '#f43f5e' }
const stTone: Record<string, string> = { pendente: 'amber', aprovada: 'green', executada: 'green', dispensada: 'slate' }
const causaCor: Record<string, string> = { 'Expectativa / arrependimento': '#6474ff', 'Diferente do anúncio': '#f59e0b', 'Avaria no transporte': '#38bdf8', 'Entrega (não recebido)': '#f43f5e', 'Qualidade / defeito': '#f43f5e', 'Outros': '#64748b' }

// para onde cada alerta do radar leva: a tela e o filtro onde o problema se resolve
function destino(a: any): { tab?: string; p?: any; url?: string; secao?: string; rot: string; extra?: { tab: string; p: any; rot: string } } {
  const lj = /^(Nitron|Mundo UD)\s*:/i.exec(a.titulo || '')?.[1]
  const loja = lj ? (lj.toLowerCase() === 'nitron' ? 'Nitron' : 'Mundo UD') : 'todas'
  const origem = a.titulo
  const t = String(a.titulo || '').toLowerCase()
  if (a.cat === 'sac') return { tab: 'sac', p: { aba: 'perguntas', loja, origem }, rot: 'Responder perguntas' }
  if (a.cat === 'reputacao') return { secao: 'sec-reclamacoes', rot: 'Ver as causas (60 dias)', extra: { tab: 'sac', p: { aba: 'reclamacoes', loja, origem }, rot: 'Reclamações abertas' } }
  if (a.cat === 'margem') return { tab: 'precificacao', p: { sit: 'prejuizo', origem }, rot: 'Corrigir preços' }
  if (a.cat === 'concorrencia') return { tab: 'precificacao', p: { sit: 'todos', canal: 'ML', origem }, rot: 'Ver concorrente e preço' }
  if (a.cat === 'estoque') return { tab: 'logistica', p: { sit: 'ruptura', origem }, rot: 'Ver o que repor' }
  if (a.cat === 'logistica' && t.includes('atrasad')) return { url: 'https://www.mercadolivre.com.br/vendas/omni/lista', rot: 'Abrir vendas no ML ↗' }
  if (a.aba && a.aba !== 'inteligencia') return { tab: a.aba, p: { origem }, rot: 'Resolver' }
  return { rot: 'Ver detalhes' }
}

export function Inteligencia({ ir }: { ir?: (t: any, p: any) => void } = {}) {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  const [rec, setRec] = useState<any>(null)
  const [recLoad, setRecLoad] = useState(false)
  const [bb, setBb] = useState<any>(null)
  const [coleta, setColeta] = useState<{ rodando: boolean; feito: number; resta: number } | null>(null)
  const [scrape, setScrape] = useState<any>(null)
  const [radar, setRadar] = useState<any>(null)
  const [meta, setMeta] = useState<any>(null)
  const [metaIn, setMetaIn] = useState('')
  const [skuQ, setSkuQ] = useState('')
  const [skuHits, setSkuHits] = useState<any[]>([])
  const [skuData, setSkuData] = useState<any>(null)
  const [skuLoad, setSkuLoad] = useState(false)

  const f = useFiltro()
  const [it, setIt] = useState<any>(null) // números de vendas do período e canal escolhidos (hub-vendas?r=intel)
  useEffect(() => { api.intelPanorama().then(setD).catch((e) => setErr(e.message)) }, [])
  useEffect(() => { let vivo = true; setIt(null); api.vendas(f.de || undefined, f.ate || undefined, f.mk, 'intel').then((r) => { if (vivo) setIt(r) }).catch(() => {}); return () => { vivo = false } }, [f.de, f.ate, f.mk])
  useEffect(() => { api.concoStatus().then(setBb).catch(() => {}) }, [])
  useEffect(() => { api.scrapeStatus().then(setScrape).catch(() => {}) }, [])
  useEffect(() => { api.cmdRadar().then(setRadar).catch(() => {}) }, [])
  useEffect(() => { api.cmdMeta().then(setMeta).catch(() => {}) }, [])

  useEffect(() => {
    if (skuQ.trim().length < 2) { setSkuHits([]); return }
    const t = setTimeout(() => { api.cmdBuscaref(skuQ).then((r) => setSkuHits(r.itens || [])).catch(() => {}) }, 300)
    return () => clearTimeout(t)
  }, [skuQ])

  async function abrirSku(ref: string, titulo: string) {
    setSkuLoad(true); setSkuData({ ref, titulo }); setSkuHits([]); setSkuQ('')
    try { const d2 = await api.cmdSku(ref); setSkuData(d2) } catch (e: any) { setSkuData({ error: e.message }) }
    setSkuLoad(false)
  }
  async function salvarMeta() {
    const v = Number(metaIn.replace(/[^\d]/g, '')); if (!v) return
    const m = await api.cmdMetaSet(v); setMeta(m); setMetaIn('')
  }

  function carregarReclam() {
    setRecLoad(true)
    api.inteligencia().then(setRec).catch((e) => setRec({ error: e.message })).finally(() => setRecLoad(false))
  }

  async function coletarConco() {
    setColeta({ rodando: true, feito: 0, resta: 0 })
    let feito = 0
    try {
      for (let i = 0; i < 20; i++) {
        const r = await api.concoColetar(140)
        feito += Number(r.processados || 0)
        setColeta({ rodando: true, feito, resta: Number(r.restantes || 0) })
        if (r.fim || r.rate_limited) break
      }
      const s = await api.concoStatus(); setBb(s)
    } catch (e: any) { /* silencioso: mantém o que já coletou */ }
    setColeta((c) => (c ? { ...c, rodando: false } : null))
  }

  if (err) return <div className="card p-6 text-rose-400">Erro: {err}</div>
  if (!d) return <Spinner label="Montando o panorama…" />

  // crescimento, vendas/dia, ABC e previsão seguem o filtro global (período + canal)
  const wow = (it?.crescimento || []).map((w: any) => ({ mp: w.mk, atual: Number(w.atual), ant: Number(w.ant), var: w.var }))
  const dias = (it?.dias_canal || []).map((x: any) => ({ dia: `${x.dia.slice(8, 10)}/${x.dia.slice(5, 7)}`, ML: Number(x.ml), Shopee: Number(x.shopee), TikTok: Number(x.tiktok) }))
  const mlOk = f.mk === 'todos' || f.mk === 'ML'
  const verBar = (k: string) => f.mk === 'todos' || (k === 'ML' && f.mk === 'ML') || (k === 'Shopee' && f.mk === 'Shopee') || (k === 'TikTok' && f.mk === 'TikTok')
  // alertas do radar que vêm do Mercado Livre (perguntas, reputação, envios, catálogo) somem quando o filtro é outro canal
  const alertaML = (a: any) => ['sac', 'reputacao', 'logistica', 'concorrencia'].includes(a.cat)
  const alertas = (radar?.alertas || []).filter((a: any) => mlOk || !alertaML(a))
  const perTxt = `${f.mk === 'todos' ? 'todos os canais' : mkNome(f.mk)} · ${f.rotulo}`
  const sq = d.squad || {}
  const abc = ((it ? it.abc : d.abc) || []).map((a: any) => ({ name: `Classe ${a.classe}`, receita: Number(a.receita), n: a.n }))
  const ABCCOLORS = ['#6474ff', '#22c55e', '#f59e0b']
  const conco = d.concorrencia || {}
  const prev = it?.previsao || {}

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Inteligência · comando da operação</h1>
        <p className="text-sm text-slate-400">Crescimento, squad ao vivo, o que fazer agora, concorrência, previsão de demanda, reputação e reclamações — num lugar só</p>
      </div>

      {/* APONTAMENTO: motor de prospecção/raspagem paga via Apify (some quando ligado) */}
      {scrape && scrape.ligado === false && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/[.07] p-4">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-500/15 text-amber-300"><Pin size={16} /></div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-amber-200">A ligar — motor de prospecção/raspagem paga (Apify)</div>
            <p className="mt-0.5 text-[13px] text-amber-100/70">
              O preço de 3 rivais fora do catálogo e a descoberta de afiliados dependem do motor pago via Apify, hoje <b>armado e desligado</b>. Para ligar: reconectar o Apify (/mcp) ou definir o actor em <code className="rounded bg-black/30 px-1">hub_config_kv.conco_scrape_actor</code>. Depois roda sob demanda (botão) com teto de gasto. <span className="text-amber-200/60">Este aviso some sozinho quando o motor for ligado.</span>
            </p>
          </div>
          <Badge tone="amber">pendente</Badge>
        </div>
      )}

      {/* RADAR — o que mudou / exige ação */}
      <div>
        <SectionTitle right={radar?.gerado_em ? <span className="text-xs text-slate-500">varrido há {timeAgo(radar.gerado_em)}</span> : null}><span className="inline-flex items-center gap-1"><Radar size={14} className="text-brand-300" /> Radar — o que exige ação agora</span></SectionTitle>
        {!radar && <div className="card p-4 text-sm text-slate-500">Varrendo a operação…</div>}
        {radar && alertas.length === 0 && <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[.06] p-4 text-sm text-emerald-300">Tudo sob controlo — nenhum alerta crítico agora.</div>}
        {radar && !mlOk && (radar.alertas || []).length > alertas.length && <div className="mb-2 text-xs text-slate-500">{(radar.alertas || []).length - alertas.length} alerta(s) do Mercado Livre escondido(s) pelo filtro de canal.</div>}
        {radar && alertas.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {alertas.map((a: any, i: number) => {
              const sevC = a.sev === 'alto' ? '#f43f5e' : a.sev === 'medio' ? '#f59e0b' : '#64748b'
              const dst = destino(a)
              const clicar = () => { if (dst.url) window.open(dst.url, '_blank', 'noopener'); else if (dst.secao) { document.getElementById(dst.secao)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); if (!rec && !recLoad) carregarReclam() } else if (dst.tab && ir) ir(dst.tab, dst.p); }
              return (
                <button key={i} onClick={clicar} disabled={!dst.url && !dst.tab && !dst.secao} title={dst.url ? 'Abre o Mercado Livre em outra aba (a cabine ainda não lista os envios)' : undefined}
                  className="group flex items-start gap-3 rounded-xl border p-3 text-left transition hover:brightness-125 disabled:cursor-default" style={{ borderColor: sevC + '44', background: sevC + '0f' }}>
                  <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ background: sevC + '22', color: sevC }}><AlertTriangle size={14} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-100">{a.titulo}</div>
                    <div className="text-[12px] text-slate-400">{a.detalhe}</div>
                    {(dst.url || dst.tab || dst.secao) && <div className="mt-1.5 flex flex-wrap gap-1.5"><span className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-0.5 text-[12px] font-semibold text-white group-hover:bg-white/20">{dst.rot}{!dst.url && (dst.secao ? ' ↓' : ' →')}</span>
                      {dst.extra && <span role="button" onClick={(e) => { e.stopPropagation(); ir && ir(dst.extra!.tab, dst.extra!.p) }} className="inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold text-slate-300 ring-1 ring-white/15 hover:bg-white/10 hover:text-white">{dst.extra.rot} →</span>}</div>}
                  </div>
                  <Badge tone={a.sev === 'alto' ? 'red' : 'amber'}>{a.cat}</Badge>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* METAS & RITMO */}
      {meta && !meta.error && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SectionTitle><span className="inline-flex items-center gap-1"><Gauge size={13} className="text-brand-300" /> Metas & ritmo — mês corrente</span></SectionTitle>
            <div className="flex items-center gap-2">
              <input value={metaIn} onChange={(e) => setMetaIn(e.target.value)} placeholder={meta.meta ? `meta: ${brl(meta.meta)}` : 'definir meta R$'} className="w-36 rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-sm text-white placeholder:text-slate-500" />
              <button onClick={salvarMeta} className="btn-ghost text-xs">Salvar meta</button>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl bg-white/[.03] p-3"><div className="text-[11px] text-slate-500">faturado no mês</div><div className="text-xl font-extrabold text-white">{brl(meta.mtd)}</div><div className="text-[10px] text-slate-500">{num(meta.pedidos)} pedidos · dia {meta.dia}/{meta.dias_mes}</div></div>
            <div className="rounded-xl bg-white/[.03] p-3"><div className="text-[11px] text-slate-500">projeção fim do mês</div><div className="text-xl font-extrabold text-brand-300">{brl(meta.projecao)}</div><div className="text-[10px] text-slate-500">mês anterior: {brl(meta.mes_anterior)}</div></div>
            <div className="rounded-xl bg-white/[.03] p-3"><div className="text-[11px] text-slate-500">meta</div><div className="text-xl font-extrabold text-white">{meta.meta ? brl(meta.meta) : '—'}</div><div className="text-[10px] text-slate-500">{meta.ating_meta != null ? `${(meta.ating_meta * 100).toFixed(0)}% atingido` : 'defina ao lado'}</div></div>
            <div className="rounded-xl bg-white/[.03] p-3"><div className="text-[11px] text-slate-500">ritmo vs meta</div><div className={`text-xl font-extrabold ${meta.ritmo_proj_meta == null ? 'text-slate-300' : meta.ritmo_proj_meta >= 1 ? 'text-emerald-400' : 'text-rose-400'}`}>{meta.ritmo_proj_meta != null ? `${(meta.ritmo_proj_meta * 100).toFixed(0)}%` : '—'}</div><div className="text-[10px] text-slate-500">projeção ÷ meta</div></div>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {(meta.canais || []).map((ch: any) => { const m = CANAL[ch.marketplace] || { l: ch.marketplace, c: '#64748b' }; return (
              <span key={ch.marketplace} className="inline-flex items-center gap-1.5 rounded-lg bg-white/[.03] px-2.5 py-1 text-xs text-slate-300"><span className="h-2 w-2 rounded-full" style={{ background: m.c }} />{m.l}: <b className="text-white">{brl(ch.v)}</b></span>
            ) })}
          </div>
        </Card>
      )}

      {/* CRESCIMENTO */}
      <div>
        <SectionTitle right={<span className="text-xs text-slate-500">{perTxt}</span>}>Crescimento — período vs anterior de mesmo tamanho (unidades)</SectionTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {wow.map((w: any) => {
            const meta = CANAL[w.mp] || { l: w.mp, c: '#64748b' }
            const up = Number(w.var) >= 0
            return (
              <Card key={w.mp} className="p-5">
                <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: meta.c }} /><span className="text-sm font-semibold text-slate-200">{meta.l}</span></div>
                <div className="mt-1.5 flex items-end gap-2">
                  <span className="text-2xl font-extrabold text-white">{num(w.atual)}</span>
                  {w.var != null ? <span className={`mb-1 text-sm font-bold ${up ? 'text-emerald-400' : 'text-rose-400'}`}>{up ? '+' : ''}{w.var}%</span> : <span className="mb-1 text-xs text-slate-500">sem base comparável</span>}
                </div>
                <div className="text-xs text-slate-500">período anterior: {num(w.ant)}</div>
              </Card>
            )
          })}
        </div>
      </div>

      {/* VENDAS/DIA */}
      {dias.length > 0 && (
        <Card className="p-5">
          <SectionTitle right={<span className="text-xs text-slate-500">{perTxt}</span>}>Vendas por dia (unidades · por canal)</SectionTitle>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={dias} margin={{ left: 0, right: 8, top: 8 }}>
              <XAxis dataKey="dia" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: 'rgba(255,255,255,.04)' }} contentStyle={{ background: '#121829', border: '1px solid rgba(255,255,255,.08)', borderRadius: 12 }} formatter={(v: any, n: any) => [num(v), n]} />
              {verBar('ML') && <Bar dataKey="ML" stackId="a" fill="#f2c14e" />}
              {verBar('Shopee') && <Bar dataKey="Shopee" stackId="a" fill="#ff6a3d" />}
              {verBar('TikTok') && <Bar dataKey="TikTok" stackId="a" fill="#22d3ee" radius={[6, 6, 0, 0]} />}
            </BarChart>
          </ResponsiveContainer>
          <div className="flex gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#f2c14e]" /> ML</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#ff6a3d]" /> Shopee</span>
            <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[#22d3ee]" /> TikTok</span>
          </div>
        </Card>
      )}

      {/* SQUAD AO VIVO */}
      <div>
        <SectionTitle right={<span className="text-xs text-slate-500">{num(sq.total?.pend)} na fila · {brl(sq.total?.impacto)}</span>}>Squad trabalhando — ao vivo</SectionTitle>
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="space-y-2 lg:col-span-1">
            {(sq.agentes || []).map((a: any) => (
              <Card key={a.agente} className="flex items-center gap-3 p-3">
                <div className="grid h-9 w-9 place-items-center rounded-lg bg-white/5 text-lg">{AGE[a.agente] || '🤖'}</div>
                <div><div className="text-sm font-semibold capitalize text-white">{a.agente}</div><div className="text-[11px] text-slate-500">{num(a.pendentes)} pendentes</div></div>
                <div className="ml-auto text-right"><div className="font-bold text-emerald-300">{brl(a.impacto)}</div><div className="text-[10px] text-slate-500">impacto</div></div>
              </Card>
            ))}
          </div>
          <Card className="p-4 lg:col-span-2">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400"><Activity size={13} className="text-brand-300" /> fluxo recente dos agentes</div>
            <div className="max-h-72 space-y-1 overflow-y-auto">
              {(sq.recentes || []).map((x: any) => (
                <div key={x.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-white/[.03]">
                  <span className="text-base">{AGE[x.agente] || '🤖'}</span>
                  <div className="min-w-0 flex-1"><div className="truncate text-slate-200">{x.titulo}</div><div className="text-[11px] text-slate-500">{x.agente} · {x.tipo} · {x.conta}</div></div>
                  {Number(x.impacto_rs) > 0 && <span className="shrink-0 text-xs font-semibold text-emerald-300">{brl(x.impacto_rs)}</span>}
                  <Badge tone={stTone[x.status] || 'slate'}>{x.status}</Badge>
                  <span className="shrink-0 text-[10px] text-slate-600">{timeAgo(x.criado_em)}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      {/* O QUE FAZER AGORA */}
      <Card className="p-5">
        <SectionTitle right={<span className="text-xs text-slate-500">decidir em Aprovações</span>}><span className="inline-flex items-center gap-1"><Zap size={13} className="text-amber-300" /> O que fazer agora — maior impacto</span></SectionTitle>
        <div className="space-y-1.5">
          {(sq.prioritarias || []).map((p: any, i: number) => (
            <div key={p.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/[.03]">
              <span className="w-5 text-center text-xs font-bold text-slate-500">{i + 1}</span>
              <div className="min-w-0 flex-1"><div className="truncate text-sm text-slate-200">{p.titulo}</div><div className="text-[11px] text-slate-500">{p.acao_sugerida} · {p.conta}</div></div>
              <span className="shrink-0 font-bold text-emerald-300">{brl(p.impacto_rs)}</span>
            </div>
          ))}
        </div>
      </Card>

      {/* REPUTAÇÃO + ABC */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle>Reputação & Buy Box{mlOk ? '' : ' (Mercado Livre)'}</SectionTitle>
          {!mlOk && <div className="mb-2 text-xs text-slate-500">A reputação e o Buy Box são do Mercado Livre. {f.mk === 'Shopee' ? 'A saúde da conta Shopee está na Visão geral.' : 'O TikTok Shop não oferece esse dado pela API.'}</div>}
          <div className="space-y-2">
            {(mlOk ? d.reputacao || [] : []).map((r: any) => {
              const c = LVL[r.level] || '#64748b'
              return (
                <div key={r.loja} className="flex items-center gap-3 rounded-xl bg-white/[.03] p-3">
                  <div className="grid h-9 w-9 place-items-center rounded-lg" style={{ background: c + '22', color: c }}><Star size={16} /></div>
                  <div><div className="font-semibold text-white">{r.loja}</div><div className="text-xs" style={{ color: c }}>{r.level ? r.level.replace(/_/g, ' ') : '—'}</div></div>
                  <div className="ml-auto flex items-center gap-2">
                    {r.delayed_val > 20 && <Badge tone="amber"><AlertTriangle size={11} /> {num(r.delayed_val)} atrasos</Badge>}
                    <Badge tone={Number(r.claims_rate) > 0.03 ? 'red' : 'green'}>reclam. {pct(r.claims_rate)}</Badge>
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
        <Card className="p-5">
          <SectionTitle right={<span className="text-xs text-slate-500">{perTxt}</span>}>Curva ABC — receita</SectionTitle>
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={abc}>
              <XAxis dataKey="name" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip cursor={{ fill: 'rgba(255,255,255,.04)' }} contentStyle={{ background: '#121829', border: '1px solid rgba(255,255,255,.08)', borderRadius: 12 }} formatter={(v: any, _n: any, p: any) => [`${brl(v)} · ${p.payload.n} SKUs`, 'Receita']} />
              <Bar dataKey="receita" radius={[8, 8, 0, 0]}>{abc.map((_: any, i: number) => <Cell key={i} fill={ABCCOLORS[i % 3]} />)}</Bar>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* CONCORRÊNCIA + PREVISÃO */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <SectionTitle right={<span className="text-xs text-slate-500">{num(conco.resumo?.com_conco)} SKUs com dado</span>}><span className="inline-flex items-center gap-1"><Target size={13} className="text-rose-300" /> Concorrência — onde estamos mais caros</span></SectionTitle>
          <div className="mb-3 flex gap-3">
            <div className="flex-1 rounded-xl bg-white/[.03] p-3 text-center"><div className="text-2xl font-extrabold text-rose-400">{num(conco.resumo?.mais_caro)}</div><div className="text-[11px] text-slate-500">mais caros que o menor rival</div></div>
            <div className="flex-1 rounded-xl bg-white/[.03] p-3 text-center"><div className="text-2xl font-extrabold text-emerald-400">{num(conco.resumo?.ok)}</div><div className="text-[11px] text-slate-500">no preço ou abaixo</div></div>
          </div>
          <div className="space-y-1">
            {(conco.lista || []).map((x: any, i: number) => (
              <button key={i} onClick={() => ir && ir('precificacao', { sit: 'todos', q: x.referencia || x.titulo, origem: `concorrente mais barato em ${x.titulo}` })} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/[.06]">
                <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{x.titulo}</span>
                {x.classe && x.classe !== '-' && <Badge tone="slate">{x.classe}</Badge>}
                <span className="shrink-0 text-xs text-slate-400">nós {brl(Number(x.p))}</span>
                <span className="shrink-0 text-xs text-emerald-300">rival {brl(Number(x.mc))}</span>
                <span className="shrink-0 text-xs font-bold text-rose-400">+{brl(Number(x.gap))}</span>
                <span className="shrink-0 text-xs font-semibold text-brand-300">ajustar preço →</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Só {num(conco.resumo?.com_conco)} SKUs têm preço de rival coletado (planilha) — o repricing com taxa real fica na aba Precificação.</p>

          {/* SINAL DE BUY BOX (price_to_win, grátis) */}
          <div className="mt-3 rounded-xl border border-white/5 bg-white/[.02] p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-amber-300"><Trophy size={13} /> Buy Box ML (sinal grátis)</span>
              <button onClick={coletarConco} disabled={coleta?.rodando} className="btn-ghost text-xs">
                {coleta?.rodando ? `Atualizando… ${num(coleta.feito)} (${num(coleta.resta)} restam)` : 'Atualizar sinal'}
              </button>
            </div>
            <div className="flex gap-3">
              <div className="flex-1 rounded-lg bg-white/[.03] p-2 text-center"><div className="text-xl font-extrabold text-emerald-400">{num(bb?.resumo?.ganhando)}</div><div className="text-[10px] text-slate-500">ganhando o catálogo</div></div>
              <div className="flex-1 rounded-lg bg-white/[.03] p-2 text-center"><div className="text-xl font-extrabold text-rose-400">{num(bb?.resumo?.perdendo)}</div><div className="text-[10px] text-slate-500">perdendo (baixar p/ ganhar)</div></div>
              <div className="flex-1 rounded-lg bg-white/[.03] p-2 text-center"><div className="text-xl font-extrabold text-slate-300">{num(bb?.resumo?.sem_sinal)}</div><div className="text-[10px] text-slate-500">sem disputa de catálogo</div></div>
            </div>
            {(bb?.perdendo || []).length > 0 && (
              <div className="mt-2 space-y-1">
                {bb.perdendo.map((x: any, i: number) => (
                  <div key={i} className="flex items-center gap-2 text-sm">
                    <span className="min-w-0 flex-1 truncate text-slate-200">{x.titulo}</span>
                    <span className="shrink-0 text-xs text-slate-400">nós {brl(Number(x.atual))}</span>
                    <span className="shrink-0 text-xs text-emerald-300">ganha {brl(Number(x.ganha))}</span>
                    <span className="shrink-0 text-xs font-bold text-rose-400">−{brl(Number(x.gap))}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-2 text-[10px] text-slate-500">
              Oficial e grátis do ML (sem raspagem): diz se ganhamos o catálogo e o preço que ganha.
              {bb?.resumo?.ultimo ? ` Atualizado há ${timeAgo(bb.resumo.ultimo)}.` : ' Clique em Atualizar sinal.'}
              {' '}Preço de 3 rivais fora do catálogo = raspagem paga (armada, aguardando o actor).
            </p>
          </div>
        </Card>

        <Card className="p-5">
          <SectionTitle right={<span className="text-xs text-slate-500">~{num(prev.total_30d)} un/30d</span>}><span className="inline-flex items-center gap-1"><TrendingUp size={13} className="text-emerald-300" /> Previsão de demanda — próximos 30 dias</span></SectionTitle>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-400"><ArrowUpRight size={12} /> acelerando (período vs anterior)</div>
              {(prev.acelerando || []).map((x: any, i: number) => (
                <div key={i} className="flex items-center gap-2 py-1 text-sm"><span className="min-w-0 flex-1 truncate text-slate-300">{x.t}</span><span className="shrink-0 text-xs font-bold text-emerald-400">+{num(x.d)}</span></div>
              ))}
              {(!prev.acelerando || prev.acelerando.length === 0) && <div className="py-1 text-xs text-slate-600">sem movimento</div>}
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-rose-400"><ArrowDownRight size={12} /> desacelerando</div>
              {(prev.desacelerando || []).map((x: any, i: number) => (
                <div key={i} className="flex items-center gap-2 py-1 text-sm"><span className="min-w-0 flex-1 truncate text-slate-300">{x.t}</span><span className="shrink-0 text-xs font-bold text-rose-400">{num(x.d)}</span></div>
              ))}
              {(!prev.desacelerando || prev.desacelerando.length === 0) && <div className="py-1 text-xs text-slate-600">sem movimento</div>}
            </div>
          </div>
          <div className="mt-3 border-t border-white/5 pt-2">
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">líderes de demanda projetada (30d)</div>
            <div className="space-y-1">
              {(prev.top || []).slice(0, 6).map((x: any, i: number) => (
                <div key={i} className="flex items-center gap-2 text-sm"><span className="w-4 text-center text-xs text-slate-600">{i + 1}</span><span className="min-w-0 flex-1 truncate text-slate-200">{x.titulo}</span>{x.classe && <Badge tone="slate">{x.classe}</Badge>}<span className="shrink-0 font-bold text-brand-300">{num(x.proj)} un</span></div>
              ))}
            </div>
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Projeção pelo ritmo de vendas de {perTxt}; aceleração = unidades do período contra o período anterior de mesmo tamanho.</p>
        </Card>
      </div>

      {/* RUPTURA — previsão × estoque */}
      {radar && (radar.ruptura || []).length > 0 && (
        <Card className="p-5">
          <SectionTitle right={<span className="text-xs text-slate-500">repor / mandar pro Full</span>}><span className="inline-flex items-center gap-1"><Package size={13} className="text-rose-300" /> Risco de ruptura — acelerando com estoque curto</span></SectionTitle>
          <div className="space-y-1">
            {radar.ruptura.map((x: any, i: number) => (
              <button key={i} onClick={() => ir && ir('logistica', { sit: x.dias_cob != null && x.dias_cob > 7 ? 'baixo' : 'ruptura', q: x.referencia, origem: `ruptura de ${x.titulo}` })} className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/[.06]">
                <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{x.titulo}</span>
                {x.classe && <Badge tone="slate">{x.classe}</Badge>}
                <span className="shrink-0 text-xs text-emerald-300">+{num(x.acel)} un/7d</span>
                <span className="shrink-0 text-xs text-slate-400">gira {x.vpd}/dia</span>
                <span className="shrink-0 text-xs text-slate-400">estoque {num(x.estoque)}</span>
                <span className={`shrink-0 text-xs font-bold ${Number(x.dias_cob) <= 3 ? 'text-rose-400' : 'text-amber-400'}`}>{x.dias_cob === null ? '—' : `${x.dias_cob}d cobertura`}</span>
                <span className="shrink-0 text-xs font-semibold text-brand-300">repor →</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">SKUs que vendem mais rápido do que o estoque cobre (menos de 15 dias) e ainda estão acelerando. Cobertura em dias = estoque CD ÷ giro.</p>
        </Card>
      )}

      {/* RAIO-X POR SKU */}
      <Card className="relative z-20 p-5">
        <SectionTitle><span className="inline-flex items-center gap-1"><Search size={13} className="text-brand-300" /> Raio-X por SKU — tudo de um produto num lugar</span></SectionTitle>
        <div className="relative">
          <input value={skuQ} onChange={(e) => setSkuQ(e.target.value)} placeholder="Buscar produto por nome ou referência…" className="w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-slate-500" />
          {skuHits.length > 0 && (
            <div className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-white/10 bg-[#121829] shadow-xl">
              {skuHits.map((h: any) => (
                <button key={h.referencia} onClick={() => abrirSku(h.referencia, h.titulo)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-white/[.05]">
                  <span className="text-slate-500">{h.referencia}</span><span className="truncate text-slate-200">{h.titulo}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {skuLoad && <Spinner label="Montando o raio-x…" />}
        {skuData && !skuLoad && !skuData.error && skuData.venda !== undefined && (
          <div className="mt-3 rounded-xl bg-white/[.03] p-4">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div><div className="font-bold text-white">{skuData.produto?.titulo || skuData.ref}</div><div className="text-xs text-slate-500">ref {skuData.ref}{skuData.venda?.classe_abc ? ` · classe ${skuData.venda.classe_abc}` : ''}{skuData.produto?.marca ? ` · ${skuData.produto.marca}` : ''}</div></div>
              <button onClick={() => setSkuData(null)} className="text-slate-500 hover:text-white"><X size={16} /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-lg bg-white/[.03] p-2.5"><div className="text-[10px] text-slate-500">vendas (hist.)</div><div className="text-lg font-bold text-white">{num(skuData.venda?.qtd || 0)} un</div><div className="text-[10px] text-slate-500">{brl(skuData.venda?.receita || 0)} · {num(skuData.venda?.pedidos || 0)} ped</div></div>
              <div className="rounded-lg bg-white/[.03] p-2.5"><div className="text-[10px] text-slate-500">giro · cobertura</div><div className="text-lg font-bold text-white">{skuData.giro?.vpd}/dia</div><div className={`text-[10px] ${Number(skuData.giro?.dias_cob) <= 3 ? 'text-rose-400' : 'text-slate-500'}`}>{skuData.giro?.dias_cob === null ? 'sem giro' : `${skuData.giro?.dias_cob}d de estoque`}</div></div>
              <div className="rounded-lg bg-white/[.03] p-2.5"><div className="text-[10px] text-slate-500">estoque CD</div><div className="text-lg font-bold text-white">{num(skuData.produto?.estoque_cd || 0)}</div><div className="text-[10px] text-slate-500">custo {skuData.produto?.custo ? brl(skuData.produto.custo) : '—'}</div></div>
              <div className="rounded-lg bg-white/[.03] p-2.5"><div className="text-[10px] text-slate-500">canais (un)</div><div className="text-sm font-bold text-white">ML {num(skuData.venda?.qtd_ml || 0)} · Shp {num(skuData.venda?.qtd_shopee || 0)}</div></div>
            </div>
            <div className="mt-3">
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">anúncios</div>
              <div className="space-y-1">
                {(skuData.anuncios || []).map((an: any, i: number) => (
                  <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg bg-white/[.03] px-2.5 py-1.5 text-xs">
                    <Badge tone="slate">{an.plataforma}</Badge><span className="text-slate-300">{an.loja}</span>
                    <span className="text-white">preço {brl(an.preco)}</span>
                    {an.margem != null && <span className={Number(an.margem) < 0 ? 'text-rose-400' : 'text-emerald-300'}>margem {(Number(an.margem) * 100).toFixed(0)}%</span>}
                    {an.ptw_status === 'listed' && <Badge tone={an.ptw_ganhando ? 'green' : 'red'}>{an.ptw_ganhando ? 'ganha Buy Box' : 'perde Buy Box'}</Badge>}
                    {an.conco1 != null && <span className="text-slate-400">rival {brl(an.conco1)}</span>}
                    {an.ml_status && <span className="text-slate-600">{an.ml_status}</span>}
                  </div>
                ))}
                {(skuData.anuncios || []).length === 0 && <div className="text-xs text-slate-500">sem anúncio mapeado</div>}
              </div>
            </div>
            {(skuData.squad || []).length > 0 && (
              <div className="mt-3">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">o squad já propôs</div>
                <div className="space-y-1">
                  {skuData.squad.map((s: any, i: number) => (
                    <div key={i} className="flex items-center gap-2 text-xs"><span className="text-base">{AGE[s.agente] || '🤖'}</span><span className="flex-1 truncate text-slate-300">{s.acao_sugerida} · {s.conta}</span>{Number(s.impacto_rs) > 0 && <span className="font-semibold text-emerald-300">{brl(s.impacto_rs)}</span>}<Badge tone={stTone[s.status] || 'slate'}>{s.status}</Badge></div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {skuData?.error && <div className="mt-3 text-sm text-rose-400">{skuData.error}</div>}
        {!skuData && !skuLoad && <p className="mt-2 text-[11px] text-slate-500">Digite o nome ou a referência de um produto para ver vendas, margem, estoque, Buy Box, concorrência e o que o squad já propôs — tudo junto.</p>}
      </Card>

      {/* RECLAMAÇÕES 60d (lazy) */}
      <div id="sec-reclamacoes" className="scroll-mt-4">{mlOk ? (<Card className="p-5">
        <div className="flex items-center justify-between">
          <SectionTitle><span className="inline-flex items-center gap-1"><Lightbulb size={13} className="text-brand-300" /> Reclamações 60 dias — o que trava o Buy Box</span></SectionTitle>
          {!rec && <button onClick={carregarReclam} disabled={recLoad} className="btn-ghost">{recLoad ? 'Analisando…' : 'Analisar (60d)'}</button>}
        </div>
        {recLoad && <Spinner label="Puxando reclamações dos últimos 60 dias… (~30s)" />}
        {rec?.error && <div className="text-sm text-rose-400">{rec.error}</div>}
        {rec?.contas && (
          <div className="grid gap-4 lg:grid-cols-2">
            {rec.contas.map((ct: any) => {
              const maxN = Math.max(1, ...(ct.causas || []).map((x: any) => x.n))
              return (
                <div key={ct.loja} className="rounded-xl bg-white/[.03] p-3">
                  <div className="mb-2 flex items-center gap-2"><span className="font-bold text-white">{ct.loja}</span><Badge tone="amber">{num(ct.total_60d)} reclam. · {ct.abertas} abertas</Badge></div>
                  <div className="space-y-1">
                    {(ct.causas || []).map((cc: any) => (
                      <div key={cc.causa} className="flex items-center gap-2">
                        <div className="w-36 shrink-0 truncate text-[11px] text-slate-300">{cc.causa}</div>
                        <div className="h-3.5 flex-1 overflow-hidden rounded bg-white/5"><div className="h-full rounded" style={{ width: `${(cc.n / maxN) * 100}%`, background: causaCor[cc.causa] || '#64748b' }} /></div>
                        <div className="w-6 text-right text-[11px] font-semibold text-white">{cc.n}</div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1 text-[10px] text-slate-500">mais reclamados: {(ct.produtos || []).slice(0, 4).map((p: any) => `${p.produto.slice(0, 18)} (${p.n})`).join(' · ')}</div>
                </div>
              )
            })}
          </div>
        )}
        {!rec && !recLoad && <p className="text-xs text-slate-500">Puxa as reclamações dos últimos 60 dias por causa e produto (leva ~30s). ~85% costuma ser expectativa — o conserto é foto de medida + descrição (aba Produtos).</p>}
      </Card>) : <Card className="p-5 text-sm text-slate-400">As reclamações (60 dias) vêm do Mercado Livre. Mude o filtro para "Todos" ou "Mercado Livre" para ver as causas.</Card>}</div>
    </div>
  )
}
