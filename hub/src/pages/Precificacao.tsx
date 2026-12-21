import { useEffect, useMemo, useState } from 'react'
import { Search, TrendingDown, AlertTriangle, Target, Percent, ChevronLeft, ChevronRight, Info, X, Check, ExternalLink } from 'lucide-react'
import { api } from '../lib/api'
import { useFiltro, Mk } from '../lib/filtro'
import { brlCents, num } from '../lib/format'
import { Card, Badge, Kpi, Spinner } from '../components/ui'
import { Faixa, concoMin, margemA, sugerir } from '../lib/preco'

const LIMIT = 30
const LOJAS = ['todas', 'Mundo UD', 'Nitron']
const SITS = [
  { v: 'prejuizo', l: 'Prejuízo' },
  { v: 'fina', l: 'Margem fina' },
  { v: 'saudavel', l: 'Saudáveis' },
  { v: 'todas', l: 'Todos' },
]
const chave = (it: any) => `${it.plataforma}|${it.loja}|${it.listing_id}|${it.variacao || ''}|${it.ap_id || ''}`
const mColor = (m: number | null | undefined) => m == null ? 'text-slate-500' : m < 0 ? 'text-rose-300' : m < 10 ? 'text-amber-300' : 'text-emerald-300'
const fmtM = (m: number | null | undefined) => m == null ? '—' : `${(Math.round(m * 10) / 10).toLocaleString('pt-BR')}%`
const lerPreco = (s: string) => { const v = Number(String(s).replace(/[^\d,.]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')); return isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null }

export function Precificacao({ inicial }: { inicial?: any } = {}) {
  const [loja, setLoja] = useState(inicial?.loja || 'todas')
  const [sit, setSit] = useState(inicial?.sit || 'prejuizo')
  const f = useFiltro()
  const G2L: Record<Mk, string> = { todos: 'todos', ML: 'ML', Shopee: 'Shopee', TikTok: 'TikTok' }
  const L2G: Record<string, Mk> = { todos: 'todos', ML: 'ML', Shopee: 'Shopee', TikTok: 'TikTok' }
  const [canal, setCanalLocal] = useState(inicial?.canal || G2L[f.mk])
  // quem veio do Radar com um canal escolhido também muda o filtro global; depois, o global manda
  useEffect(() => { if (inicial?.canal && L2G[inicial.canal]) f.setMk(L2G[inicial.canal]) }, [])
  useEffect(() => { setCanalLocal(G2L[f.mk]) }, [f.mk])
  const setCanal = (v: string) => { setCanalLocal(v); if (L2G[v]) f.setMk(L2G[v]) }
  const [q, setQ] = useState(inicial?.q || '')
  const [busca, setBusca] = useState(inicial?.q || '')
  const [offset, setOffset] = useState(0)
  const [d, setD] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [live, setLive] = useState<Record<string, any>>({})
  const [liveSt, setLiveSt] = useState<'' | 'carregando' | 'ok' | 'erro'>('')
  const [novo, setNovo] = useState<Record<string, string>>({})
  const [feitos, setFeitos] = useState<Record<string, number>>({})
  const [modal, setModal] = useState<any>(null)

  function load() {
    setLoading(true); setErr('')
    api.precificacao({ loja, sit, canal, q: busca, offset, limit: LIMIT })
      .then(setD).catch((e) => setErr(e.message)).finally(() => setLoading(false))
  }
  useEffect(load, [loja, sit, canal, busca, offset])
  useEffect(() => { setOffset(0) }, [loja, sit, canal, busca])

  const faixas: Faixa[] = d?.faixas_shopee || []
  const editavel = d?.itens?.length ? 'n_ofertas' in d.itens[0] : false // backend novo publicado?

  // concorrência ao vivo do catálogo ML para as linhas da página
  useEffect(() => {
    const ids = [...new Set((d?.itens || []).filter((x: any) => x.plataforma === 'ML' && /^MLB\d+$/.test(x.listing_id || '')).map((x: any) => x.listing_id))] as string[]
    setLive({}); if (!ids.length || !editavel) { setLiveSt(''); return }
    setLiveSt('carregando')
    api.precosConco(ids).then((r) => { setLive(r.itens || {}); setLiveSt('ok') }).catch(() => setLiveSt('erro'))
  }, [d])

  const linhas = useMemo(() => (d?.itens || []).map((it: any) => {
    const k = chave(it)
    const it2 = feitos[k] ? { ...it, preco_atual: feitos[k] } : it
    const conco = concoMin(it2, live[it.listing_id])
    const sug = editavel ? sugerir(it2, conco, faixas) : null
    const mAtual = editavel ? margemA(it2, Number(it2.preco_atual), faixas) : (it.margem_pct != null ? it.margem_pct / 100 : null)
    return { it: it2, k, conco, sug, mAtual }
  }), [d, live, feitos, faixas, editavel])

  const rs = d?.resumo || {}
  const total = d?.total || 0

  function abrir(row: any) {
    const p = lerPreco(novo[row.k] || '')
    if (!p) return
    setModal({ row, preco: p, fase: 'previa', carregando: true, ciente: false })
    api.precoAplicar({ plataforma: row.it.plataforma, loja: row.it.loja, listing_id: row.it.listing_id, referencia: row.it.referencia, preco: p })
      .then((r) => setModal((m: any) => m && { ...m, carregando: false, previa: r }))
      .catch((e) => setModal((m: any) => m && { ...m, carregando: false, erro: e.message }))
  }
  async function confirmar() {
    if (!modal) return
    const { row, preco, ciente } = modal
    setModal({ ...modal, carregando: true, erro: '' })
    try {
      const r = await api.precoAplicar({ plataforma: row.it.plataforma, loja: row.it.loja, listing_id: row.it.listing_id, referencia: row.it.referencia, preco, confirmar: true, forcar: ciente })
      if (r.error === 'confirmacao_extra') { setModal((m: any) => ({ ...m, carregando: false, previa: r, erro: r.msg })); return }
      setModal((m: any) => ({ ...m, carregando: false, fase: 'feito', resultado: r }))
      if (r.aplicados > 0) {
        setFeitos((f) => ({ ...f, [row.k]: preco }))
        setNovo((n) => ({ ...n, [row.k]: '' }))
      }
    } catch (e: any) { setModal((m: any) => ({ ...m, carregando: false, erro: e.message })) }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">Precificação & Margem</h1>
        <p className="text-sm text-slate-400">Margem de contribuição por anúncio (custo Sankhya + taxas/frete do motor), concorrente e preço sugerido</p>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Em prejuízo" value={num(rs.prejuizo)} sub="margem negativa" accent="rose" icon={<TrendingDown size={18} />} />
        <Kpi label="Margem fina" value={num(rs.fina)} sub="0% a 10%" accent="amber" icon={<AlertTriangle size={18} />} />
        <Kpi label="Saudáveis" value={num(rs.saudavel)} sub="≥ 10%" accent="emerald" icon={<Target size={18} />} />
        <Kpi label="Margem média" value={rs.margem_media != null ? `${rs.margem_media}%` : '—'} sub="SKUs simples" accent="brand" icon={<Percent size={18} />} />
      </div>

      <Card className="flex items-start gap-3 border-emerald-500/20 bg-emerald-500/[.06] p-3">
        <Info size={16} className="mt-0.5 shrink-0 text-emerald-300" />
        <div className="space-y-1 text-xs text-slate-300">
          <div><b className="text-emerald-200">Margem com a taxa real de cada canal.</b> <b>ML</b> = taxa realizada por referência (frete só se grátis ≥ R$79); <b>Shopee</b> = <b>20% + taxa fixa por faixa</b>; <b>TikTok</b> = 10/6% + PTE. Imposto: Mundo UD 8% (Simples) · Nitron 27,25% (Lucro Real). Kits ficam de fora. {rs.tiktok === 0 && <span className="text-amber-200">⚠️ os anúncios do TikTok estão sem custo casado — ligar o custo deles pra entrarem no cálculo.</span>}</div>
          <div><b className="text-emerald-200">Sugestão:</b> fica logo abaixo do menor concorrente (terminando em ,90), mas nunca abaixo do preço que dá <b>10% de margem</b>; sem concorrente, leva a margem a <b>20%</b>. Concorrente = vencedor do catálogo do ML ao vivo e concorrentes mapeados. <span className="text-amber-200">Shopee ainda sem concorrência (coletor sem credencial).</span></div>
          <div><b className="text-emerald-200">Editar:</b> digite o novo preço (a margem recalcula na hora) e clique em <b>Aplicar</b>: abre a prévia com as ofertas do Anymarket que vão mudar; só grava depois de <b>Confirmar</b>.</div>
        </div>
      </Card>

      {!loading && d && !editavel && (
        <Card className="border-amber-500/30 bg-amber-500/[.07] p-3 text-xs text-amber-200">
          A edição de preço e a concorrência ao vivo dependem da nova versão da função <code>hub-precos</code>, que ainda não foi publicada no Supabase. Até lá a tela mostra só a margem.
        </Card>
      )}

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
          <table className="w-full min-w-[1060px] text-sm">
            <thead className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Produto</th>
                <th className="px-3 py-3 text-right font-semibold">Preço</th>
                <th className="px-3 py-3 text-right font-semibold">Custo</th>
                <th className="px-3 py-3 text-right font-semibold" title="Embaixo: o preço mínimo para não ter prejuízo">Margem</th>
                <th className="px-3 py-3 text-right font-semibold">Menor concorrente {liveSt === 'carregando' && <span className="normal-case text-slate-600">· buscando…</span>}</th>
                <th className="px-3 py-3 text-right font-semibold">Sugerido</th>
                <th className="px-3 py-3 text-right font-semibold">Novo preço</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {linhas.map((row: any) => {
                const { it, k, conco, sug, mAtual } = row
                const pNovo = lerPreco(novo[k] || '')
                const mNovo = pNovo ? margemA(it, pNovo, faixas) : null
                const semOferta = editavel && !(it.n_ofertas > 0)
                return (
                  <tr key={k} className="align-top hover:bg-white/[.02]">
                    <td className="max-w-[260px] px-4 py-2.5">
                      <div className="truncate text-slate-200" title={it.titulo}>{it.titulo || it.referencia}</div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span>{it.referencia}</span><Badge tone="slate">{it.plataforma}</Badge><Badge tone="blue">{it.loja}</Badge>
                        {it.variacao && it.variacao.length <= 40 && !/^MLB\d+$/.test(it.variacao) && <span className="text-slate-400">{it.variacao}</span>}
                        {it.fonte && <span className="text-[10px] text-slate-600">{it.fonte}</span>}
                        {feitos[k] && <Badge tone="green">preço aplicado ✓</Badge>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-200">{brlCents(it.preco_atual)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-400">{brlCents(it.custo)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <div className={`font-bold ${mColor(mAtual != null ? mAtual * 100 : null)}`}>{fmtM(mAtual != null ? mAtual * 100 : null)}</div>
                      {it.breakeven != null && <div className="text-[10px] text-slate-500" title="Preço mínimo para não ter prejuízo">mín {brlCents(it.breakeven)}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {conco ? (
                        <div>
                          <div className={`whitespace-nowrap font-semibold ${conco.preco < Number(it.preco_atual) ? 'text-rose-300' : 'text-slate-200'}`}>
                            {brlCents(conco.preco)}
                            {conco.link && <a href={conco.link} target="_blank" rel="noreferrer" className="ml-1 inline-block align-middle text-slate-500 hover:text-white" title="Abrir anúncio do concorrente"><ExternalLink size={12} /></a>}
                          </div>
                          <div className="text-[10px] text-slate-500">{conco.fonte}</div>
                          {live[it.listing_id]?.status === 'winning' && <div className="text-[10px] text-emerald-400">você vence o catálogo</div>}
                        </div>
                      ) : live[it.listing_id]?.status === 'winning' ? <span className="text-xs text-emerald-400">você vence o catálogo</span> : <span className="text-xs text-slate-600">{it.plataforma === 'Shopee' ? 'sem dado (Shopee)' : 'sem dado'}</span>}
                    </td>
                    <td className="max-w-[190px] px-3 py-2.5 text-right">
                      {sug ? (
                        <div>
                          <div className="flex items-center justify-end gap-2">
                            <span className={`whitespace-nowrap font-semibold ${sug.tom === 'alerta' ? 'text-amber-300' : 'text-emerald-300'}`}>{brlCents(sug.preco)}</span>
                            <span className={`text-[11px] ${mColor(sug.margem != null ? sug.margem * 100 : null)}`}>{fmtM(sug.margem != null ? sug.margem * 100 : null)}</span>
                            {!semOferta && Math.abs(sug.preco - Number(it.preco_atual)) >= 0.05 && (
                              <button onClick={() => setNovo((n) => ({ ...n, [k]: sug.preco.toFixed(2).replace('.', ',') }))}
                                className="rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] text-slate-300 hover:bg-white/10" title="Copiar para o novo preço">usar</button>
                            )}
                          </div>
                          <div className="text-[10px] leading-tight text-slate-500">{sug.motivo}</div>
                        </div>
                      ) : <span className="text-xs text-slate-600">{editavel ? 'manter' : '—'}</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {!editavel ? <span className="text-xs text-slate-600">—</span> : semOferta ? (
                        <span className="text-[11px] text-slate-500" title="Não achei a oferta deste anúncio no Anymarket, então o preço não pode ser gravado por aqui.">sem oferta no Anymarket</span>
                      ) : (
                        <div className="flex flex-col items-end gap-1">
                          <div className="flex items-center gap-1.5">
                            <div className="flex items-center rounded-lg border border-white/10 bg-ink-900/60 px-2 focus-within:border-brand-400">
                              <span className="text-xs text-slate-500">R$</span>
                              <input value={novo[k] || ''} inputMode="decimal" placeholder={Number(it.preco_atual).toFixed(2).replace('.', ',')}
                                onChange={(e) => setNovo((n) => ({ ...n, [k]: e.target.value }))}
                                onKeyDown={(e) => e.key === 'Enter' && pNovo && abrir(row)}
                                className="w-20 bg-transparent py-1.5 pl-1 text-right text-sm text-white outline-none placeholder:text-slate-600" />
                            </div>
                            <button disabled={!pNovo || Math.abs(pNovo - Number(it.preco_atual)) < 0.005} onClick={() => abrir(row)}
                              className="rounded-lg bg-brand-500 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-400 disabled:cursor-not-allowed disabled:opacity-30">Aplicar</button>
                          </div>
                          {pNovo && <div className={`text-[11px] ${mColor(mNovo != null ? mNovo * 100 : null)}`}>margem {fmtM(mNovo != null ? mNovo * 100 : null)}</div>}
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
              {linhas.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-500">Nada aqui.</td></tr>}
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

      {modal && <ModalPreco modal={modal} setModal={setModal} confirmar={confirmar} />}
    </div>
  )
}

function ModalPreco({ modal, setModal, confirmar }: { modal: any; setModal: (m: any) => void; confirmar: () => void }) {
  const { row, preco, previa: pv, carregando, erro, fase, resultado, ciente } = modal
  const fechar = () => !carregando && setModal(null)
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  })
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onClick={fechar}>
      <div role="dialog" aria-modal="true" className="card w-full max-w-lg p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">{fase === 'feito' ? 'Resultado' : 'Confirmar novo preço'}</h3>
            <p className="mt-0.5 line-clamp-2 text-xs text-slate-400">{row.it.titulo} · {row.it.plataforma} · {row.it.loja}</p>
          </div>
          <button onClick={fechar} className="text-slate-500 hover:text-white" aria-label="Fechar"><X size={18} /></button>
        </div>

        {carregando && !pv && !resultado && <Spinner label="Montando a prévia…" />}

        {pv && fase !== 'feito' && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white/5 p-3">
                <div className="text-[11px] text-slate-400">Hoje</div>
                <div className="text-lg font-bold text-slate-200">{brlCents(pv.preco_atual)}</div>
                <div className={`text-xs ${mColor(pv.margem_atual)}`}>margem {fmtM(pv.margem_atual)}</div>
              </div>
              <div className="rounded-xl bg-brand-500/10 p-3 ring-1 ring-brand-500/30">
                <div className="text-[11px] text-slate-400">Novo</div>
                <div className="text-lg font-bold text-white">{brlCents(pv.preco_novo ?? preco)}</div>
                <div className={`text-xs ${mColor(pv.margem_nova)}`}>margem {fmtM(pv.margem_nova)}</div>
              </div>
            </div>
            {pv.ofertas?.length > 0 && (
              <div>
                <div className="mb-1 text-[11px] uppercase tracking-wider text-slate-500">Ofertas do Anymarket que vão mudar ({pv.ofertas.length})</div>
                <div className="max-h-40 space-y-1 overflow-auto">
                  {pv.ofertas.map((o: any) => (
                    <div key={o.offer_id} className="flex items-center justify-between rounded-lg bg-white/[.03] px-2.5 py-1.5 text-xs">
                      <span className="text-slate-300">{o.conta} <span className="text-slate-600">· {o.referencia} · oferta {o.offer_id}</span>{o.tx === 'ERROR' && <span className="ml-1 text-rose-300">· erro de transmissão</span>}</span>
                      <span className="whitespace-nowrap text-slate-400">{brlCents(o.desconto && o.desconto < o.preco ? o.desconto : o.preco)} → <b className="text-white">{brlCents(pv.preco_novo ?? preco)}</b></span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {pv.avisos?.length > 0 && (
              <ul className="space-y-1 rounded-xl border border-amber-500/30 bg-amber-500/[.07] p-3 text-xs text-amber-200">
                {pv.avisos.map((a: string) => <li key={a} className="flex gap-1.5"><AlertTriangle size={13} className="mt-0.5 shrink-0" />{a}</li>)}
              </ul>
            )}
            {pv.exige_forcar && (
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={!!ciente} onChange={(e) => setModal({ ...modal, ciente: e.target.checked })} className="h-4 w-4 accent-brand-500" />
                Estou ciente e quero aplicar mesmo assim.
              </label>
            )}
            <p className="text-[11px] text-slate-500">O preço é gravado no Anymarket, que transmite para o canal. O preço "de" (riscado) fica igual ao novo preço.</p>
          </div>
        )}

        {fase === 'feito' && resultado && (
          <div className="space-y-2 text-sm">
            {resultado.aplicados === resultado.total
              ? <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 p-3 text-emerald-200"><Check size={16} /> Preço aplicado em {resultado.total} oferta{resultado.total === 1 ? '' : 's'} do Anymarket.</div>
              : <div className="rounded-xl bg-rose-500/10 p-3 text-rose-200">Aplicado em {resultado.aplicados} de {resultado.total} ofertas.</div>}
            {(resultado.resultado || []).filter((x: any) => !x.ok).map((x: any) => (
              <div key={x.offer_id} className="text-xs text-rose-300">{x.conta} (oferta {x.offer_id}): {x.erro}</div>
            ))}
            <p className="text-[11px] text-slate-500">O canal pode levar alguns minutos para mostrar o preço novo.</p>
          </div>
        )}

        {erro && <div className="mt-3 rounded-lg bg-rose-500/10 p-2.5 text-xs text-rose-300">{erro}</div>}

        <div className="mt-4 flex justify-end gap-2">
          {fase === 'feito' ? (
            <button onClick={() => setModal(null)} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-400">Fechar</button>
          ) : (
            <>
              <button onClick={fechar} disabled={carregando} className="btn-ghost">Cancelar</button>
              <button onClick={confirmar} disabled={carregando || !pv || pv.error === 'sem_oferta_anymarket' || (pv.exige_forcar && !ciente)}
                className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-400 disabled:cursor-not-allowed disabled:opacity-40">
                {carregando ? 'Aplicando…' : 'Confirmar e aplicar'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
