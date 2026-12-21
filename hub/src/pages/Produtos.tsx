import { useEffect, useState } from 'react'
import {
  Search, Pause, Play, ExternalLink, ImageOff, ChevronLeft, ChevronRight, Package,
  Ruler, X, AlertTriangle, Check, Boxes, Layers, Store, ChevronDown, RefreshCw,
  FileText, Tag, Image as ImageIcon, ListChecks, Box,
} from 'lucide-react'
import { api } from '../lib/api'
import { useFiltro, Mk } from '../lib/filtro'
import { num } from '../lib/format'
import { Card, Badge, Kpi, Spinner } from '../components/ui'

const LIMIT = 30
const money = (v: any) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const faixa = (a: any, b: any) => (Number(a) === Number(b) ? money(a) : `${money(a)} – ${money(b)}`)
const contaLoja = (conta: string) => (/mundo|ud/i.test(conta) ? 'Mundo UD' : 'Nitron')

const CANAIS = [
  { k: 'MERCADO_LIVRE', s: 'ML', c: '#f2c14e' },
  { k: 'SHOPEE', s: 'SH', c: '#ff6a3d' },
  { k: 'TIKTOK_SHOP', s: 'TT', c: '#22d3ee' },
  { k: 'SHOPIFY', s: 'SF', c: '#9b8cff' },
]
const EST: Record<string, { cls: string; label: string }> = {
  ativo: { cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30', label: 'ativo' },
  erro: { cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40', label: 'erro' },
  pausa: { cls: 'bg-amber-500/20 text-amber-300 border-amber-500/30', label: 'pausado' },
  sem_estoque: { cls: 'bg-orange-500/15 text-orange-300 border-orange-500/30', label: 'sem estoque' },
  naopub: { cls: 'bg-white/5 text-slate-400 border-white/10', label: 'não publicado' },
  fechado: { cls: 'bg-white/5 text-slate-500 border-white/10', label: 'fechado' },
}
const MKS = [{ v: 'todos', l: 'Todos' }, { v: 'ML', l: 'Mercado Livre' }, { v: 'SHOPEE', l: 'Shopee' }, { v: 'TIKTOK', l: 'TikTok' }, { v: 'SHOPIFY', l: 'Shopify' }]
const STS = [{ v: 'todos', l: 'Qualquer estado' }, { v: 'ativo', l: 'Ativo' }, { v: 'erro', l: 'Em erro' }, { v: 'pausa', l: 'Pausado' }, { v: 'sem_estoque', l: 'Sem estoque' }, { v: 'naopub', l: 'Não publicado' }, { v: 'fechado', l: 'Fechado' }]

function ChannelChips({ canais }: { canais: any }) {
  return (
    <div className="flex flex-wrap gap-1">
      {CANAIS.map((ch) => {
        const info = canais?.[ch.k]
        if (!info) return <span key={ch.k} className="rounded-md border border-white/5 px-1.5 py-0.5 text-[10px] text-slate-700">{ch.s}</span>
        const e = EST[info.e] || EST.fechado
        return (
          <span key={ch.k} title={`${ch.s}: ${e.label} · ${info.n} anúncio(s)${info.erro ? ` · ${info.erro} em erro` : ''}`}
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${e.cls}`}>
            <span style={{ color: ch.c }}>{ch.s}</span>
            <span className="opacity-80">{info.n}</span>
            {info.e === 'erro' && <AlertTriangle size={9} />}
          </span>
        )
      })}
    </div>
  )
}

export function Produtos() {
  const f = useFiltro()
  const G2L: Record<Mk, string> = { todos: 'todos', ML: 'ML', Shopee: 'SHOPEE', TikTok: 'TIKTOK' }
  const L2G: Record<string, Mk> = { todos: 'todos', ML: 'ML', SHOPEE: 'Shopee', TIKTOK: 'TikTok' }
  const [mk, setMkLocal] = useState(G2L[f.mk])
  useEffect(() => { setMkLocal(G2L[f.mk]) }, [f.mk])
  const setMk = (v: string) => { setMkLocal(v); if (L2G[v]) f.setMk(L2G[v]) }
  const [st, setSt] = useState('todos')
  const [cat, setCat] = useState('todos')
  const [foto, setFoto] = useState('todas')
  const [conta, setConta] = useState('todos')
  const [q, setQ] = useState('')
  const [busca, setBusca] = useState('')
  const [offset, setOffset] = useState(0)
  const [d, setD] = useState<any>(null)
  const [facets, setFacets] = useState<any>({ contas: [] })
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [ref, setRef] = useState<string | null>(null)
  const [ficha, setFicha] = useState<any>(null)
  const [fichaLoad, setFichaLoad] = useState(false)
  const [tab, setTab] = useState('geral')
  const [busy, setBusy] = useState<string | null>(null)
  const [prog, setProg] = useState<any>(null)
  const [bulkBusy, setBulkBusy] = useState(false)

  function load() {
    setLoading(true); setErr(''); setSel(new Set())
    api.catProdutos({ mk, st, cat, foto, conta, q: busca, offset, limit: LIMIT })
      .then(setD).catch((e) => setErr(e.message)).finally(() => setLoading(false))
  }
  useEffect(load, [mk, st, cat, foto, conta, busca, offset])
  useEffect(() => { setOffset(0) }, [mk, st, cat, foto, conta, busca])
  useEffect(() => { api.catFacets().then(setFacets).catch(() => {}) }, [])

  function abrir(r: string) {
    setRef(r); setFicha(null); setFichaLoad(true); setTab('geral')
    api.amFicha(r).then((res) => setFicha(res.produto || { error: res.error })).finally(() => setFichaLoad(false))
  }

  async function listAcao(mlid: string, conta: string, acao: 'pausar' | 'ativar') {
    setBusy(mlid)
    try {
      const r = await api.produtosAcao({ loja: contaLoja(conta), item_id: mlid, acao })
      if (r.ok && ref) { const res = await api.amFicha(ref); setFicha(res.produto || ficha) }
      else if (!r.ok) alert('Falha: ' + (r.resposta?.message || r.http))
    } catch (e: any) { alert('Erro: ' + e.message) } finally { setBusy(null) }
  }

  // estado do anúncio por canal (pub + tx)
  function estadoMk(m: any): string {
    if (m.tx === 'ERROR') return 'erro'
    return ({ ACTIVE: 'ativo', PAUSED: 'pausa', WITHOUT_STOCK: 'sem_estoque', UNPUBLISHED: 'naopub', CLOSED: 'fechado' } as any)[m.pub] || 'fechado'
  }

  const itens = d?.itens || []
  const total = d?.total || 0
  const resumo = d?.resumo || {}

  function toggleSel(r: string) { setSel((s) => { const n = new Set(s); n.has(r) ? n.delete(r) : n.add(r); return n }) }
  function selAll() { setSel((s) => s.size === itens.length ? new Set() : new Set(itens.map((x: any) => x.referencia))) }

  // lote: pausar/ativar TODOS os anúncios ML das referências selecionadas (busca o detalhe de cada uma)
  async function bulkML(acao: 'pausar' | 'ativar') {
    const refs = itens.filter((x: any) => sel.has(x.referencia))
    if (!refs.length) return
    setBulkBusy(true)
    setProg({ titulo: `${acao === 'pausar' ? 'Pausar' : 'Ativar'} no Mercado Livre`, total: refs.length, done: 0, results: refs.map((x: any) => ({ id: x.referencia, title: x.titulo, estado: 'fila' })) })
    const alvoEstado = acao === 'pausar' ? 'ativo' : 'pausa'
    for (const rf of refs) {
      setProg((p: any) => ({ ...p, results: p.results.map((r: any) => r.id === rf.referencia ? { ...r, estado: 'processando' } : r) }))
      let estado = 'falhou'
      try {
        const dt = await api.catProduto(rf.referencia)
        const alvos = (dt.exposicoes || []).filter((e: any) => e.marketplace === 'MERCADO_LIVRE' && e.mlid && e.estado === alvoEstado)
        if (!alvos.length) estado = 'nada a fazer'
        else {
          const rs = await Promise.all(alvos.map((e: any) => api.produtosAcao({ loja: contaLoja(e.conta), item_id: e.mlid, acao }).catch(() => null)))
          estado = rs.some((x: any) => x?.ok) ? 'atualizado' : 'falhou'
        }
      } catch { estado = 'falhou' }
      setProg((p: any) => ({ ...p, done: p.done + 1, results: p.results.map((r: any) => r.id === rf.referencia ? { ...r, estado } : r) }))
    }
    setBulkBusy(false); setSel(new Set())
  }

  const estadoBadge = (e: string) => {
    const map: any = { atualizado: ['green', 'atualizado'], 'nada a fazer': ['slate', 'nada a fazer'], falhou: ['red', 'falhou'], processando: ['brand', 'processando…'], fila: ['slate', 'na fila'] }
    const [tone, label] = map[e] || ['slate', e]
    return <Badge tone={tone}>{label}</Badge>
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Produtos & Anúncios</h1>
          <p className="text-sm text-slate-400">Catálogo multicanal — {num(total)} produtos, {num(resumo.ml)} anúncios ML · {num(resumo.shopee)} Shopee · {num(resumo.tiktok)} TikTok · {num(resumo.shopify)} Shopify</p>
        </div>
        <button onClick={load} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-sm text-slate-200 hover:bg-white/10"><RefreshCw size={14} /> Atualizar</button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Produtos (referências)" value={num(resumo.produtos)} sub="no catálogo multicanal" accent="brand" icon={<Boxes size={18} />} />
        <button onClick={() => setSt('erro')} className="text-left">
          <Kpi label="Em erro de transmissão" value={num(resumo.em_erro)} sub="clique para filtrar" accent="rose" icon={<AlertTriangle size={18} />} />
        </button>
        <Kpi label="Com anúncio ativo" value={num(resumo.com_ativo)} sub="pelo menos um canal no ar" accent="emerald" icon={<Check size={18} />} />
        <button onClick={() => setFoto('sem')} className="text-left">
          <Kpi label="Sem foto" value={num(resumo.sem_foto)} sub="clique para filtrar" accent="amber" icon={<ImageOff size={18} />} />
        </button>
      </div>

      {/* FILTROS */}
      <Card className="flex flex-wrap items-center gap-2 p-3">
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {MKS.map((m) => (
            <button key={m.v} onClick={() => setMk(m.v)} className={`rounded-lg px-2.5 py-1.5 font-medium ${mk === m.v ? 'bg-brand-500 text-white' : 'text-slate-300 hover:text-white'}`}>{m.l}</button>
          ))}
        </div>
        <select value={st} onChange={(e) => setSt(e.target.value)} className="rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-slate-200 outline-none">
          {STS.map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
        </select>
        <select value={conta} onChange={(e) => setConta(e.target.value)} className="max-w-[170px] rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-slate-200 outline-none">
          <option value="todos">Todas as contas</option>
          {(facets.contas || []).map((c: any) => <option key={c.conta} value={c.conta}>{c.conta} ({c.n})</option>)}
        </select>
        <select value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-slate-200 outline-none">
          <option value="todos">Catálogo + próprio</option>
          <option value="sim">Só catálogo</option>
          <option value="nao">Só próprio</option>
        </select>
        <select value={foto} onChange={(e) => setFoto(e.target.value)} className="rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-slate-200 outline-none">
          <option value="todas">Fotos: todas</option>
          <option value="sem">Sem foto</option>
          <option value="poucas">Poucas (1–2)</option>
        </select>
        <div className="flex min-w-[200px] flex-1 items-center gap-2 rounded-xl border border-white/10 bg-ink-900/60 px-3">
          <Search size={15} className="text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setBusca(q)}
            placeholder="Buscar título ou REF…" className="w-full bg-transparent py-2 text-sm text-white outline-none placeholder:text-slate-600" />
          {q && <button onClick={() => { setQ(''); setBusca('') }} className="text-xs text-slate-500 hover:text-white">limpar</button>}
        </div>
      </Card>

      {sel.size > 0 && (
        <Card className="sticky top-16 z-20 flex flex-wrap items-center gap-3 border-brand-500/30 bg-brand-500/[.1] p-3 backdrop-blur">
          <span className="text-sm font-semibold text-white">{sel.size} produto(s) selecionado(s)</span>
          <span className="text-xs text-slate-400">ações no Mercado Livre (demais canais em breve)</span>
          <div className="ml-auto flex flex-wrap gap-2">
            <button disabled={bulkBusy} onClick={() => bulkML('ativar')} className="btn-ok"><Play size={14} /> Ativar ML</button>
            <button disabled={bulkBusy} onClick={() => bulkML('pausar')} className="btn-ghost"><Pause size={14} /> Pausar ML</button>
            <button onClick={() => setSel(new Set())} className="btn-ghost">Limpar</button>
          </div>
        </Card>
      )}

      {err && <div className="card p-4 text-rose-400">Erro: {err}</div>}
      {loading ? <Spinner label="Carregando catálogo…" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-sm">
            <thead className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-3 py-3"><input type="checkbox" checked={itens.length > 0 && sel.size === itens.length} onChange={selAll} className="h-4 w-4 cursor-pointer accent-[#6474ff]" /></th>
                <th className="px-3 py-3 font-semibold">Produto</th>
                <th className="px-3 py-3 font-semibold">Canais</th>
                <th className="px-3 py-3 text-right font-semibold">Preço</th>
                <th className="px-3 py-3 text-right font-semibold">Estoque</th>
                <th className="px-3 py-3 text-right font-semibold">Vendas</th>
                <th className="px-3 py-3 text-center font-semibold">Fotos</th>
                <th className="px-3 py-3 text-right font-semibold"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {itens.map((it: any) => (
                <tr key={it.referencia} className={`cursor-pointer hover:bg-white/[.03] ${sel.has(it.referencia) ? 'bg-brand-500/[.06]' : ''}`} onClick={() => abrir(it.referencia)}>
                  <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={sel.has(it.referencia)} onChange={() => toggleSel(it.referencia)} className="h-4 w-4 cursor-pointer accent-[#6474ff]" /></td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-3">
                      {it.thumb ? <img src={it.thumb} alt="" loading="lazy" className="h-11 w-11 shrink-0 rounded-lg border border-white/10 object-cover" /> : <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-white/5"><Package size={16} className="text-slate-600" /></div>}
                      <div className="min-w-0 max-w-[280px]">
                        <div className="truncate text-slate-200">{it.titulo}</div>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-mono">{it.referencia}</span>
                          {it.classe && <span className={`rounded px-1 ${it.classe === 'A' ? 'bg-emerald-500/15 text-emerald-300' : it.classe === 'B' ? 'bg-amber-500/15 text-amber-300' : 'bg-white/5 text-slate-400'}`}>{it.classe}</span>}
                          {it.tem_catalogo && <span className="rounded bg-sky-500/10 px-1 text-sky-300/80">catálogo</span>}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5"><ChannelChips canais={it.canais} /></td>
                  <td className="px-3 py-2.5 text-right text-slate-300 whitespace-nowrap">{faixa(it.preco_min, it.preco_max)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{num(it.estoque)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{num(it.vendas)}</td>
                  <td className="px-3 py-2.5 text-center">
                    <span className={`inline-flex items-center gap-1 ${Number(it.fotos) <= 2 ? 'text-amber-300' : 'text-slate-400'}`}>
                      {Number(it.fotos) <= 2 && <ImageOff size={13} />}{num(it.fotos)}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right"><ChevronDown size={15} className="inline text-slate-500" /></td>
                </tr>
              ))}
              {itens.length === 0 && <tr><td colSpan={8} className="px-4 py-10 text-center text-slate-500">Nenhum produto encontrado com esses filtros.</td></tr>}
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

      {/* FICHA DO PRODUTO (drawer estilo Anymarket, ao vivo da API) */}
      {ref && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setRef(null)}>
          <div className="flex h-full w-full max-w-3xl flex-col border-l border-white/10 bg-ink-850" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3 border-b border-white/5 px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                {ficha?.imagens?.[0]?.url && <img src={ficha.imagens[0].url} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-white/10 object-cover" />}
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">{ficha?.titulo || ref}</div>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500">
                    <span>{ref}</span>
                    {ficha?.id && <span className="text-slate-600">· AM {ficha.id}</span>}
                    {ficha && <span className={`rounded px-1 font-sans ${ficha.ativo ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-slate-400'}`}>{ficha.ativo ? 'ativo' : 'inativo'}</span>}
                  </div>
                </div>
              </div>
              <button onClick={() => setRef(null)} className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white"><X size={18} /></button>
            </div>

            {fichaLoad && <div className="p-6"><Spinner label="Abrindo a ficha no Anymarket…" /></div>}
            {ficha?.error && <div className="p-6 text-sm text-amber-300">Não consegui abrir a ficha viva: {ficha.error}. (A referência pode não ter product_id no espelho.)</div>}
            {ficha && !ficha.error && !fichaLoad && (() => {
              const TABS = [
                { k: 'geral', l: 'Geral', icon: FileText },
                { k: 'dimensoes', l: 'Dimensões', icon: Ruler },
                { k: 'caracteristicas', l: `Características (${ficha.caracteristicas?.length || 0})`, icon: ListChecks },
                { k: 'imagens', l: `Imagens (${ficha.imagens?.length || 0})`, icon: ImageIcon },
                { k: 'skus', l: `SKUs (${ficha.skus?.length || 0})`, icon: Layers },
                { k: 'marketplaces', l: 'Marketplaces', icon: Store },
              ]
              return (
                <>
                  <div className="flex gap-1 overflow-x-auto border-b border-white/5 px-4">
                    {TABS.map((t) => {
                      const Ic = t.icon
                      return (
                        <button key={t.k} onClick={() => setTab(t.k)}
                          className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-[13px] font-medium ${tab === t.k ? 'border-brand-500 text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}>
                          <Ic size={14} /> {t.l}
                        </button>
                      )
                    })}
                  </div>

                  <div className="min-h-0 flex-1 overflow-y-auto p-5">
                    {tab === 'geral' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-3">
                          {[
                            ['Categoria', ficha.categoria?.path], ['Marca', ficha.marca?.name], ['NCM', ficha.ncm?.id],
                            ['Origem', ficha.origem?.description], ['Gênero', ficha.genero], ['Tipo', ficha.tipo],
                            ['Garantia', `${ficha.garantia || 0} meses`], ['Fator de preço', ficha.priceFactor], ['Escopo de preço', ficha.escopoPreco],
                          ].map(([l, v]) => (
                            <div key={l as string}><div className="text-[11px] uppercase tracking-wide text-slate-500">{l}</div><div className="text-slate-200">{v ?? '—'}</div></div>
                          ))}
                        </div>
                        <div>
                          <div className="mb-1.5 text-[11px] uppercase tracking-wide text-slate-500">Descrição</div>
                          <div className="prose-invert max-h-80 overflow-y-auto rounded-xl bg-white/[.03] p-4 text-[13px] leading-relaxed text-slate-300 [&_b]:text-white" dangerouslySetInnerHTML={{ __html: ficha.descricao || '<i>sem descrição</i>' }} />
                        </div>
                      </div>
                    )}

                    {tab === 'dimensoes' && (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {[['Altura', ficha.altura, 'cm'], ['Largura', ficha.largura, 'cm'], ['Comprimento', ficha.comprimento, 'cm'], ['Peso', ficha.peso, 'kg']].map(([l, v, un]) => (
                          <div key={l as string} className="rounded-xl bg-white/[.03] p-4 text-center">
                            <div className="text-2xl font-extrabold text-white">{v ?? '—'}<span className="ml-1 text-xs text-slate-500">{un}</span></div>
                            <div className="mt-1 text-[11px] uppercase tracking-wide text-slate-500">{l}</div>
                          </div>
                        ))}
                      </div>
                    )}

                    {tab === 'caracteristicas' && (
                      <div className="space-y-1">
                        {(ficha.caracteristicas || []).map((ch: any, i: number) => (
                          <div key={i} className="flex items-center gap-3 rounded-lg bg-white/[.03] px-3 py-1.5 text-sm">
                            <span className="w-44 shrink-0 text-slate-400">{ch.nome}</span>
                            <span className="min-w-0 flex-1 text-slate-200">{ch.valor}</span>
                          </div>
                        ))}
                        {(ficha.caracteristicas || []).length === 0 && <div className="text-sm text-slate-500">Sem características cadastradas.</div>}
                      </div>
                    )}

                    {tab === 'imagens' && (
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {(ficha.imagens || []).map((im: any, i: number) => (
                          <a key={i} href={im.url} target="_blank" rel="noreferrer" className="group relative aspect-square overflow-hidden rounded-lg border border-white/10 bg-white/5">
                            <img src={im.thumb || im.url} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                            {im.main && <span className="absolute left-1 top-1 rounded bg-brand-500/80 px-1 text-[10px] text-white">principal</span>}
                            <span className="absolute right-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white">{im.index}</span>
                          </a>
                        ))}
                        {(ficha.imagens || []).length === 0 && <div className="col-span-full text-sm text-slate-500">Sem imagens.</div>}
                      </div>
                    )}

                    {tab === 'skus' && (
                      <div className="space-y-2">
                        {(ficha.skus || []).map((s: any) => (
                          <div key={s.id} className="rounded-xl bg-white/[.03] p-3">
                            <div className="flex items-center gap-2">
                              <Box size={14} className="text-slate-500" />
                              <span className="flex-1 truncate text-sm text-slate-200">{s.titulo}</span>
                              <span className="text-sm font-semibold text-white">{money(s.preco)}</span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                              <span className="font-mono">REF {s.ref}</span>
                              <span className="font-mono">EAN {s.ean || '—'}</span>
                              <span>{num(s.estoque)} un em estoque</span>
                              <span>{s.volumes} volume(s)</span>
                              {(s.variacoes || []).map((v: any, j: number) => <span key={j} className="rounded bg-white/5 px-1.5 py-0.5 text-slate-300">{v.tipo}: {v.valor}</span>)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {tab === 'marketplaces' && (
                      <div className="space-y-4">
                        {(ficha.skus || []).map((s: any) => (
                          <div key={s.id}>
                            {(ficha.skus.length > 1) && <div className="mb-1.5 text-[11px] font-semibold text-slate-400">SKU {s.ref} {(s.variacoes || []).map((v: any) => `· ${v.valor}`).join(' ')}</div>}
                            <div className="space-y-1.5">
                              {CANAIS.map((cx) => {
                                const rows = (s.marketplaces || []).filter((m: any) => m.canal === cx.k)
                                if (!rows.length) return null
                                return (
                                  <div key={cx.k}>
                                    <div className="mb-1 mt-1.5 text-[11px] font-bold" style={{ color: cx.c }}>{cx.k.replace('_', ' ')}</div>
                                    {rows.map((m: any, i: number) => {
                                      const estd = estadoMk(m); const est = EST[estd] || EST.fechado
                                      const isML = m.canal === 'MERCADO_LIVRE' && m.id_mkt
                                      return (
                                        <div key={i} className="flex items-center gap-2 rounded-lg bg-white/[.02] px-2.5 py-1.5 text-sm">
                                          <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${est.cls}`}>{est.label}</span>
                                          {m.tx === 'ERROR' && <span className="shrink-0 text-[10px] text-rose-400">transm. ✕</span>}
                                          <div className="min-w-0 flex-1">
                                            <div className="truncate text-[12px] text-slate-300">{m.titulo || m.conta}</div>
                                            <div className="truncate text-[10px] text-slate-500">{m.conta}{m.catalogo ? ' · catálogo' : ''}{m.fields?.listing_type_id ? ` · ${m.fields.listing_type_id}` : ''}{m.fields?.free_shipping === 'true' ? ' · frete grátis' : ''}</div>
                                          </div>
                                          <span className="shrink-0 text-slate-300">{money(m.preco)}</span>
                                          {isML && (
                                            <button disabled={busy === m.id_mkt} onClick={() => listAcao(m.id_mkt, m.conta, estd === 'ativo' ? 'pausar' : 'ativar')}
                                              className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-semibold ${estd === 'ativo' ? 'bg-white/5 text-slate-200 hover:bg-amber-500/70 hover:text-white' : 'bg-emerald-500/70 text-white hover:bg-emerald-400'}`}>
                                              {estd === 'ativo' ? 'pausar' : 'ativar'}
                                            </button>
                                          )}
                                          {m.permalink && <a href={m.permalink} target="_blank" rel="noreferrer" className="shrink-0 text-slate-500 hover:text-white"><ExternalLink size={13} /></a>}
                                        </div>
                                      )
                                    })}
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        ))}
                        <p className="text-[11px] text-slate-500">Dados ao vivo do Anymarket. Pausar/ativar atua direto no anúncio do Mercado Livre; escrita de preço e (re)transmissão via Anymarket entram a seguir.</p>
                      </div>
                    )}
                  </div>
                </>
              )
            })()}
          </div>
        </div>
      )}

      {/* progresso lote */}
      {prog && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
          <div className="card max-h-[85vh] w-full max-w-md overflow-y-auto p-5">
            <div className="mb-3 flex items-center gap-2">
              <RefreshCw size={18} className="text-brand-300" />
              <h3 className="font-bold text-white">{prog.titulo}</h3>
              <span className="ml-auto text-sm text-slate-400">{prog.done}/{prog.total}</span>
            </div>
            <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-white/5">
              <div className="h-full bg-brand-500 transition-all" style={{ width: `${(prog.done / prog.total) * 100}%` }} />
            </div>
            <div className="space-y-1.5">
              {prog.results.map((r: any) => (
                <div key={r.id} className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 truncate text-slate-300">{r.title}</span>
                  <span className="ml-auto shrink-0">{estadoBadge(r.estado)}</span>
                </div>
              ))}
            </div>
            {!bulkBusy && <button onClick={() => { setProg(null); load() }} className="btn-primary mt-4 w-full">Fechar</button>}
          </div>
        </div>
      )}
    </div>
  )
}
