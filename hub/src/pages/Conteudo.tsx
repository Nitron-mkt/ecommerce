import { useEffect, useState } from 'react'
import { Compass, Flame, Clapperboard, Eye, Radio, Search, Users, ExternalLink, ChevronDown, ChevronUp, TrendingUp, TrendingDown, Video, Image as ImageIcon, AlertTriangle, Info, Heart, Star } from 'lucide-react'
import { api } from '../lib/api'
import { useFiltro, dataBR } from '../lib/filtro'
import { num } from '../lib/format'
import { Card, Kpi, Spinner } from '../components/ui'
import { Mk, Tom, especialista, ideias, nomeCurto, cresc, brlk, FORMATO } from '../lib/conteudo'
import { ConteudoFotos } from './ConteudoFotos'

const n = (v: any) => Number(v) || 0
const CANAIS: { k: Mk | 'Fotos'; nome: string; cor: string }[] = [
  { k: 'ML', nome: 'Mercado Livre', cor: 'bg-yellow-400 text-black' },
  { k: 'Shopee', nome: 'Shopee', cor: 'bg-orange-500 text-white' },
  { k: 'TikTok', nome: 'TikTok Shop', cor: 'bg-white text-black' },
  { k: 'Fotos', nome: 'Fotos dos anúncios', cor: 'bg-brand-500 text-white' },
]
const TOM: Record<Tom, { rot: string; cls: string; dot: string }> = {
  alta: { rot: 'Urgente', cls: 'bg-rose-500/15 text-rose-300 ring-rose-500/30', dot: 'bg-rose-400' },
  media: { rot: 'Atenção', cls: 'bg-amber-500/15 text-amber-300 ring-amber-500/30', dot: 'bg-amber-400' },
  ok: { rot: 'Oportunidade', cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30', dot: 'bg-emerald-400' },
}

export function Conteudo() {
  const f = useFiltro()
  const [aba, setAbaL] = useState<Mk | 'Fotos'>(f.mk !== 'todos' ? (f.mk as Mk) : 'ML')
  useEffect(() => { if (f.mk !== 'todos') setAbaL(f.mk as Mk) }, [f.mk])
  // escolher a aba de um canal também muda o filtro global (Fotos é de todos os canais)
  const setAba = (a: Mk | 'Fotos') => { setAbaL(a); if (a !== 'Fotos' && f.mk !== 'todos') f.setMk(a as any) }
  const [cache, setCache] = useState<Record<string, any>>({})
  // cache por canal + período (sem datas = últimos 30 dias)
  const chave = `${aba}|${f.de || ''}|${f.ate || ''}`
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Conteúdo & Vídeo</h1>
        <p className="text-sm text-slate-400">O que gravar, o que está bombando, a visibilidade dos anúncios e as lives, canal por canal. Tudo é sugestão: nada é publicado sozinho.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {CANAIS.map((c) => (
          <button key={c.k} onClick={() => setAba(c.k)}
            className={`rounded-xl px-4 py-2.5 text-sm font-bold transition ${aba === c.k ? c.cor + ' shadow-lg' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`}>
            {c.nome}
          </button>
        ))}
      </div>
      {aba === 'Fotos' ? <ConteudoFotos /> : <CanalAba key={chave} mk={aba} de={f.de} ate={f.ate} cache={cache[chave]} onData={(d) => setCache((c) => ({ ...c, [chave]: d }))} />}
    </div>
  )
}

function CanalAba({ mk, de, ate, cache, onData }: { mk: Mk; de: string | null; ate: string | null; cache: any; onData: (d: any) => void }) {
  const [d, setD] = useState<any>(cache || null)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (cache) return
    api.conteudoCanal(mk, de, ate).then((j) => { setD(j); onData(j) }).catch((e) => setErr(e.message))
  }, [mk])
  if (err) return <div className="card p-6 text-rose-400">Erro ao consultar: {err}</div>
  if (!d) return <Spinner label={`Consultando ${mk === 'ML' ? 'o Mercado Livre' : mk === 'Shopee' ? 'a Shopee' : 'o TikTok Shop'} ao vivo…`} />

  const t = d.totais || {}
  const cr = cresc(n(t.q30), n(t.qprev))
  const top: any[] = d.top || []
  const semVideo = mk === 'TikTok' ? (d.sem_video || []) : top.filter((x) => x.video === false)
  const termos = (d.tendencias || []).flatMap((x: any) => x.termos || [])
  const acoes = especialista(mk, d)
  const pr = d.periodo ? `${dataBR(d.periodo.de)} a ${dataBR(d.periodo.ate)}` : 'últimos 30 dias'

  return (
    <div className="space-y-6">
      {/* ESPECIALISTA */}
      <Card className="overflow-hidden border-brand-500/30 bg-gradient-to-br from-brand-500/10 to-transparent p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand-500/20"><Compass size={22} className="text-brand-300" /></div>
            <div>
              <div className="text-base font-bold text-white">Especialista de Conteúdo & Vídeo</div>
              <div className="text-xs text-slate-400">As 5 ações da semana para {mk === 'ML' ? 'o Mercado Livre' : mk === 'Shopee' ? 'a Shopee' : 'o TikTok Shop'}</div>
            </div>
          </div>
          <div className="rounded-xl bg-black/20 px-3 py-2 text-xs text-slate-300">
            <span className="font-semibold text-white">Vídeo ideal aqui:</span> {FORMATO[mk].duracao} · {FORMATO[mk].formato}
            <div className="text-slate-400">{FORMATO[mk].dica}</div>
          </div>
        </div>
        <ol className="mt-4 space-y-2">
          {acoes.length === 0 && <li className="text-sm text-slate-400">Nada urgente agora.</li>}
          {acoes.map((a, i) => (
            <li key={i} className="flex items-start gap-3 rounded-xl bg-black/20 p-3">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/10 text-sm font-bold text-white">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-bold ring-1 ${TOM[a.tom].cls}`}>{TOM[a.tom].rot}</span>
                  <span className="text-sm font-semibold text-white">{a.titulo}</span>
                </div>
                <div className="mt-0.5 text-[13px] text-slate-400">{a.porque}</div>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      {mk === 'TikTok' && d.contas && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-300" />
          <div>
            <b>Vídeos, lives e visitantes são só da conta conectada: {d.contas.conectada || 'nenhuma'}.</b> As vendas abaixo somam todas as contas pelo Anymarket ({(d.contas.anymarket || []).join(', ')}).
            Para ver vídeos e lives das outras contas, é preciso autorizar cada uma no app do TikTok Shop.
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Vendas no período" value={`${num(t.q30)} un`} accent={cr == null ? 'brand' : cr >= 0 ? 'emerald' : 'rose'} icon={cr != null && cr < 0 ? <TrendingDown size={18} /> : <TrendingUp size={18} />}
          sub={cr == null ? `sem base comparável no período anterior (${num(t.qprev)} un)` : <span className={cr >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{cr >= 0 ? '+' : ''}{cr}% vs período anterior ({num(t.qprev)})</span>} />
        <Kpi label="Faturamento no período" value={brlk(t.r30)} accent="brand" icon={<Flame size={18} />} sub={`${pr} · sem cancelados`} />
        <Kpi label={mk === 'TikTok' ? 'Produtos sem vídeo' : 'Campeões sem vídeo'} value={num(semVideo.length)} accent={semVideo.length ? 'rose' : 'emerald'} icon={<Video size={18} />}
          sub={mk === 'TikTok' ? 'na conta conectada' : `dos ${top.length} que mais faturam`} />
        {mk === 'ML' && (() => { const v30 = top.reduce((s, x) => s + n(x.v30), 0), vp = top.reduce((s, x) => s + n(x.vprev), 0); const c = cresc(v30, vp)
          return <Kpi label="Visitas dos campeões" value={num(v30)} accent={c != null && c < 0 ? 'rose' : 'sky'} icon={<Eye size={18} />} sub={c == null ? '30 dias' : <span className={c >= 0 ? 'text-emerald-300' : 'text-rose-300'}>{c >= 0 ? '+' : ''}{c}% vs 30 dias antes</span>} /> })()}
        {mk === 'Shopee' && <Kpi label="Visualizações dos campeões" value={num(top.reduce((s, x) => s + n(x.views), 0))} accent="sky" icon={<Eye size={18} />} sub="acumulado informado pela Shopee" />}
        {mk === 'TikTok' && <Kpi label="Lives (90 dias)" value={num(d.lives?.total)} accent={n(d.lives?.total) ? 'emerald' : 'rose'} icon={<Radio size={18} />} sub={d.lives?.ate ? `dados até ${dt(d.lives.ate)}` : 'conta conectada'} />}
      </div>

      {/* BOMBANDO + painel lateral */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <Titulo icon={<Flame size={16} className="text-orange-400" />} texto="O que está bombando" sub={`mais cresceu em vendas: ${pr} contra o período anterior de mesmo tamanho`} />
          <div className="space-y-2">
            {(d.bombando || []).slice(0, 8).map((x: any) => { const c = cresc(x.q30, x.qprev); const max = Math.max(...(d.bombando || []).map((y: any) => y.q30), 1)
              return (
                <div key={x.ref + x.loja} className="rounded-lg bg-white/[.03] p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate text-sm font-medium text-slate-100">{nomeCurto(x.titulo)}</div>
                    <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-bold ${c == null ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-500/15 text-emerald-300'}`}>{c == null ? 'novo' : `+${c}%`}</span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5"><div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-300" style={{ width: `${(x.q30 / max) * 100}%` }} /></div>
                    <span className="w-36 shrink-0 text-right text-[11px] text-slate-400"><b className="text-slate-200">{num(x.q30)} un</b> · antes {num(x.qprev)} · {x.loja}</span>
                  </div>
                </div>
              ) })}
            {!(d.bombando || []).length && <Vazio texto="Sem vendas suficientes para medir crescimento." />}
          </div>
        </Card>

        {mk === 'ML' && (
          <Card className="p-5">
            <Titulo icon={<Search size={16} className="text-yellow-300" />} texto="Mais buscado no Mercado Livre agora" sub="buscas em alta nas categorias em que vocês mais vendem: use na legenda dos vídeos e nos títulos" />
            <div className="space-y-3">
              {(d.tendencias || []).map((c: any) => (
                <div key={c.cat}>
                  <div className="mb-1 text-xs font-semibold text-slate-300">{c.nome}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {(c.termos || []).map((k: string) => <a key={k} href={`https://lista.mercadolivre.com.br/${encodeURIComponent(k.replace(/\s+/g, '-'))}`} target="_blank" rel="noreferrer" className="rounded-full bg-yellow-400/10 px-2.5 py-1 text-xs text-yellow-200 ring-1 ring-yellow-400/20 hover:bg-yellow-400/20">{k}</a>)}
                    {!(c.termos || []).length && <span className="text-xs text-slate-500">sem dado</span>}
                  </div>
                </div>
              ))}
              {!(d.tendencias || []).length && <Vazio texto="O ML não devolveu tendências agora." />}
            </div>
          </Card>
        )}
        {mk === 'Shopee' && (
          <Card className="p-5">
            <Titulo icon={<Heart size={16} className="text-orange-400" />} texto="Mais desejados na Shopee" sub="campeões com mais curtidas: bons candidatos para vídeo e Shopee Live" />
            <div className="space-y-2">
              {[...top].filter((x) => x.likes != null).sort((a, b) => n(b.likes) - n(a.likes)).slice(0, 8).map((x) => (
                <div key={x.ref + x.loja} className="flex items-center gap-3 rounded-lg bg-white/[.03] p-2.5">
                  <div className="min-w-0 flex-1 truncate text-sm text-slate-100">{nomeCurto(x.titulo)}</div>
                  <span className="shrink-0 text-xs text-rose-300"><Heart size={11} className="inline" /> {num(x.likes)}</span>
                  <span className="w-24 shrink-0 text-right text-xs text-slate-400">{num(x.views)} visualiz.</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-slate-500">A Shopee não oferece pela API as buscas em alta. Curtidas e visualizações são o total do anúncio.</p>
          </Card>
        )}
        {mk === 'TikTok' && (
          <Card className="p-5">
            <Titulo icon={<Users size={16} className="text-pink-300" />} texto="Criadores que mais vendem com vídeo" sub="da sua lista de criadores mapeados: convide para os campeões" />
            <div className="space-y-2">
              {(d.criadores || []).slice(0, 8).map((c: any) => (
                <a key={c.username} href={`https://www.tiktok.com/@${c.username}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg bg-white/[.03] p-2.5 hover:bg-white/[.06]">
                  <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium text-slate-100">@{c.username}</div><div className="text-[11px] text-slate-500">{num(c.seguidores)} seguidores · média {num(c.media_views)} views/vídeo</div></div>
                  <span className="shrink-0 rounded-md bg-pink-500/15 px-2 py-0.5 text-xs font-bold text-pink-300">{c.faixa || brlk(c.video_gmv)}</span>
                  <span className="w-16 shrink-0 text-right text-[11px] text-slate-500">{c.convite_status || '—'}</span>
                </a>
              ))}
            </div>
          </Card>
        )}
      </div>

      {/* FALTA VÍDEO */}
      <Card className="p-5">
        <Titulo icon={<Clapperboard size={16} className="text-rose-300" />} texto="Falta vídeo: o que gravar primeiro" sub="clique no produto para ver 3 roteiros prontos, no formato deste canal" />
        <div className="space-y-2">
          {(mk === 'TikTok' ? semVideo.map((x: any) => ({ ref: x.id, titulo: x.nome, link: `https://shop.tiktok.com/view/product/${x.id}` })) : semVideo).slice(0, 12).map((x: any) => (
            <ItemVideo key={(x.ref || '') + (x.loja || '')} x={x} mk={mk} termos={termos} />
          ))}
          {!semVideo.length && <Vazio texto={mk === 'TikTok' ? 'Todos os produtos da conta conectada aparecem em vídeo.' : 'Todos os campeões têm vídeo. 👏'} />}
        </div>
        {mk !== 'TikTok' && top.some((x) => x.video == null) && <p className="mt-3 text-[11px] text-slate-500">{top.filter((x) => x.video == null).length} campeões não puderam ser conferidos (sem anúncio ativo ligado no canal).</p>}
      </Card>

      {/* VISIBILIDADE */}
      <Card className="p-5">
        <Titulo icon={<Eye size={16} className="text-sky-300" />} texto="Visibilidade" sub={mk === 'ML' ? 'visitas de cada campeão: últimos 30 dias contra os 30 anteriores, e quanto vira venda' : mk === 'Shopee' ? 'visualizações, curtidas e nota de cada campeão' : 'desempenho dos produtos e de onde vêm os visitantes (últimos 30 dias)'} />
        {mk === 'ML' && <TabelaML top={top} />}
        {mk === 'Shopee' && <TabelaShopee top={top} />}
        {mk === 'TikTok' && <VisTikTok d={d} />}
      </Card>

      {/* LIVES */}
      <Card className="p-5">
        <Titulo icon={<Radio size={16} className="text-red-400" />} texto="Lives" sub="espectadores, pedidos e faturamento de cada live" />
        <Lives mk={mk} lv={d.lives || {}} top={top} />
      </Card>
    </div>
  )
}

function ItemVideo({ x, mk, termos }: { x: any; mk: Mk; termos: string[] }) {
  const [aberto, setAberto] = useState(false)
  const id = ideias(x.titulo, mk, termos)
  return (
    <div className="rounded-xl bg-white/[.03] ring-1 ring-white/5">
      <button onClick={() => setAberto(!aberto)} className="flex w-full items-center gap-3 p-3 text-left">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-rose-500/15"><Video size={16} className="text-rose-300" /></span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-slate-100">{nomeCurto(x.titulo)}</div>
          <div className="text-[11px] text-slate-500">
            {x.q30 != null && <><b className="text-slate-300">{num(x.q30)} un</b> no período · {brlk(x.r30)} · </>}
            {x.fotos != null && <><ImageIcon size={10} className="inline" /> {x.fotos} fotos · </>}
            {x.loja || ''}
          </div>
        </div>
        {x.link && <a href={x.link} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:bg-white/5 hover:text-white" title="Abrir anúncio"><ExternalLink size={14} /></a>}
        <span className="shrink-0 text-xs font-semibold text-brand-300">{aberto ? <>fechar <ChevronUp size={13} className="inline" /></> : <>ver roteiros <ChevronDown size={13} className="inline" /></>}</span>
      </button>
      {aberto && (
        <div className="border-t border-white/5 p-3">
          {id.termo && <div className="mb-2 text-xs text-yellow-200"><Search size={11} className="inline" /> Busca em alta ligada a este produto: <b>{id.termo}</b> (use na legenda)</div>}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {id.roteiros.map((r, i) => (
              <div key={i} className="rounded-lg bg-black/25 p-3">
                <div className="text-sm font-bold text-white">{i + 1}. {r.nome}</div>
                <div className="mt-1 text-[12px] text-amber-200">Gancho: “{r.gancho}”</div>
                <ol className="mt-2 list-decimal space-y-0.5 pl-4 text-[12px] text-slate-300">{r.cenas.map((c, j) => <li key={j}>{c}</li>)}</ol>
                <div className="mt-2 text-[11px] text-slate-500">Legenda: {r.legenda}</div>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Grave com o produto real. Não prometa o que não foi testado (ex.: micro-ondas, freezer, peso).</p>
        </div>
      )}
    </div>
  )
}

function Seta({ a, b }: { a: number | null; b: number | null }) {
  if (a == null || b == null || (!a && !b)) return <span className="text-slate-600">—</span>
  const c = cresc(a, b)
  if (c == null) return <span className="text-emerald-300">novo</span>
  return <span className={`font-bold ${c >= 0 ? 'text-emerald-300' : c <= -30 ? 'text-rose-300' : 'text-amber-300'}`}>{c >= 0 ? '▲' : '▼'} {Math.abs(c)}%</span>
}
const SimNao = ({ v }: { v: any }) => v === true ? <span className="text-emerald-300">sim</span> : v === false ? <span className="font-bold text-rose-300">não</span> : <span className="text-slate-600">—</span>

function TabelaML({ top }: { top: any[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="text-[11px] uppercase tracking-wide text-slate-500"><tr className="border-b border-white/5">
          <th className="py-2 text-left">Produto</th><th className="text-right">Visitas 30d</th><th className="text-right">Antes</th><th className="text-right">Variação</th><th className="text-right">Vendas no período</th><th className="text-right">Visita → venda</th><th className="text-center">Vídeo</th><th className="text-right">Fotos</th>
        </tr></thead>
        <tbody>
          {[...top].sort((a, b) => n(b.v30) - n(a.v30)).map((x) => { const conv = n(x.v30) > 0 && n(x.q30) <= n(x.v30) * 0.5 ? (n(x.q30) / n(x.v30)) * 100 : null; const nd = n(x.v30) > 0 && conv == null
            return (
              <tr key={x.ref + x.loja} className="border-b border-white/[.04]">
                <td className="max-w-[280px] py-2 pr-2"><div className="truncate text-slate-100">{x.link ? <a href={x.link} target="_blank" rel="noreferrer" className="hover:underline">{nomeCurto(x.titulo)}</a> : nomeCurto(x.titulo)}</div><div className="text-[10px] text-slate-500">{x.loja}{x.anuncios > 1 ? ` · ${x.anuncios} anúncios somados` : ''}</div></td>
                <td className="text-right font-semibold text-white">{x.v30 == null ? '—' : num(x.v30)}</td>
                <td className="text-right text-slate-400">{x.vprev == null ? '—' : num(x.vprev)}</td>
                <td className="text-right"><Seta a={x.v30} b={x.vprev} /></td>
                <td className="text-right text-slate-300">{num(x.q30)}</td>
                <td className={`text-right ${conv == null ? 'text-slate-600' : conv < 1 ? 'text-rose-300' : conv < 3 ? 'text-amber-300' : 'text-emerald-300'}`}>{nd ? <span title="Vendas maiores que as visitas medidas: parte das vendas veio de anúncios inativos ou não ligados">n/d</span> : conv == null ? '—' : `${conv.toFixed(1)}%`}</td>
                <td className="text-center"><SimNao v={x.video} /></td>
                <td className={`text-right ${x.fotos != null && x.fotos < 6 ? 'text-amber-300' : 'text-slate-400'}`}>{x.fotos ?? '—'}</td>
              </tr>
            ) })}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-slate-500">Visita → venda acima de 3% é bom; abaixo de 1% indica foto, vídeo ou preço a revisar. Vendas somam todos os anúncios do produto na loja; visitas, só os anúncios ativos (até 3). “n/d” = vendas vieram de anúncios que não puderam ser medidos.</p>
    </div>
  )
}

function TabelaShopee({ top }: { top: any[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-[11px] uppercase tracking-wide text-slate-500"><tr className="border-b border-white/5">
          <th className="py-2 text-left">Produto</th><th className="text-right">Visualizações</th><th className="text-right">Curtidas</th><th className="text-right">Nota</th><th className="text-right">Vendas no período</th><th className="text-center">Vídeo</th><th className="text-right">Fotos</th>
        </tr></thead>
        <tbody>
          {top.map((x) => (
            <tr key={x.ref + x.loja} className="border-b border-white/[.04]">
              <td className="max-w-[300px] py-2 pr-2"><div className="truncate text-slate-100">{x.link ? <a href={x.link} target="_blank" rel="noreferrer" className="hover:underline">{nomeCurto(x.titulo)}</a> : nomeCurto(x.titulo)}</div><div className="text-[10px] text-slate-500">{x.loja}{!x.anuncios ? ' · sem anúncio ativo ligado' : ''}</div></td>
              <td className="text-right font-semibold text-white">{x.views == null ? '—' : num(x.views)}</td>
              <td className="text-right text-rose-200">{x.likes == null ? '—' : num(x.likes)}</td>
              <td className={`text-right ${x.nota && x.nota < 4.6 ? 'text-amber-300' : 'text-slate-300'}`}>{x.nota ? <><Star size={10} className="inline" /> {Number(x.nota).toFixed(1)}</> : '—'}</td>
              <td className="text-right text-slate-300">{num(x.q30)}</td>
              <td className="text-center"><SimNao v={x.video} /></td>
              <td className={`text-right ${x.fotos != null && x.fotos < 5 ? 'text-amber-300' : 'text-slate-400'}`}>{x.fotos ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-slate-500">A Shopee informa visualizações e curtidas acumuladas do anúncio (não por período). Em anúncios com variação, os números são do anúncio inteiro.</p>
    </div>
  )
}

function VisTikTok({ d }: { d: any }) {
  const o = d.origem
  const rot: Record<string, string> = { LIVE: 'Live', VIDEO: 'Vídeo', PRODUCT_CARD: 'Vitrine / cartão do produto' }
  const tot = o ? (o.visitantes || []).reduce((s: number, v: any) => s + v.n, 0) : 0
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">De onde vêm os visitantes</div>
        {!o && <Vazio texto="Sem dado da loja." />}
        {o && (o.visitantes || []).map((v: any) => (
          <div key={v.tipo} className="mb-2">
            <div className="flex justify-between text-xs"><span className="text-slate-300">{rot[v.tipo] || v.tipo}</span><span className="text-slate-400">{num(v.n)}</span></div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-white/5"><div className={`h-full rounded-full ${v.tipo === 'LIVE' ? 'bg-red-400' : v.tipo === 'VIDEO' ? 'bg-pink-400' : 'bg-sky-400'}`} style={{ width: `${tot ? (v.n / tot) * 100 : 0}%` }} /></div>
          </div>
        ))}
        {o?.ate && <p className="text-[11px] text-slate-500">Média diária de visitantes · dados até {dt(o.ate)}</p>}
      </div>
      <div className="lg:col-span-2 overflow-x-auto">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Produtos (30 dias)</div>
        <table className="w-full min-w-[480px] text-sm">
          <thead className="text-[11px] uppercase tracking-wide text-slate-500"><tr className="border-b border-white/5"><th className="py-2 text-left">Produto</th><th className="text-right">Cliques / views</th><th className="text-right">Pedidos</th><th className="text-right">Faturamento</th></tr></thead>
          <tbody>
            {[...(d.produtos || [])].sort((a: any, b: any) => b.gmv - a.gmv || b.ctr - a.ctr).slice(0, 12).map((p: any) => (
              <tr key={p.id} className="border-b border-white/[.04]">
                <td className="max-w-[300px] truncate py-2 pr-2 text-slate-100">{p.nome ? nomeCurto(p.nome) : <span className="text-slate-500">produto {p.id.slice(-6)}</span>}</td>
                <td className="text-right text-slate-300">{(p.ctr * 100).toFixed(1)}%</td>
                <td className="text-right text-slate-300">{num(p.pedidos)}</td>
                <td className="text-right font-semibold text-white">{brlk(p.gmv)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!(d.produtos || []).length && <Vazio texto="Sem desempenho de produto no período." />}
      </div>
      {(d.videos || []).length > 0 && (
        <div className="lg:col-span-3">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Vídeos com seus produtos (90 dias)</div>
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {d.videos.slice(0, 8).map((v: any) => (
              <a key={v.id} href={`https://www.tiktok.com/@${v.criador}/video/${v.id}`} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg bg-white/[.03] p-2.5 hover:bg-white/[.06]">
                <Video size={16} className="shrink-0 text-pink-300" />
                <div className="min-w-0 flex-1"><div className="truncate text-sm text-slate-100">{v.titulo || '(sem título)'}</div><div className="text-[11px] text-slate-500">@{v.criador} · {num(v.views)} views · {num(v.vendidos)} vendidos</div></div>
                <span className="shrink-0 text-sm font-semibold text-white">{brlk(v.gmv)}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Lives({ mk, lv, top }: { mk: Mk; lv: any; top: any[] }) {
  if (!lv.disponivel) {
    return (
      <div className="flex items-start gap-3 rounded-xl bg-white/[.03] p-4 text-sm text-slate-300">
        <Info size={18} className="mt-0.5 shrink-0 text-slate-400" />
        <div><b className="text-white">Sem dados de live por aqui.</b> {lv.motivo}
          {mk === 'Shopee' && <div className="mt-1 text-slate-400">Se vocês fazem Shopee Live, dá para criar um registro rápido na cabine (data, espectadores, pedidos, faturamento) para acompanhar a evolução.</div>}
          {mk === 'ML' && <div className="mt-1 text-slate-400">Para lives, o canal com dados é o TikTok Shop (aba ao lado).</div>}
        </div>
      </div>
    )
  }
  const s: any[] = lv.sessoes || []
  if (!s.length) {
    const camp = [...new Set(top.slice(0, 5).map((x) => nomeCurto(x.titulo).split(' · ')[0]))]
    return (
      <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4">
        <div className="text-sm font-bold text-white">Nenhuma live nos últimos {lv.periodo || '90 dias'} na conta conectada.</div>
        <div className="mt-2 grid grid-cols-1 gap-2 text-[13px] text-slate-300 md:grid-cols-3">
          <div className="rounded-lg bg-black/20 p-3"><b className="text-white">1. Frequência</b><br />Uma live por semana, sempre no mesmo dia e horário (noite, 19h–22h).</div>
          <div className="rounded-lg bg-black/20 p-3"><b className="text-white">2. Produtos</b><br />Comece pelos que já vendem: {camp.slice(0, 3).join(', ') || 'os campeões'}.</div>
          <div className="rounded-lg bg-black/20 p-3"><b className="text-white">3. Roteiro</b><br />Mostre o problema, teste ao vivo (vedação, tamanho, o que cabe), oferta só durante a live.</div>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">Assim que houver lives, esta área mostra cada uma: data, duração, espectadores, pedidos e faturamento.</p>
      </div>
    )
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="text-[11px] uppercase tracking-wide text-slate-500"><tr className="border-b border-white/5"><th className="py-2 text-left">Live</th><th className="text-left">Quando</th><th className="text-right">Duração</th><th className="text-right">Espectadores</th><th className="text-right">Pedidos</th><th className="text-right">Faturamento</th><th className="text-right">R$ por espectador</th></tr></thead>
        <tbody>
          {s.map((x, i) => { const esp = n(x.viewers ?? x.total_viewers ?? x.views ?? x.unique_viewers ?? x.watch_uv); const gmv = n(x.gmv?.amount ?? x.gmv); const ped = n(x.sku_orders ?? x.orders ?? x.items_sold)
            return (
              <tr key={x.id || i} className="border-b border-white/[.04]">
                <td className="max-w-[240px] truncate py-2 text-slate-100">{x.title || x.live_title || `Live ${i + 1}`}</td>
                <td className="text-slate-400">{dt(x.start_time || x.start_date)}</td>
                <td className="text-right text-slate-400">{dur(x.duration ?? (n(x.end_time) && n(x.start_time) ? n(x.end_time) - n(x.start_time) : null))}</td>
                <td className="text-right font-semibold text-white">{esp ? num(esp) : '—'}</td>
                <td className="text-right text-slate-300">{num(ped)}</td>
                <td className="text-right font-semibold text-white">{brlk(gmv)}</td>
                <td className="text-right text-slate-300">{esp ? `R$ ${(gmv / esp).toFixed(2).replace('.', ',')}` : '—'}</td>
              </tr>
            ) })}
        </tbody>
      </table>
    </div>
  )
}

function Titulo({ icon, texto, sub }: { icon: any; texto: string; sub?: string }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-white">{icon}{texto}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-400">{sub}</div>}
    </div>
  )
}
const Vazio = ({ texto }: { texto: string }) => <div className="rounded-lg bg-white/[.03] p-4 text-sm text-slate-400">{texto}</div>
function dt(v: any) {
  if (v == null || v === '') return '—'
  const x = typeof v === 'number' || /^\d+$/.test(String(v)) ? new Date(Number(v) * (String(v).length <= 10 ? 1000 : 1)) : new Date(String(v).length === 10 ? v + 'T12:00:00' : v)
  return isNaN(x.getTime()) ? String(v) : x.toLocaleDateString('pt-BR')
}
function dur(s: any) { const x = n(s); if (!x) return '—'; const m = Math.round(x / 60); return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} min` }
