import { useEffect, useState } from 'react'
import { Megaphone, Info, TrendingUp, Target, Wallet, AlertTriangle, Plus, Pause, Play, Lock, X } from 'lucide-react'
import { api } from '../lib/api'
import { useFiltro, dataBR } from '../lib/filtro'
import { brl, brlCents, num } from '../lib/format'
import { Card, Badge, Spinner, SectionTitle, Kpi, AvisoCanal } from '../components/ui'

export function Ads() {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  const [write, setWrite] = useState<{ pode: boolean; motivo?: string } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [novo, setNovo] = useState(false)
  const [form, setForm] = useState({ nome: '', budget: 50, roas_target: 10 })
  const [msg, setMsg] = useState('')

  const f = useFiltro()
  const [carregando, setCarregando] = useState(false)
  function load() {
    setCarregando(true)
    api.ads(f.de, f.ate).then(setD).catch((e) => setErr(e.message)).finally(() => setCarregando(false))
  }
  useEffect(() => { api.adsCheck('Mundo UD').then((r) => setWrite({ pode: !!r.pode_escrever, motivo: r.motivo })).catch(() => setWrite({ pode: false })) }, [])
  useEffect(load, [f.de, f.ate])

  async function toggle(loja: string, c: any) {
    setBusy(c.id); setMsg('')
    const novoStatus = c.status === 'active' ? 'paused' : 'active'
    try {
      const r = await api.adsAcao({ loja, acao: 'status', campaign_id: c.id, status: novoStatus })
      if (r.ok) { setMsg(`"${c.nome}" → ${novoStatus === 'active' ? 'ativada' : 'pausada'}.`); load() }
      else setMsg(`Falha: ${r.resposta?.message || r.http}. ${r.dica || ''}`)
    } catch (e: any) { setMsg('Erro: ' + e.message) } finally { setBusy(null) }
  }

  async function criar(loja: string) {
    if (!form.nome.trim()) { setMsg('Dê um nome à campanha.'); return }
    setBusy('novo'); setMsg('')
    try {
      const r = await api.adsAcao({ loja, acao: 'criar', nome: form.nome, budget: form.budget, roas_target: form.roas_target })
      if (r.ok) { setMsg(`Campanha "${form.nome}" criada (pausada, R$${form.budget}/dia). Ative quando quiser.`); setNovo(false); setForm({ nome: '', budget: 50, roas_target: 10 }); load() }
      else setMsg(`Falha: ${r.resposta?.message || r.http}. ${r.dica || ''}`)
    } catch (e: any) { setMsg('Erro: ' + e.message) } finally { setBusy(null) }
  }

  if (err) return <div className="card p-6 text-rose-400">Erro: {err}</div>
  if (!d) return <Spinner label="Puxando o Mercado Ads ao vivo…" />

  const contas = d.contas || []
  const tot = contas.reduce((a: any, c: any) => { a.gasto += c.resumo?.gasto || 0; a.vendas += c.resumo?.vendas || 0; a.campanhas += c.resumo?.campanhas || 0; return a }, { gasto: 0, vendas: 0, campanhas: 0 })
  const roasGeral = tot.gasto ? tot.vendas / tot.gasto : null
  const acosGeral = tot.vendas ? (tot.gasto / tot.vendas) * 100 : null
  const podeEscrever = write?.pode

  return (
    <div className="space-y-5">
      <AvisoCanal so="ML" tela="Publicidade (Mercado Ads)" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Publicidade · Mercado Ads</h1>
          <p className="text-sm text-slate-400">Product Ads ao vivo · {dataBR(d.periodo?.de)} a {dataBR(d.periodo?.ate)}{carregando && ' · atualizando…'}</p>
          {d.periodo?.ajustado && <p className="text-xs text-amber-300">O Mercado Ads só guarda os últimos 90 dias — o início foi ajustado para {dataBR(d.periodo?.de)}.</p>}
        </div>
        <button onClick={() => podeEscrever && setNovo((v) => !v)} disabled={!podeEscrever}
          className={podeEscrever ? 'btn-primary' : 'btn-ghost cursor-not-allowed opacity-50'} title={podeEscrever ? '' : 'Escrita bloqueada pelo Mercado Ads'}>
          {podeEscrever ? <Plus size={15} /> : <Lock size={14} />} Nova campanha (R$50/dia)
        </button>
      </div>

      {write && !podeEscrever && (
        <Card className="flex items-start gap-3 border-amber-500/25 bg-amber-500/[.07] p-4">
          <Lock size={18} className="mt-0.5 text-amber-300" />
          <div className="text-sm text-slate-300">
            <b className="text-amber-200">Escrita de Ads bloqueada pelo Mercado Ads.</b> A leitura funciona, mas criar/pausar/ajustar verba está negado
            {write.motivo ? <> (“{write.motivo}”)</> : null}. É uma liberação única da conta: no <b>Mercado Livre → Publicidade/Mercado Ads</b>, autorize o acesso de <b>escrita</b> do aplicativo da integração. Assim que liberar, os botões abaixo ativam sozinhos.
          </div>
        </Card>
      )}

      {msg && <Card className="flex items-center gap-2 p-3 text-sm text-slate-200"><Info size={15} className="text-brand-300" />{msg}<button onClick={() => setMsg('')} className="ml-auto text-slate-500 hover:text-white"><X size={14} /></button></Card>}

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Investido (30d)" value={brl(tot.gasto)} accent="amber" icon={<Wallet size={18} />} />
        <Kpi label="Vendas por Ads" value={brl(tot.vendas)} accent="emerald" icon={<TrendingUp size={18} />} />
        <Kpi label="ROAS geral" value={roasGeral ? `${roasGeral.toFixed(1)}x` : '—'} sub="retorno sobre o investido" accent="brand" icon={<TrendingUp size={18} />} />
        <Kpi label="ACOS geral" value={acosGeral ? `${acosGeral.toFixed(1)}%` : '—'} sub={`${tot.campanhas} campanhas`} accent="sky" icon={<Target size={18} />} />
      </div>

      {novo && podeEscrever && (
        <Card className="p-5">
          <SectionTitle>Nova campanha (Mundo UD)</SectionTitle>
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[220px]">
              <label className="text-xs text-slate-400">Nome</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Ex.: Potes Ultra Forte — 10% ACOS"
                className="mt-1 w-full rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-white outline-none" />
            </div>
            <div>
              <label className="text-xs text-slate-400">Verba/dia (R$)</label>
              <input type="number" value={form.budget} onChange={(e) => setForm({ ...form, budget: Number(e.target.value) })}
                className="mt-1 w-28 rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-white outline-none" />
            </div>
            <div>
              <label className="text-xs text-slate-400">Meta ROAS</label>
              <input type="number" value={form.roas_target} onChange={(e) => setForm({ ...form, roas_target: Number(e.target.value) })}
                className="mt-1 w-24 rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-white outline-none" />
            </div>
            <button onClick={() => criar('Mundo UD')} disabled={busy === 'novo'} className="btn-primary">{busy === 'novo' ? 'Criando…' : 'Criar (pausada)'}</button>
          </div>
          <p className="mt-2 text-xs text-slate-500">Nasce pausada — não gasta nada até você ativar.</p>
        </Card>
      )}

      {contas.map((ct: any) => (
        <Card key={ct.loja} className="p-5">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h3 className="text-base font-bold text-white">{ct.loja}</h3>
            {ct.advertiser && <code className="rounded bg-white/5 px-1.5 py-0.5 text-[11px] text-slate-400">adv {ct.advertiser}</code>}
            {ct.erro ? (
              <Badge tone="amber"><AlertTriangle size={12} /> sem acesso agora ({ct.erro})</Badge>
            ) : (
              <div className="ml-auto flex flex-wrap items-center gap-4 text-sm">
                <span className="text-slate-400">Gasto <b className="text-white">{brl(ct.resumo.gasto)}</b></span>
                <span className="text-slate-400">Vendas <b className="text-emerald-300">{brl(ct.resumo.vendas)}</b></span>
                <span className="text-slate-400">ROAS <b className="text-brand-300">{ct.resumo.roas ? ct.resumo.roas.toFixed(1) + 'x' : '—'}</b></span>
                <span className="text-slate-400">ACOS <b className="text-white">{ct.resumo.acos ? ct.resumo.acos.toFixed(1) + '%' : '—'}</b></span>
              </div>
            )}
          </div>

          {!ct.erro && (
            <div className="overflow-x-auto rounded-xl border border-white/5">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-white/[.03] text-left text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Campanha</th>
                    <th className="px-3 py-2 text-right font-semibold">Verba/dia</th>
                    <th className="px-3 py-2 text-right font-semibold">Gasto</th>
                    <th className="px-3 py-2 text-right font-semibold">Vendas</th>
                    <th className="px-3 py-2 text-right font-semibold">ACOS</th>
                    <th className="px-3 py-2 text-right font-semibold">ROAS</th>
                    <th className="px-3 py-2 text-right font-semibold">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {ct.campanhas.map((c: any) => {
                    const acosOk = c.acos != null && c.acos_target != null && c.acos <= c.acos_target * 1.1
                    const ativa = c.status === 'active'
                    return (
                      <tr key={c.id} className="hover:bg-white/[.02]">
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <span className={`h-2 w-2 rounded-full ${ativa ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                            <span className="font-medium text-slate-200">{c.nome}</span>
                          </div>
                          <div className="pl-4 text-[11px] text-slate-500">meta ACOS {c.acos_target}% · {num(c.clicks)} cliques · CPC {brlCents(c.cpc)}</div>
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-300">{brl(c.daily_budget)}</td>
                        <td className="px-3 py-2.5 text-right text-slate-300">{brlCents(c.cost)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-emerald-300">{brl(c.vendas)}</td>
                        <td className="px-3 py-2.5 text-right"><span className={acosOk ? 'text-emerald-300' : c.acos ? 'text-amber-300' : 'text-slate-500'}>{c.acos != null ? c.acos.toFixed(1) + '%' : '—'}</span></td>
                        <td className="px-3 py-2.5 text-right font-semibold text-white">{c.roas ? c.roas.toFixed(1) + 'x' : '—'}</td>
                        <td className="px-3 py-2.5 text-right">
                          <button disabled={!podeEscrever || busy === c.id} onClick={() => toggle(ct.loja, c)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${podeEscrever ? (ativa ? 'bg-white/5 text-slate-200 hover:bg-amber-500/80 hover:text-white' : 'bg-emerald-500/80 text-white hover:bg-emerald-400') : 'cursor-not-allowed bg-white/5 text-slate-600'}`}
                            title={podeEscrever ? '' : 'Escrita bloqueada'}>
                            {!podeEscrever ? <Lock size={12} /> : ativa ? <Pause size={12} /> : <Play size={12} />} {ativa ? 'Pausar' : 'Ativar'}
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ))}

      {(d.propostas_ads || []).length > 0 && (
        <Card className="p-5">
          <SectionTitle right={<Badge tone="amber">{d.propostas_ads.length}</Badge>}>Propostas de Ads dos agentes</SectionTitle>
          <div className="space-y-2">
            {d.propostas_ads.map((p: any) => (
              <div key={p.id} className="rounded-xl bg-white/[.03] p-3">
                <div className="flex items-center gap-2">
                  <Megaphone size={14} className="text-brand-300" />
                  <span className="text-sm font-semibold text-white">{p.titulo || p.referencia}</span>
                  <Badge tone="slate">{p.conta}</Badge>
                  {Number(p.impacto_rs) > 0 && <span className="ml-auto text-sm font-bold text-emerald-300">{brl(p.impacto_rs)}</span>}
                </div>
                <div className="mt-1 text-xs text-slate-400">{p.acao_sugerida} {p.motivo && `— ${p.motivo}`}</div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
