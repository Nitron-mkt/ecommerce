import { useEffect, useState } from 'react'
import { Check, X, Bot, TriangleAlert, Zap, RefreshCw, ChevronRight, ExternalLink, CircleCheck, CircleAlert, Info, Loader2, Send, Sparkles } from 'lucide-react'
import { api } from '../lib/api'
import { useFiltro, mkNome } from '../lib/filtro'
import { brl, brlCents, timeAgo } from '../lib/format'
import { Card, Badge, Spinner } from '../components/ui'

const riscoTone: Record<string, string> = { baixo: 'green', medio: 'amber', médio: 'amber', alto: 'red' }

export function Aprovacoes({ onPend }: { onPend: (n: number) => void }) {
  const [itens, setItens] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<'pendente' | 'aprovada' | 'todas'>('pendente')
  const [conf, setConf] = useState<any>(null) // modal de confirmação
  const [aviso, setAviso] = useState<{ tom: 'ok' | 'erro'; t: string } | null>(null)
  const [err, setErr] = useState('')
  const [aberto, setAberto] = useState<any>(null)
  const [sit, setSit] = useState<Record<string, string | null>>({})

  function load() {
    setLoading(true)
    api.aprovacoes(filtro).then((r) => { setItens(r.itens || []); if (filtro === 'pendente') onPend(r.itens?.length || 0) })
      .catch((e) => setErr(e.message)).finally(() => setLoading(false))
  }
  useEffect(load, [filtro])
  const carregarSit = () => api.acaoSituacao().then((r) => setSit(r.situacao || {})).catch(() => {})
  useEffect(() => { carregarSit() }, [])
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 7000); return () => clearTimeout(t) }, [aviso])

  // Reenvio de preço/estoque: 1) prévia ao vivo  2) você confirma  3) executa
  async function pedirReenvio(x: any) {
    setConf({ tipo: 'reenvio', item: x, carregando: true })
    try { const p = await api.acaoExecutar(x.id, false); setConf({ tipo: 'reenvio', item: x, previa: p }) }
    catch (e: any) { setConf({ tipo: 'reenvio', item: x, erro: e.message }) }
  }
  async function confirmarReenvio() {
    const x = conf.item; setConf({ ...conf, executando: true })
    try {
      const r = await api.acaoExecutar(x.id, true)
      if (r.ok) {
        setItens((xs) => (filtro === 'todas' ? xs.map((y) => (y.id === x.id ? { ...y, status: 'executada' } : y)) : xs.filter((y) => y.id !== x.id)))
        if (filtro === 'pendente' && x.status === 'pendente') onPend(Math.max(0, itens.length - 1))
        setAviso({ tom: 'ok', t: `Reenviado: ${x.titulo || x.referencia} · ${brlCents(r.preco)} (promo ${brlCents(r.preco_promocional)})` })
        setAberto(null)
      } else setAviso({ tom: 'erro', t: `O Anymarket recusou o reenvio (HTTP ${r.http}). Nada foi alterado.` })
    } catch (e: any) { setAviso({ tom: 'erro', t: 'Falha no reenvio: ' + e.message }) }
    setConf(null)
  }
  async function pedirDispensaLote() {
    setConf({ tipo: 'lote', carregando: true })
    try { const p = await api.acaoDispensarResolvidas(false); setConf({ tipo: 'lote', previa: p }) }
    catch (e: any) { setConf({ tipo: 'lote', erro: e.message }) }
  }
  async function confirmarDispensaLote() {
    setConf({ ...conf, executando: true })
    try {
      const r = await api.acaoDispensarResolvidas(true)
      setAviso({ tom: 'ok', t: `${r.n} propostas já resolvidas foram dispensadas.` })
      load(); carregarSit()
    } catch (e: any) { setAviso({ tom: 'erro', t: 'Falha ao dispensar: ' + e.message }) }
    setConf(null)
  }
  const aprovar = (x: any) => (x.tipo === 'reenviar_preco_estoque' ? pedirReenvio(x) : decidir(x.id, 'aprovar'))

  async function decidir(id: string, decisao: 'aprovar' | 'recusar') {
    setBusy(id)
    try {
      await api.decidir(id, decisao)
      setItens((xs) => xs.filter((x) => x.id !== id))
      setAberto(null)
      if (filtro === 'pendente') onPend(Math.max(0, itens.length - 1))
    } catch (e: any) { alert('Falha: ' + e.message) } finally { setBusy(null) }
  }

  const f = useFiltro()
  const [semData, setSemData] = useState(false)
  const vis = itens.filter((x) => f.noMk(x.marketplace) && (semData || f.noPeriodo(x.criado_em)))
  const foraData = itens.filter((x) => f.noMk(x.marketplace) && !f.noPeriodo(x.criado_em)).length
  const totalImpacto = vis.reduce((s, x) => s + (Number(x.impacto_rs) || 0), 0)
  const resolvido = (x: any) => x.tipo === 'reenviar_preco_estoque' && sit[x.id] === 'OK'
  const nResolvidas = vis.filter(resolvido).length

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Aprovações</h1>
          <p className="text-sm text-slate-400">Os agentes propõem · você decide</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-xl bg-white/5 p-1 text-sm">
            {([['pendente', 'Pendentes'], ['aprovada', 'Aprovadas (paradas)'], ['todas', 'Todas']] as const).map(([f, t]) => (
              <button key={f} onClick={() => setFiltro(f)}
                className={`rounded-lg px-3 py-1.5 font-medium ${filtro === f ? 'bg-brand-500 text-white' : 'text-slate-300'}`}>{t}</button>
            ))}
          </div>
          <button onClick={load} className="btn-ghost"><RefreshCw size={15} /> Atualizar</button>
        </div>
      </div>

      {filtro === 'pendente' && (
        <Card className="flex flex-wrap items-center gap-4 p-4">
          <div className="text-sm text-slate-300"><b className="text-white">{vis.length}</b> propostas aguardando{(f.mk !== 'todos' || vis.length !== itens.length) && <span className="text-slate-500"> · {f.mk === 'todos' ? 'todos os canais' : mkNome(f.mk)}{!semData && ` · criadas em ${f.rotulo}`}</span>}</div>
          <div className="h-5 w-px bg-white/10" />
          <div className="text-sm text-slate-300">Impacto potencial <b className="text-emerald-300">{brl(totalImpacto)}</b></div>
          {nResolvidas > 0 && (<>
            <div className="h-5 w-px bg-white/10" />
            <div className="text-sm text-slate-300"><b className="text-sky-300">{nResolvidas}</b> já voltaram a sincronizar sozinhas</div>
            <button onClick={pedirDispensaLote} className="btn ml-1 whitespace-nowrap bg-sky-500/15 text-sky-200 hover:bg-sky-500/25"><Sparkles size={15} /> Dispensar as já resolvidas</button>
          </>)}
          <div className="ml-auto hidden text-xs text-slate-500 2xl:block">Clique numa proposta para ver o que muda</div>
        </Card>
      )}

      {filtro === 'aprovada' && (
        <Card className="flex items-center gap-3 p-4 text-sm text-slate-300">
          <Info size={16} className="shrink-0 text-amber-300" />
          Propostas aprovadas que ainda não foram executadas. As de reenvio de preço/estoque podem ser executadas agora pelo botão <b className="text-white">Executar reenvio</b>.
        </Card>
      )}
      {aviso && <div className={`card flex items-center gap-2 p-3 text-sm ${aviso.tom === 'ok' ? 'text-emerald-300' : 'text-rose-300'}`}>{aviso.tom === 'ok' ? <CircleCheck size={16} /> : <CircleAlert size={16} />}{aviso.t}<button onClick={() => setAviso(null)} className="ml-auto text-slate-500 hover:text-white"><X size={14} /></button></div>}
      {err && <div className="card p-4 text-rose-400">Erro: {err}</div>}
      {!loading && !semData && foraData > 0 && (
        <div className="flex items-center gap-2 text-xs text-slate-400">
          <Info size={13} className="text-brand-300" /> {foraData} proposta{foraData > 1 ? 's' : ''} deste canal {foraData > 1 ? 'foram criadas' : 'foi criada'} fora do período escolhido.
          <button onClick={() => setSemData(true)} className="font-semibold text-brand-300 hover:text-white">Mostrar também</button>
        </div>
      )}
      {!loading && semData && <div className="text-xs text-slate-400">Mostrando propostas de qualquer data. <button onClick={() => setSemData(false)} className="font-semibold text-brand-300 hover:text-white">Voltar a filtrar pelo período</button></div>}
      {loading ? <Spinner /> : vis.length === 0 ? (
        <Card className="p-10 text-center text-slate-400">{itens.length ? "Nenhuma proposta para este filtro." : "Nada na fila. 🎉"}</Card>
      ) : (
        <div className="space-y-2.5">
          {vis.map((x) => (
            <div key={x.id} role="button" tabIndex={0} onClick={() => setAberto(x)} onKeyDown={(e) => { if (e.key === 'Enter') setAberto(x) }}
              className="card group flex cursor-pointer flex-col gap-3 p-4 transition hover:ring-1 hover:ring-brand-500/40 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="brand"><Bot size={12} /> {x.agente}</Badge>
                  <Badge tone="slate">{x.marketplace?.replace('_', ' ') || '—'}</Badge>
                  <Badge tone="blue">{x.conta}</Badge>
                  {x.risco && <Badge tone={riscoTone[x.risco] || 'slate'}><TriangleAlert size={12} /> risco {x.risco}</Badge>}
                  {x.auto_exec && <Badge tone="amber"><Zap size={12} /> auto</Badge>}
                  {resolvido(x) && <Badge tone="blue"><CircleCheck size={12} /> já sincronizou</Badge>}
                  <span className="text-[11px] text-slate-500">há {timeAgo(x.criado_em)}</span>
                </div>
                <div className="mt-1.5 truncate text-sm font-semibold text-white">{x.titulo || x.referencia || x.tipo}</div>
                <div className="text-sm text-slate-400">
                  <span className="text-slate-300">{x.acao_sugerida}</span>
                  {x.motivo && <span className="text-slate-500"> — {x.motivo}</span>}
                </div>
              </div>
              <div className="flex items-center gap-3 md:flex-col md:items-end">
                {Number(x.impacto_rs) > 0 && <div className="text-right"><div className="text-[11px] text-slate-500">impacto</div><div className="font-bold text-emerald-300">{brl(x.impacto_rs)}</div></div>}
              </div>
              <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                {x.status === 'aprovada' && x.tipo === 'reenviar_preco_estoque'
                  ? <button disabled={busy === x.id} onClick={() => pedirReenvio(x)} className="btn-ok"><Send size={15} /> Executar reenvio</button>
                  : x.status === 'pendente' && <button disabled={busy === x.id} onClick={() => aprovar(x)} className="btn-ok"><Check size={16} /> Aprovar</button>}
                {(x.status === 'pendente' || x.status === 'aprovada') && <button disabled={busy === x.id} onClick={() => decidir(x.id, 'recusar')} className="btn-no" title="Dispensar"><X size={16} /></button>}
                <ChevronRight size={18} className="text-slate-600 transition group-hover:text-brand-300" />
              </div>
            </div>
          ))}
        </div>
      )}
      {aberto && <Detalhe item={aberto} busy={busy === aberto.id} podeDecidir={aberto.status === 'pendente' || aberto.status === 'aprovada'} onClose={() => setAberto(null)}
        onDecidir={(d) => (d === 'aprovar' ? (aberto.tipo === 'reenviar_preco_estoque' ? pedirReenvio(aberto) : decidir(aberto.id, 'aprovar')) : decidir(aberto.id, 'recusar'))} />}
      {conf && <Confirmar conf={conf} onCancel={() => setConf(null)} onOk={conf.tipo === 'lote' ? confirmarDispensaLote : confirmarReenvio} />}
    </div>
  )
}

// ---- Aba lateral: o que exatamente está sendo aprovado ----
const MK: Record<string, string> = { MERCADO_LIVRE: 'Mercado Livre', SHOPEE: 'Shopee', TIKTOK_SHOP: 'TikTok Shop', SHOPIFY: 'Shopify' }
const dt = (s: any) => (s ? new Date(s).toLocaleDateString('pt-BR') : '—')
const n0 = (v: any) => (v == null ? '—' : Number(v).toLocaleString('pt-BR'))
const STATUS_ACAO: Record<string, string> = { pendente: 'Pendente', aprovada: 'Aprovada', dispensada: 'Dispensada', executada: 'Executada', encaminhada: 'Encaminhada' }

function Linha({ k, v }: { k: string; v: any }) {
  return <div className="flex items-start justify-between gap-4 py-1.5 text-sm"><span className="text-slate-400">{k}</span><span className="text-right font-medium text-white">{v}</span></div>
}
function Secao({ t, children }: { t: string; children: any }) {
  return <div className="border-t border-white/5 px-5 py-4"><div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t}</div>{children}</div>
}

function Detalhe({ item, busy, podeDecidir, onClose, onDecidir }: { item: any; busy: boolean; podeDecidir: boolean; onClose: () => void; onDecidir: (d: 'aprovar' | 'recusar') => void }) {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    setD(null); setErr('')
    api.acaoDetalhe(item.id).then(setD).catch((e) => setErr(e.message))
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc)
  }, [item.id])
  const a = d?.acao || item, an = d?.anuncio, v = d?.vendas, ex = d?.execucao, sa = d?.situacao_agora
  const delta = v ? Number(v.q30_conta) - Number(v.qprev_conta) : 0
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-xl flex-col overflow-hidden border-l border-white/10 bg-[#0e1322] shadow-2xl">
        <div className="flex items-start gap-3 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone="brand"><Bot size={12} /> {a.agente}</Badge>
              <Badge tone="slate">{MK[a.marketplace] || a.marketplace || '—'}</Badge>
              <Badge tone="blue">{a.conta}</Badge>
              {a.risco && <Badge tone={riscoTone[a.risco] || 'slate'}><TriangleAlert size={12} /> risco {a.risco}</Badge>}
              <Badge tone="slate">{STATUS_ACAO[a.status] || a.status}</Badge>
            </div>
            <h2 className="mt-2 text-lg font-bold leading-snug text-white">{a.titulo || a.referencia}</h2>
            <div className="text-xs text-slate-500">Proposta #{a.id} · criada em {dt(a.criado_em)} · referência {a.referencia || '—'}</div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white" title="Fechar (Esc)"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto pb-4">
          {err && <div className="mx-5 mb-3 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">Erro ao carregar o detalhe: {err}</div>}
          {!d && !err && <div className="flex items-center gap-2 px-5 py-8 text-sm text-slate-400"><Loader2 size={16} className="animate-spin" /> Buscando o anúncio e as vendas…</div>}

          {sa && (
            <div className={`mx-5 mb-4 flex gap-2.5 rounded-xl p-3 text-sm ${sa.codigo === 'resolvido' ? 'bg-sky-500/10 text-sky-200' : sa.codigo === 'erro' ? 'bg-rose-500/10 text-rose-200' : 'bg-white/5 text-slate-300'}`}>
              {sa.codigo === 'resolvido' ? <CircleCheck size={18} className="mt-0.5 shrink-0" /> : <CircleAlert size={18} className="mt-0.5 shrink-0" />}
              <div><b>Situação agora:</b> {sa.texto}{sa.codigo === 'resolvido' && podeDecidir && <div className="mt-1 text-sky-300/80">Sugestão: dispensar.</div>}</div>
            </div>
          )}

          {d && (<>
            <Secao t="O que você está aprovando">
              <div className="text-base font-semibold text-white">{a.acao_sugerida}</div>
              <div className="text-sm text-slate-400">Motivo: {a.motivo || '—'}</div>
              <p className="mt-2 text-sm text-slate-300">{ex?.descricao}</p>
              {ex?.envia && (
                <div className="mt-3 rounded-xl bg-white/[.03] px-3 py-1">
                  <Linha k="Envia para" v={ex.envia.endpoint} />
                  <Linha k="Anúncio no Anymarket" v={`#${ex.envia.anuncio_anymarket}`} />
                  <Linha k="Preço enviado" v={<>{brlCents(ex.envia.preco)} <span className="text-xs font-normal text-slate-500">(igual ao atual)</span></>} />
                  <Linha k="Preço promocional enviado" v={<>{brlCents(ex.envia.preco_promocional)} <span className="text-xs font-normal text-slate-500">(igual ao atual)</span></>} />
                </div>
              )}
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-white/[.03] p-2"><div className="text-slate-500">Muda preço?</div><div className="mt-0.5 font-semibold text-emerald-300">{ex?.muda_valor ? 'Sim' : 'Não'}</div></div>
                <div className="rounded-lg bg-white/[.03] p-2"><div className="text-slate-500">Execução</div><div className="mt-0.5 font-semibold text-white">{ex?.automatica ? 'Automática' : 'Manual'}</div></div>
                <div className="rounded-lg bg-white/[.03] p-2"><div className="text-slate-500">Reversível?</div><div className="mt-0.5 font-semibold text-emerald-300">{ex?.reversivel ? 'Sim' : 'Não'}</div></div>
              </div>
              <div className="mt-3 flex gap-2 rounded-xl bg-white/[.04] p-3 text-xs text-slate-300">
                <Info size={15} className="mt-0.5 shrink-0 text-brand-300" />
                {ex?.pela_cabine
                  ? <span>Ao clicar em <b className="text-white">{a.status === 'aprovada' ? 'Executar reenvio' : 'Aprovar e reenviar'}</b>, a cabine lê o preço atual no Anymarket e mostra uma prévia. <b className="text-white">Só reenvia depois que você confirmar.</b></span>
                  : <span>Aprovar <b className="text-white">registra a sua decisão</b> (a proposta vai para "aprovada"); a correção é feita manualmente.</span>}
              </div>
            </Secao>

            <Secao t="Impacto">
              <div className="flex items-baseline gap-2"><span className="text-2xl font-extrabold text-emerald-300">{brl(a.impacto_rs)}</span><span className="text-xs text-slate-500">no momento da proposta</span></div>
              <p className="mt-1 text-xs text-slate-400">{d.impacto_explicacao}</p>
              {v && (
                <div className="mt-3 rounded-xl bg-white/[.03] px-3 py-1">
                  <Linha k={`Vendas em ${MK[a.marketplace] || a.marketplace} · ${a.conta} (30 dias)`} v={<>{n0(v.q30_conta)} un · {brl(v.r30_conta)} <span className={`text-xs ${delta >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>({delta >= 0 ? '+' : ''}{delta} un vs 30d anteriores)</span></>} />
                  <Linha k="Produto em todos os canais (30 dias)" v={`${n0(v.q30_total)} un · ${brl(v.r30_total)}`} />
                  <Linha k="Produto na base inteira (hoje)" v={brl(v.rbase_total)} />
                  <Linha k="Última venda nesta conta" v={dt(v.ultima_venda_conta)} />
                </div>
              )}
            </Secao>

            <Secao t="Anúncio">
              {an ? (
                <div className="rounded-xl bg-white/[.03] px-3 py-1">
                  <Linha k="ID no marketplace" v={an.permalink ? <a href={an.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-300 hover:underline">{an.id_no_marketplace} <ExternalLink size={12} /></a> : an.id_no_marketplace || '—'} />
                  <Linha k="Status no marketplace" v={an.marketplace_status || '—'} />
                  <Linha k="Sincronização (Anymarket)" v={<span className={String(an.transmission_status).toUpperCase() === 'OK' ? 'text-emerald-300' : 'text-rose-300'}>{an.transmission_status || '—'}</span>} />
                  <Linha k="Preço atual" v={<>{brlCents(an.preco)}{an.discount_price != null && Number(an.discount_price) !== Number(an.preco) && <span className="text-xs text-slate-400"> · promo {brlCents(an.discount_price)}</span>}</>} />
                  {d.produto?.custo != null && <Linha k="Custo do produto" v={brlCents(d.produto.custo)} />}
                  {d.sku?.estoque != null && <Linha k="Estoque no Anymarket" v={`${n0(d.sku.estoque)} un`} />}
                  {d.produto?.estoque_cd != null && <Linha k="Estoque no CD" v={`${n0(d.produto.estoque_cd)} un`} />}
                  <Linha k="Atualizado em" v={dt(an.atualizado_em)} />
                </div>
              ) : <div className="text-sm text-slate-400">Anúncio não encontrado no espelho do Anymarket.</div>}
            </Secao>

            {d.outros?.length > 0 && (
              <Secao t={`Outros anúncios deste produto (${d.outros.length})`}>
                <div className="space-y-1">
                  {d.outros.map((o: any) => (
                    <div key={o.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-white/[.03]">
                      <span className="w-24 shrink-0 text-slate-400">{MK[o.marketplace] || o.marketplace}</span>
                      <span className="min-w-0 flex-1 truncate text-slate-200">{o.conta}</span>
                      <span className="max-w-[9rem] truncate text-slate-400" title={o.marketplace_status}>{o.marketplace_status}</span>
                      <span className={String(o.transmission_status).toUpperCase() === 'OK' ? 'text-emerald-300' : 'text-rose-300'}>{o.transmission_status}</span>
                      <span className="w-16 text-right font-medium text-white">{brlCents(o.discount_price ?? o.preco)}</span>
                      {o.permalink ? <a href={o.permalink} target="_blank" rel="noreferrer" className="text-brand-300"><ExternalLink size={12} /></a> : <span className="w-3" />}
                    </div>
                  ))}
                </div>
              </Secao>
            )}

            {d.historico?.length > 0 && (
              <Secao t="Propostas anteriores deste produto">
                <div className="space-y-1 text-xs">
                  {d.historico.map((h: any) => (
                    <div key={h.id} className="flex gap-2 px-2 py-1">
                      <span className="w-20 shrink-0 text-slate-500">{dt(h.criado_em)}</span>
                      <span className="min-w-0 flex-1 truncate text-slate-300">{h.tipo.replace(/_/g, ' ')} · {MK[h.marketplace] || h.marketplace} · {h.conta}</span>
                      <span className="text-slate-400">{STATUS_ACAO[h.status] || h.status}</span>
                    </div>
                  ))}
                </div>
              </Secao>
            )}
            {a.resultado && <Secao t="Resultado registrado"><div className="text-sm text-slate-300">{a.resultado}{a.executado_em && <span className="text-slate-500"> · {dt(a.executado_em)}</span>}</div></Secao>}
          </>)}
        </div>

        {podeDecidir && (
          <div className="flex gap-2 border-t border-white/10 bg-[#0b0f1c] px-5 py-3">
            {(a.status === 'pendente' || ex?.pela_cabine) && (
              <button disabled={busy} onClick={() => onDecidir('aprovar')} className={`btn-ok flex-1 justify-center ${sa?.codigo === 'resolvido' ? 'opacity-70' : ''}`}>
                {ex?.pela_cabine ? <><Send size={15} /> {a.status === 'aprovada' ? 'Executar reenvio' : 'Aprovar e reenviar'}</> : <><Check size={16} /> Aprovar</>}
              </button>
            )}
            <button disabled={busy} onClick={() => onDecidir('recusar')} className={`flex-1 justify-center ${sa?.codigo === 'resolvido' ? 'btn-ok !bg-sky-600 hover:!bg-sky-500' : 'btn-no'}`}><X size={16} /> Dispensar{sa?.codigo === 'resolvido' ? ' (já resolvido)' : ''}</button>
          </div>
        )}
      </aside>
    </div>
  )
}

// ---- Modal de confirmação (nada grava sem este clique) ----
function Confirmar({ conf, onCancel, onOk }: { conf: any; onCancel: () => void; onOk: () => void }) {
  const p = conf.previa
  const lote = conf.tipo === 'lote'
  const nada = lote && p && p.n === 0
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center p-4">
      <div className="absolute inset-0 bg-black/70" onClick={conf.executando ? undefined : onCancel} />
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#121829] p-5 shadow-2xl">
        <h3 className="text-base font-bold text-white">{lote ? 'Dispensar propostas já resolvidas' : 'Confirmar reenvio de preço e estoque'}</h3>
        {conf.carregando && <div className="mt-4 flex items-center gap-2 text-sm text-slate-400"><Loader2 size={16} className="animate-spin" /> {lote ? 'Contando…' : 'Lendo o preço atual no Anymarket…'}</div>}
        {conf.erro && <div className="mt-4 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-300">{conf.erro}</div>}
        {p && lote && (
          <p className="mt-3 text-sm text-slate-300">{nada ? 'Não há propostas pendentes já resolvidas.' : <>Vou marcar como <b className="text-white">dispensadas</b> as <b className="text-sky-300">{p.n}</b> propostas de reenvio cujo anúncio já voltou a sincronizar (OK no Anymarket). Nenhum anúncio é alterado — só a fila.</>}</p>
        )}
        {p && !lote && (
          <div className="mt-3 space-y-2 text-sm">
            <div className="font-medium text-white">{conf.item.titulo || conf.item.referencia}</div>
            <div className="rounded-xl bg-white/[.04] px-3 py-1">
              <Linha k="Anúncio no Anymarket" v={`#${p.anuncio}`} />
              <Linha k="Preço que será reenviado" v={brlCents(p.preco)} />
              <Linha k="Preço promocional" v={brlCents(p.preco_promocional)} />
              <Linha k="Sincronização agora" v={<span className={String(p.transmissao).toUpperCase() === 'OK' ? 'text-emerald-300' : 'text-rose-300'}>{p.transmissao || '—'}</span>} />
            </div>
            <p className="text-xs text-slate-400">São os valores que o anúncio já tem no Anymarket (lidos agora). O preço <b className="text-slate-200">não muda</b>; o reenvio só força uma nova sincronização com o marketplace.</p>
            {String(p.transmissao).toUpperCase() === 'OK' && <p className="text-xs text-sky-300">Este anúncio já está sincronizando normalmente — o reenvio provavelmente não é necessário.</p>}
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onCancel} disabled={conf.executando} className="btn bg-white/5 text-slate-300 hover:bg-white/10">Cancelar</button>
          {p && !nada && (
            <button onClick={onOk} disabled={conf.executando} className="btn-ok">
              {conf.executando ? <Loader2 size={15} className="animate-spin" /> : lote ? <Sparkles size={15} /> : <Send size={15} />}
              {lote ? `Dispensar ${p.n}` : 'Confirmar reenvio'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
