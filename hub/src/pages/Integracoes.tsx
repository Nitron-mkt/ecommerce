import { useEffect, useState } from 'react'
import { Plug, RefreshCw, Clock, Cog, AlertTriangle, CheckCircle2, Zap } from 'lucide-react'
import { api } from '../lib/api'
import { num } from '../lib/format'
import { Card, Badge, Spinner, SectionTitle } from '../components/ui'

const n = (v: any) => Number(v) || 0
const DOT: Record<string, string> = { ok: 'bg-emerald-400', expira_breve: 'bg-amber-400', atencao: 'bg-amber-400', vencido: 'bg-rose-500', parado: 'bg-rose-500', sem_dado: 'bg-slate-500' }
const TONE: Record<string, 'green' | 'amber' | 'red' | 'slate'> = { ok: 'green', expira_breve: 'amber', atencao: 'amber', vencido: 'red', parado: 'red', sem_dado: 'slate' }
const TIPO: Record<string, { l: string; c: string }> = { mercadolivre: { l: 'Mercado Livre', c: '#f2c14e' }, shopee: { l: 'Shopee', c: '#ff6a3d' }, tiktok: { l: 'TikTok', c: '#22d3ee' } }
const idade = (h: any) => { const x = Number(h); if (x == null || isNaN(x)) return '—'; if (x < 1) return 'há min'; if (x < 48) return `há ${Math.round(x)}h`; return `há ${Math.round(x / 24)}d` }

export function Integracoes() {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  const [load, setLoad] = useState(true)

  function carregar() { setLoad(true); setErr(''); api.status().then(setD).catch((e) => setErr(e.message)).finally(() => setLoad(false)) }
  useEffect(carregar, [])

  if (err) return <div className="card p-6 text-rose-400">Erro: {err}</div>
  if (load || !d) return <Spinner label="Checando conectores e sincronizações…" />

  const con = d.conectores || []
  const sinc = d.sincronizacoes || []
  const crons = d.crons || {}
  const sc = d.scraper || {}
  const probl = con.filter((c: any) => c.estado === 'vencido').length + sinc.filter((s: any) => s.estado === 'parado').length

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Integrações · saúde dos conectores</h1>
          <p className="text-sm text-slate-400">Tokens, sincronizações e robôs da nuvem que alimentam o cockpit — num olhar.</p>
        </div>
        <button onClick={carregar} className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-sm text-slate-200 hover:bg-white/10"><RefreshCw size={14} /> Atualizar</button>
      </div>

      {/* resumo */}
      <div className={`rounded-xl border p-4 ${probl === 0 ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-rose-500/20 bg-rose-500/5'}`}>
        <div className="flex items-center gap-2 text-sm">
          {probl === 0 ? <CheckCircle2 size={16} className="text-emerald-300" /> : <AlertTriangle size={16} className="text-rose-300" />}
          <span className={probl === 0 ? 'text-emerald-200' : 'text-rose-200'}>
            {probl === 0 ? 'Tudo a correr — tokens a renovar e fontes frescas.' : `${probl} ponto(s) a tratar — veja os marcados abaixo.`}
          </span>
          <span className="ml-auto text-xs text-slate-500">{num(crons.ativos)} crons ativos · {num(crons.falhas_24h)} falhas 24h</span>
        </div>
      </div>

      {/* CONECTORES */}
      <Card className="p-5">
        <SectionTitle right={<span className="text-xs text-slate-500"><Plug size={12} className="mr-1 inline" />lojas &amp; canais</span>}>Conectores</SectionTitle>
        <div className="grid gap-2 sm:grid-cols-2">
          {con.map((c: any) => {
            const tp = TIPO[c.tipo] || { l: c.tipo, c: '#64748b' }
            return (
              <div key={c.nome} className="flex items-center gap-3 rounded-xl bg-white/[.03] p-3">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[c.estado] || 'bg-slate-500'}`} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-white">{c.nome}</div>
                  <div className="text-[11px]" style={{ color: tp.c }}>{tp.l}</div>
                </div>
                <div className="text-right">
                  <Badge tone={TONE[c.estado] || 'slate'}>{c.estado === 'ok' ? 'ativo' : c.estado.replace('_', ' ')}</Badge>
                  <div className="mt-0.5 text-[11px] text-slate-500">{c.nota}</div>
                </div>
              </div>
            )
          })}
        </div>
        <p className="mt-3 text-[11px] text-slate-500">Tokens de ML e Shopee são curtos (horas) e renovam sozinhos por robô — “ativo” aqui quer dizer que o robô de renovação está vivo. TikTok tem token longo; reconectar quando faltar.</p>
      </Card>

      {/* SINCRONIZAÇÕES */}
      <Card className="p-5">
        <SectionTitle right={<span className="text-xs text-slate-500"><Clock size={12} className="mr-1 inline" />frescor das fontes</span>}>Sincronizações</SectionTitle>
        <div className="space-y-1.5">
          {sinc.map((s: any) => (
            <div key={s.nome} className="flex items-center gap-3 rounded-lg px-2 py-1.5">
              <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[s.estado] || 'bg-slate-500'}`} />
              <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{s.nome}</span>
              <span className="text-xs text-slate-500">{idade(s.horas)}</span>
              <Badge tone={TONE[s.estado] || 'slate'}>{s.estado === 'ok' ? 'fresco' : s.estado === 'atencao' ? 'atenção' : s.estado === 'parado' ? 'parado' : '—'}</Badge>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-slate-500">“Parado” = fonte sem atualizar há mais de 7 dias. Anúncios próprios (preço/estoque) e o scan de fotos dependem de rotinas que podem ter sido pausadas — reativar quando precisar desses números frescos.</p>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* CRONS */}
        <Card className="p-5">
          <SectionTitle right={<span className="text-xs text-slate-500"><Cog size={12} className="mr-1 inline" />robôs da nuvem</span>}>Rotinas automáticas</SectionTitle>
          <div className="flex items-center gap-4">
            <div className="rounded-xl bg-white/[.03] px-4 py-3 text-center">
              <div className="text-2xl font-extrabold text-white">{num(crons.ativos)}<span className="text-sm text-slate-500">/{num(crons.total)}</span></div>
              <div className="text-[11px] text-slate-500">crons ativos</div>
            </div>
            <div className={`rounded-xl px-4 py-3 text-center ${n(crons.falhas_24h) > 0 ? 'bg-rose-500/10' : 'bg-emerald-500/10'}`}>
              <div className={`text-2xl font-extrabold ${n(crons.falhas_24h) > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>{num(crons.falhas_24h)}</div>
              <div className="text-[11px] text-slate-500">falhas em 24h</div>
            </div>
          </div>
          {(crons.ultimas_falhas || []).length > 0 && (
            <div className="mt-3 space-y-1">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Últimas falhas</div>
              {crons.ultimas_falhas.map((f: any, i: number) => (
                <div key={i} className="truncate text-[11px] text-rose-300/80"><span className="font-mono">{f.jobname}</span> — {f.msg || 'erro'}</div>
              ))}
            </div>
          )}
          {crons.erro && <p className="mt-2 text-[11px] text-slate-500">cron: {crons.erro}</p>}
        </Card>

        {/* SCRAPER / APONTAMENTO */}
        <Card className="p-5">
          <SectionTitle right={<Badge tone={sc.ligado ? 'green' : 'amber'}>{sc.ligado ? 'ligado' : 'desligado'}</Badge>}>
            <span className="inline-flex items-center gap-1"><Zap size={13} className="text-amber-300" /> Coletor de preço da concorrência (pago)</span>
          </SectionTitle>
          {sc.ligado ? (
            <p className="text-sm text-slate-300">Actor configurado: <span className="font-mono text-slate-200">{sc.actor}</span>. O coletor pago está armado e pode ser disparado pela aba Inteligência.</p>
          ) : (
            <div className="text-sm text-slate-400">
              <p>O sinal grátis de Buy Box (price to win) já roda diariamente. O coletor <span className="text-slate-200">pago</span> da Apify — que lê o preço real dos concorrentes — está <span className="text-amber-300">armado mas desligado</span> para não gastar tokens à toa.</p>
              <p className="mt-2 text-[12px] text-slate-500">Para ligar: definir o actor em <span className="font-mono">hub_config_kv.conco_scrape_actor</span> (ou reconectar a Apify). Depois o botão aparece na aba Inteligência.</p>
            </div>
          )}
        </Card>
      </div>

      <p className="text-center text-[11px] text-slate-600">Painel só-leitura · gerado em {d.gerado_em ? new Date(d.gerado_em).toLocaleString('pt-BR') : '—'}</p>
    </div>
  )
}
