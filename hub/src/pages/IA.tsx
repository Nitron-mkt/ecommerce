import { useEffect, useState } from 'react'
import { Bot, Play, Zap, Clock, TrendingUp, FileText, X, Crown, CheckCircle2, AlertTriangle, PauseCircle, Moon } from 'lucide-react'
import { api } from '../lib/api'
import { brl, num, timeAgo } from '../lib/format'
import { Card, Badge, Kpi, Spinner, SectionTitle } from '../components/ui'

const GRUPO: Record<string, { l: string; c: string }> = {
  gestor: { l: 'Gestor', c: 'text-brand-300' }, 'negócio': { l: 'Negócio', c: 'text-slate-300' }, 'técnico': { l: 'Técnico', c: 'text-sky-300' },
}

export function IA() {
  const [d, setD] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [rodando, setRodando] = useState(false)
  const [resultado, setResultado] = useState<any>(null)

  function load() { setLoading(true); setErr(''); api.ia().then(setD).catch((e) => setErr(e.message)).finally(() => setLoading(false)) }
  useEffect(load, [])

  async function rodar() {
    setRodando(true); setResultado(null)
    try { const r = await api.iaRodar(); setResultado(r); load() }
    catch (e: any) { setResultado({ error: e.message }) } finally { setRodando(false) }
  }

  if (err) return <div className="card p-6 text-rose-400">Erro: {err}</div>
  if (loading || !d) return <Spinner label="Carregando o squad…" />

  const agentes = d.agentes || []
  const rotinas = d.rotinas || []
  const pend = d.pendentes || {}
  const ligados = d.ligados || 0

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">IA & Automações</h1>
          <p className="text-sm text-slate-400">Os 11 agentes do squad de marketplace · o gestor consolida e você aprova na fila.</p>
        </div>
        <button onClick={rodar} disabled={rodando} className="btn-primary"><Play size={15} className={rodando ? 'animate-pulse' : ''} /> {rodando ? 'Rodando o squad…' : 'Rodar o squad agora'}</button>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Propostas pendentes" value={num(pend.pend)} sub="aguardando sua decisão" accent="amber" icon={<Zap size={18} />} />
        <Kpi label="Impacto na fila" value={brl(pend.impacto)} sub="potencial em R$" accent="emerald" icon={<TrendingUp size={18} />} />
        <Kpi label="Agentes gerando propostas" value={`${ligados} / ${agentes.length}`} sub="os demais ainda não ligados ao motor" accent="brand" icon={<Bot size={18} />} />
        <Kpi label="Última rodada" value={d.relatorio ? 'há ' + timeAgo(d.relatorio.gerado_em) : '—'} sub="relatório do squad" accent="sky" icon={<Clock size={18} />} />
      </div>

      {resultado && (
        <Card className="border-brand-500/25 bg-brand-500/[.07] p-4">
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-white"><Bot size={16} className="text-brand-300" /> Squad rodou
            <button onClick={() => setResultado(null)} className="ml-auto text-slate-500 hover:text-white"><X size={15} /></button></div>
          {resultado.error ? <div className="text-sm text-rose-300">{resultado.error}</div> : (
            <>
              <div className="text-sm text-slate-300"><b className="text-emerald-300">{num(resultado.novas)}</b> novas propostas · <b className="text-white">{num(resultado.pendentes_agora)}</b> na fila agora.</div>
              {resultado.relatorio && <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-xl bg-ink-900/60 p-3 text-[11px] leading-relaxed text-slate-400">{resultado.relatorio}</pre>}
            </>
          )}
        </Card>
      )}

      <SectionTitle right={<span className="text-xs text-slate-500">decidir na aba Aprovações</span>}>Agentes do squad ({agentes.length})</SectionTitle>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {agentes.map((a: any) => {
          const gestor = a.grupo === 'gestor'
          const ativo = a.total > 0
          const decididas = a.aceitas + a.dispensadas
          const taxa = decididas ? Math.round((a.aceitas / decididas) * 100) : null
          const g = GRUPO[a.grupo] || { l: a.grupo, c: 'text-slate-300' }
          return (
            <Card key={a.key} className={`flex flex-col p-4 ${ativo ? '' : 'opacity-85'}`}>
              <div className="flex items-start gap-3">
                <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg ${gestor ? 'bg-brand-500/15' : ativo ? 'bg-white/5' : 'bg-white/[.03]'}`}>{a.emoji}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-white">{a.nome}</span>
                    {gestor && <Crown size={13} className="text-brand-300" />}
                  </div>
                  <div className={`text-[10px] font-semibold uppercase tracking-wide ${g.c}`}>{g.l}</div>
                </div>
                {ativo && (
                  <div className="text-right">
                    <div className="text-xl font-extrabold text-amber-300">{num(a.pendentes)}</div>
                    <div className="text-[10px] text-slate-500">pendentes</div>
                  </div>
                )}
              </div>

              <p className="mt-2.5 text-[12px] leading-relaxed text-slate-400">{a.papel}</p>

              {gestor ? (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-brand-500/[.08] px-3 py-2 text-[12px] text-brand-200">
                  <Crown size={13} /> Orquestra os 10 agentes · última rodada {d.relatorio ? 'há ' + timeAgo(d.relatorio.gerado_em) : '—'}
                </div>
              ) : ativo ? (
                <>
                  <div className="mt-3 flex gap-2 text-center text-xs">
                    <div className="flex-1 rounded-lg bg-white/[.03] p-2"><div className="font-bold text-emerald-300">{num(a.aceitas)}</div><div className="text-[10px] text-slate-500">aceitas</div></div>
                    <div className="flex-1 rounded-lg bg-white/[.03] p-2"><div className="font-bold text-slate-300">{num(a.dispensadas)}</div><div className="text-[10px] text-slate-500">dispensadas</div></div>
                    <div className="flex-1 rounded-lg bg-white/[.03] p-2"><div className="font-bold text-white">{taxa != null ? taxa + '%' : '—'}</div><div className="text-[10px] text-slate-500">aceite</div></div>
                  </div>
                  {Number(a.impacto) > 0 && <div className="mt-2 text-xs text-slate-400">Impacto pendente: <b className="text-emerald-300">{brl(a.impacto)}</b></div>}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(a.tipos || []).map((t: any) => <Badge key={t.tipo} tone="slate">{t.tipo} · {t.n}</Badge>)}
                    {a.auto > 0 && <Badge tone="amber"><Zap size={11} /> {num(a.auto)} auto</Badge>}
                  </div>
                </>
              ) : (
                <div className="mt-3 flex items-center gap-2 rounded-lg bg-white/[.03] px-3 py-2 text-[11px] text-slate-500">
                  <Moon size={12} /> Ainda não gera propostas no motor — entra nas próximas ondas (hoje faz análise sob demanda pela skill).
                </div>
              )}
            </Card>
          )
        })}
      </div>

      <SectionTitle right={<span className="text-xs text-slate-500">rotinas da nuvem · só-leitura</span>}>Automações da cabine</SectionTitle>
      <Card className="divide-y divide-white/5">
        {rotinas.map((r: any) => {
          const dot = r.estado === 'ok' ? 'text-emerald-400' : r.estado === 'falha' ? 'text-rose-400' : 'text-slate-500'
          const Ic = r.estado === 'ok' ? CheckCircle2 : r.estado === 'falha' ? AlertTriangle : PauseCircle
          return (
            <div key={r.nome} className="flex items-center gap-3 p-4">
              <Ic size={18} className={dot} />
              <div className="min-w-0 flex-1">
                <div className="font-medium text-slate-100">{r.nome}</div>
                <div className="text-[11px] text-slate-500">{r.detalhe} · {r.cadencia}{r.ultima ? ` · última há ${timeAgo(r.ultima)}` : ' · nunca rodou'}</div>
              </div>
              <Badge tone={r.estado === 'ok' ? 'green' : r.estado === 'falha' ? 'red' : 'slate'}>{r.estado === 'ok' ? 'rodando' : r.estado === 'falha' ? 'falha' : 'parada'}</Badge>
            </div>
          )
        })}
      </Card>

      <Card className="flex items-start gap-3 p-4">
        <FileText size={18} className="mt-0.5 shrink-0 text-brand-300" />
        <div className="text-sm text-slate-300">
          O squad roda sozinho uma vez por dia (motor às 08:00) e também no botão <b>"Rodar agora"</b> — varre os anúncios, gera as propostas e monta o relatório. <b>Nada é executado sem você</b>: tudo cai na aba <b>Aprovações</b>. Hoje três agentes já alimentam a fila (Técnico, Anúncios e Criativo); os demais fazem análise sob demanda pela skill e entram no motor nas próximas ondas. As rotinas acima são a infraestrutura da cabine (sincronização, tokens, coleta) — não confundir com as automações da Nina/CRM, que vivem noutro projeto.
        </div>
      </Card>
    </div>
  )
}
