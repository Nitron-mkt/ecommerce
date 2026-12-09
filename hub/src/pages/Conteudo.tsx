import { useEffect, useState } from 'react'
import { Sparkles, Image as ImageIcon, ImageOff, Layers, Wand2, X, ShoppingBag, AlertTriangle } from 'lucide-react'
import { api } from '../lib/api'
import { num } from '../lib/format'
import { Card, Badge, Kpi, Spinner, SectionTitle } from '../components/ui'

const n = (v: any) => Number(v) || 0
const brlk = (v: any) => { const x = n(v); return x >= 1000 ? `R$ ${(x / 1000).toFixed(1)}k` : `R$ ${x.toFixed(0)}` }

export function Conteudo() {
  const [d, setD] = useState<any>(null)
  const [err, setErr] = useState('')
  const [load, setLoad] = useState(true)
  const [ref, setRef] = useState<string | null>(null)
  const [fotos, setFotos] = useState<any>(null)
  const [fLoad, setFLoad] = useState(false)

  useEffect(() => {
    setLoad(true); setErr('')
    api.conteudo().then(setD).catch((e) => setErr(e.message)).finally(() => setLoad(false))
  }, [])

  function abrir(r: string) {
    setRef(r); setFotos(null); setFLoad(true)
    api.conteudoFotos(r).then(setFotos).finally(() => setFLoad(false))
  }

  if (err) return <div className="card p-6 text-rose-400">Erro: {err}</div>
  if (load || !d) return <Spinner label="Auditando as imagens dos anúncios…" />

  const r = d.resumo || {}
  const ger = d.geradas || {}
  const scanData = r.ultimo_scan ? new Date(r.ultimo_scan).toLocaleDateString('pt-BR') : '—'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Conteúdo · imagens dos anúncios</h1>
        <p className="text-sm text-slate-400">Onde faltam fotos vendáveis — priorizado por quem mais vende. Fotos reais, nunca IA generativa que altere o produto.</p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Referências mapeadas" value={num(r.refs)} sub={`média ${r.media} foto/ref · scan ${scanData}`} accent="brand" icon={<Layers size={18} />} />
        <Kpi label="Sem nenhuma foto" value={num(r.sem_foto)} sub="precisam de imagem para subir bem" accent="rose" icon={<ImageOff size={18} />} />
        <Kpi label="Pobres (1–2 fotos)" value={num(r.pobre)} sub="galeria curta derruba conversão" accent="amber" icon={<ImageIcon size={18} />} />
        <Kpi label="Imagens já geradas" value={num(ger.refs)} sub={`${num(ger.total)} no banco · motor de medidas`} accent="emerald" icon={<Wand2 size={18} />} />
      </div>

      {/* FOCO: campeãs de venda com galeria fraca */}
      <Card className="p-5">
        <SectionTitle right={<Badge tone="red">{num(d.gap_ab)} classe A/B</Badge>}>
          <span className="inline-flex items-center gap-1"><AlertTriangle size={13} className="text-amber-300" /> Mais vendem, menos fotos têm — a fila de prioridade</span>
        </SectionTitle>
        <div className="space-y-1">
          {(d.lacunas || []).map((it: any) => (
            <button key={it.referencia} onClick={() => abrir(it.referencia)}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition hover:bg-white/[.04]">
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[11px] font-bold ${n(it.fotos) === 0 ? 'bg-rose-500/20 text-rose-300' : 'bg-amber-500/20 text-amber-300'}`}>{num(it.fotos)}📷</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm text-slate-200">{it.titulo}</div>
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <span className="font-mono">{it.referencia}</span>
                  {it.tem_ml && <span className="rounded bg-yellow-500/10 px-1 text-yellow-300/80">ML</span>}
                  {it.tem_shopee && <span className="rounded bg-orange-500/10 px-1 text-orange-300/80">Shopee</span>}
                  {it.tem_gerada && <span className="rounded bg-emerald-500/10 px-1 text-emerald-300/80">tem gerada</span>}
                </div>
              </div>
              <Badge tone={it.classe === 'A' ? 'green' : it.classe === 'B' ? 'amber' : 'slate'}>{it.classe}</Badge>
              <span className="w-20 shrink-0 text-right text-sm font-semibold text-slate-300">{brlk(it.receita)}</span>
              <span className="w-14 shrink-0 text-right text-[11px] text-slate-500">{num(it.qtd)} un</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-slate-500">
          Clique numa linha para ver as fotos reais já disponíveis e as imagens que o motor de medidas gerou. A correção (anexar medidas sobre a foto real) é feita na aba <span className="text-slate-300">Produtos &amp; Anúncios</span> → “Gerar medidas”. Scan de fotos de {scanData}.
        </p>
      </Card>

      {/* regra */}
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-500/15"><Sparkles size={18} className="text-brand-300" /></div>
          <div className="text-sm text-slate-300">
            <div className="font-semibold text-white">Regra de imagem</div>
            <p className="mt-1 text-[13px] text-slate-400">Só partimos de foto real vendável (SharePoint) e anexamos cotas/medidas e selos sobre ela. Nunca geramos o produto por IA — inventar formato, cor ou volume engana o comprador e gera devolução. Kit = embalagem fiel, nunca pote inventado.</p>
          </div>
        </div>
      </Card>

      {/* MODAL de fotos */}
      {ref && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setRef(null)}>
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-ink-850 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-white">{fotos?.titulo || ref}</div>
                <div className="font-mono text-[11px] text-slate-500">{ref}</div>
              </div>
              <button onClick={() => setRef(null)} className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-white"><X size={18} /></button>
            </div>

            {fLoad && <div className="py-8"><Spinner label="Carregando fotos…" /></div>}
            {!fLoad && fotos && (
              <div className="mt-4 space-y-5">
                <div>
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400"><ShoppingBag size={13} /> Fotos reais ({(fotos.reais || []).length})</div>
                  {(fotos.reais || []).length === 0 ? (
                    <div className="rounded-xl bg-rose-500/5 p-4 text-sm text-rose-300/90">Nenhuma foto real mapeada para esta referência.</div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {fotos.reais.map((f: any, i: number) => (
                        <a key={i} href={f.url} target="_blank" rel="noreferrer" className="group relative aspect-square overflow-hidden rounded-lg bg-white/5">
                          <img src={f.url} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                          <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white">#{f.idx}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
                <div>
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400"><Wand2 size={13} /> Imagens geradas pelo motor ({(fotos.geradas || []).length})</div>
                  {(fotos.geradas || []).length === 0 ? (
                    <div className="rounded-xl bg-white/[.03] p-4 text-sm text-slate-400">Ainda não há imagem gerada para esta referência.</div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                      {fotos.geradas.map((f: any, i: number) => (
                        <a key={i} href={f.public_url} target="_blank" rel="noreferrer" className="group relative aspect-square overflow-hidden rounded-lg bg-white/5 ring-1 ring-emerald-500/20">
                          <img src={f.public_url} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                          {f.registrado && <span className="absolute right-1 top-1 rounded bg-emerald-500/80 px-1 text-[10px] text-white">no ar</span>}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
