import { useEffect, useState } from 'react'
import { PackageX, PackageCheck, Boxes, Banknote, Search, ChevronLeft, ChevronRight, Info } from 'lucide-react'
import { api } from '../lib/api'
import { brl, num } from '../lib/format'
import { Card, Badge, Kpi, Spinner } from '../components/ui'
import { useFiltro, mkNome } from '../lib/filtro'

const LIMIT = 30
const SITS = [
  { v: 'excesso', l: 'Excesso' },
  { v: 'ok', l: 'Saudável' },
  { v: 'baixo', l: 'Baixo' },
  { v: 'ruptura', l: 'Ruptura' },
]

function cobTxt(d: number | null) {
  if (d == null) return 'sem giro'
  if (d > 720) return '+2 anos'
  if (d > 365) return `~${(d / 365).toFixed(1)} anos`
  return `${num(Math.round(d))} dias`
}

export function Logistica({ inicial }: { inicial?: any } = {}) {
  const [sit, setSit] = useState(inicial?.sit || 'excesso')
  const [q, setQ] = useState(inicial?.q || '')
  const [busca, setBusca] = useState(inicial?.q || '')
  const [offset, setOffset] = useState(0)
  const [d, setD] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const f = useFiltro()

  function load() {
    setLoading(true); setErr('')
    api.vendas(f.de || undefined, f.ate || undefined, f.mk, 'log', `&sit=${sit}&q=${encodeURIComponent(busca)}&offset=${offset}&limit=${LIMIT}`)
      .then(setD).catch((e) => setErr(e.message)).finally(() => setLoading(false))
  }
  useEffect(load, [sit, busca, offset, f.de, f.ate, f.mk])
  useEffect(() => { setOffset(0) }, [sit, busca, f.de, f.ate, f.mk])

  const rs = d?.resumo || {}
  const itens = d?.itens || []
  const total = d?.total || 0

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-white">Full & Logística</h1>
        <p className="text-sm text-slate-400">Cobertura de estoque · ruptura × excesso (CD + giro de venda) · ritmo de {f.mk === 'todos' ? 'todos os canais' : mkNome(f.mk)} em {f.rotulo}{d?.dias ? ` (${d.dias} dias)` : ''}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Capital parado" value={brl(rs.capital_parado)} sub="estoque de giro lento" accent="rose" icon={<Banknote size={18} />} />
        <Kpi label="Excesso" value={num(rs.excesso)} sub="SKUs encalhados" accent="amber" icon={<Boxes size={18} />} />
        <Kpi label="Saudável" value={num(rs.ok)} sub="cobertura 21–90d" accent="emerald" icon={<PackageCheck size={18} />} />
        <Kpi label="Ruptura" value={num(rs.ruptura)} sub="risco de faltar" accent="sky" icon={<PackageX size={18} />} />
      </div>

      <Card className="flex items-start gap-3 border-amber-500/20 bg-amber-500/[.06] p-3">
        <Info size={16} className="mt-0.5 text-amber-300" />
        <div className="text-xs text-slate-300">
          A base está <b>muito abastecida</b> — quase não há ruptura. O tema aqui é <b className="text-amber-200">capital parado</b>: {brl(rs.capital_parado)} em estoque de giro lento. Ação é <b>promover/liquidar e não repor</b> esses itens, e levar os <b>campeões para o Full</b> (que também corta os atrasos de envio). Kits ficam de fora; só entram refs com histórico de venda.
        </div>
      </Card>

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {SITS.map((s) => (
            <button key={s.v} onClick={() => setSit(s.v)} className={`rounded-lg px-3 py-1.5 font-medium ${sit === s.v ? 'bg-brand-500 text-white' : 'text-slate-300'}`}>{s.l}</button>
          ))}
        </div>
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-xl border border-white/10 bg-ink-900/60 px-3">
          <Search size={15} className="text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setBusca(q)}
            placeholder="Buscar produto ou REF…" className="w-full bg-transparent py-2 text-sm text-white outline-none placeholder:text-slate-600" />
        </div>
      </Card>

      {err && <div className="card p-4 text-rose-400">Erro: {err}</div>}
      {loading ? <Spinner label="Calculando cobertura…" /> : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Produto</th>
                <th className="px-3 py-3 text-right font-semibold">Estoque CD</th>
                <th className="px-3 py-3 text-right font-semibold">Giro/mês</th>
                <th className="px-3 py-3 text-right font-semibold">Cobertura</th>
                <th className="px-3 py-3 text-right font-semibold">Capital</th>
                {(sit === 'ruptura' || sit === 'baixo') && <th className="px-3 py-3 text-right font-semibold">Repor</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {itens.map((it: any) => (
                <tr key={it.referencia} className="hover:bg-white/[.02]">
                  <td className="px-4 py-2.5">
                    <div className="truncate text-slate-200">{it.descrprod}</div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">{it.referencia}{it.linha && <Badge tone="slate">{it.linha}</Badge>}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-slate-200">{num(it.estoque)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300">{num(Math.round((it.vel_dia || 0) * 30))}</td>
                  <td className="px-3 py-2.5 text-right"><span className={it.cobertura_dias > 180 ? 'text-amber-300' : it.cobertura_dias < 15 ? 'text-rose-300' : 'text-slate-300'}>{cobTxt(it.cobertura_dias)}</span></td>
                  <td className="px-3 py-2.5 text-right font-semibold text-white">{brl(it.capital)}</td>
                  {(sit === 'ruptura' || sit === 'baixo') && <td className="px-3 py-2.5 text-right font-semibold text-emerald-300">{it.repor > 0 ? '+' + num(it.repor) : '—'}</td>}
                </tr>
              ))}
              {itens.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-500">Nada nesta faixa.</td></tr>}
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
    </div>
  )
}
