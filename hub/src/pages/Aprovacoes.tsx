import { useEffect, useState } from 'react'
import { Check, X, Bot, TriangleAlert, Zap, RefreshCw } from 'lucide-react'
import { api } from '../lib/api'
import { brl, timeAgo } from '../lib/format'
import { Card, Badge, Spinner } from '../components/ui'

const riscoTone: Record<string, string> = { baixo: 'green', medio: 'amber', médio: 'amber', alto: 'red' }

export function Aprovacoes({ onPend }: { onPend: (n: number) => void }) {
  const [itens, setItens] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<'pendente' | 'todas'>('pendente')
  const [err, setErr] = useState('')

  function load() {
    setLoading(true)
    api.aprovacoes(filtro).then((r) => { setItens(r.itens || []); if (filtro === 'pendente') onPend(r.itens?.length || 0) })
      .catch((e) => setErr(e.message)).finally(() => setLoading(false))
  }
  useEffect(load, [filtro])

  async function decidir(id: string, decisao: 'aprovar' | 'recusar') {
    setBusy(id)
    try {
      await api.decidir(id, decisao)
      setItens((xs) => xs.filter((x) => x.id !== id))
      if (filtro === 'pendente') onPend(Math.max(0, itens.length - 1))
    } catch (e: any) { alert('Falha: ' + e.message) } finally { setBusy(null) }
  }

  const totalImpacto = itens.reduce((s, x) => s + (Number(x.impacto_rs) || 0), 0)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Aprovações</h1>
          <p className="text-sm text-slate-400">Os agentes propõem · você decide</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <div className="flex rounded-xl bg-white/5 p-1 text-sm">
            {(['pendente', 'todas'] as const).map((f) => (
              <button key={f} onClick={() => setFiltro(f)}
                className={`rounded-lg px-3 py-1.5 font-medium capitalize ${filtro === f ? 'bg-brand-500 text-white' : 'text-slate-300'}`}>{f}</button>
            ))}
          </div>
          <button onClick={load} className="btn-ghost"><RefreshCw size={15} /> Atualizar</button>
        </div>
      </div>

      {filtro === 'pendente' && (
        <Card className="flex items-center gap-4 p-4">
          <div className="text-sm text-slate-300"><b className="text-white">{itens.length}</b> propostas aguardando</div>
          <div className="h-5 w-px bg-white/10" />
          <div className="text-sm text-slate-300">Impacto potencial <b className="text-emerald-300">{brl(totalImpacto)}</b></div>
        </Card>
      )}

      {err && <div className="card p-4 text-rose-400">Erro: {err}</div>}
      {loading ? <Spinner /> : itens.length === 0 ? (
        <Card className="p-10 text-center text-slate-400">Nada na fila. 🎉</Card>
      ) : (
        <div className="space-y-2.5">
          {itens.map((x) => (
            <Card key={x.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="brand"><Bot size={12} /> {x.agente}</Badge>
                  <Badge tone="slate">{x.marketplace?.replace('_', ' ') || '—'}</Badge>
                  <Badge tone="blue">{x.conta}</Badge>
                  {x.risco && <Badge tone={riscoTone[x.risco] || 'slate'}><TriangleAlert size={12} /> risco {x.risco}</Badge>}
                  {x.auto_exec && <Badge tone="amber"><Zap size={12} /> auto</Badge>}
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
              <div className="flex gap-2">
                <button disabled={busy === x.id} onClick={() => decidir(x.id, 'aprovar')} className="btn-ok"><Check size={16} /> Aprovar</button>
                <button disabled={busy === x.id} onClick={() => decidir(x.id, 'recusar')} className="btn-no"><X size={16} /></button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
