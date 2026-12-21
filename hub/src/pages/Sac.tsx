import { useEffect, useRef, useState } from 'react'
import { MessageSquare, Send, ExternalLink, Ruler, AlertTriangle, HelpCircle, PackageCheck, Star, Undo2, MessagesSquare } from 'lucide-react'
import { useFiltro } from '../lib/filtro'
import { brlCents } from '../lib/format'
import { api } from '../lib/api'
import { num, timeAgo } from '../lib/format'
import { Card, Badge, Kpi, Spinner, SectionTitle } from '../components/ui'

const causaTone: Record<string, string> = { Expectativa: 'brand', 'Diferente do anúncio': 'amber', Avaria: 'blue', Entrega: 'red', Qualidade: 'red', Outros: 'slate' }

function medidasTxt(p: any) {
  const partes: string[] = []
  if (p.capac) partes.push(`capacidade de ${p.capac}`)
  const dims = [p.compr && `${p.compr} de comprimento`, p.larg && `${p.larg} de largura`, p.alt && `${p.alt} de altura`].filter(Boolean)
  if (dims.length) partes.push(`mede ${dims.join(', ')}`)
  return partes.join(' e ')
}
function draft(p: any) {
  const med = medidasTxt(p)
  const corpo = med ? `Este produto tem ${med}. ` : ''
  return `Olá! Obrigado pelo contato. ${corpo}Qualquer outra dúvida, estou à disposição. 😊`
}

// SAC: Mercado Livre (perguntas e reclamações) e Shopee (chat, avaliações e devoluções). Segue o canal do filtro global.
export function Sac({ inicial }: { inicial?: any } = {}) {
  const f = useFiltro()
  const [canalL, setCanalL] = useState<'ML' | 'Shopee'>(inicial?.aba ? 'ML' : f.mk === 'Shopee' ? 'Shopee' : 'ML')
  useEffect(() => { if (f.mk === 'ML' || f.mk === 'Shopee') setCanalL(f.mk) }, [f.mk])
  const canal = f.mk === 'ML' || f.mk === 'Shopee' ? f.mk : canalL
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white">Pedidos & SAC</h1>
          <p className="text-sm text-slate-400">{canal === 'ML' ? 'Mercado Livre: perguntas e reclamações que precisam de resposta, com a medida real do produto à mão' : 'Shopee: chat, avaliações sem resposta e devoluções'}</p>
        </div>
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {(['ML', 'Shopee'] as const).map((c) => (
            <button key={c} onClick={() => { setCanalL(c); if (f.mk !== 'todos') f.setMk(c) }}
              className={`rounded-lg px-3 py-1.5 font-medium ${canal === c ? 'bg-brand-500 text-white' : 'text-slate-300 hover:text-white'}`}>{c === 'ML' ? 'Mercado Livre' : 'Shopee'}</button>
          ))}
        </div>
      </div>
      {f.mk === 'TikTok' && <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm text-amber-100">O atendimento do <b>TikTok Shop</b> ainda não está na cabine (a loja conectada não libera o chat pela API). Mostrando o {canal === 'ML' ? 'Mercado Livre' : 'Shopee'}.</div>}
      {canal === 'ML' ? <SacML inicial={inicial} /> : <SacShopee />}
    </div>
  )
}

function SacML({ inicial }: { inicial?: any } = {}) {
  const [aba, setAba] = useState(inicial?.aba || 'perguntas')
  const [loja, setLoja] = useState(inicial?.loja || 'todas')
  const [d, setD] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [enviadas, setEnviadas] = useState<Set<string>>(new Set())
  const drafts = useRef<Record<string, string>>({})

  function load() {
    setLoading(true); setErr('')
    api.sac({ aba, loja }).then(setD).catch((e) => setErr(e.message)).finally(() => setLoading(false))
  }
  useEffect(load, [aba, loja])

  async function responder(p: any) {
    const text = (drafts.current[p.id] ?? draft(p)).trim()
    if (!text) return
    if (!confirm(`Enviar esta resposta ao comprador no Mercado Livre?\n\n"${text}"`)) return
    setBusy(p.id)
    try {
      const r = await api.sacResponder({ loja: p.loja, question_id: p.id, text })
      if (r.ok) setEnviadas((s) => new Set(s).add(p.id))
      else alert('Falha: ' + (r.resposta?.message || JSON.stringify(r.resposta || r).slice(0, 140)))
    } catch (e: any) { alert('Erro: ' + e.message) } finally { setBusy(null) }
  }

  const resumo = d?.resumo || []
  const totPerg = resumo.reduce((s: number, x: any) => s + (x.perguntas || 0), 0)
  const totRec = resumo.reduce((s: number, x: any) => s + (x.reclamacoes || 0), 0)
  const perguntas = (d?.perguntas || []).filter((p: any) => !enviadas.has(p.id))
  const reclamacoes = d?.reclamacoes || []

  return (
    <div className="space-y-5">

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Perguntas abertas" value={num(totPerg)} sub="aguardando resposta" accent="brand" icon={<HelpCircle size={18} />} />
        <Kpi label="Reclamações abertas" value={num(totRec)} sub="protegem o Buy Box" accent="rose" icon={<AlertTriangle size={18} />} />
        {resumo.map((x: any) => (
          <Kpi key={x.loja} label={x.loja} value={`${num(x.perguntas)} · ${num(x.reclamacoes)}`} sub="perguntas · reclam." accent="sky" icon={<MessageSquare size={18} />} />
        ))}
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {[['perguntas', 'Perguntas'], ['reclamacoes', 'Reclamações']].map(([v, l]) => (
            <button key={v} onClick={() => setAba(v)} className={`rounded-lg px-3 py-1.5 font-medium ${aba === v ? 'bg-brand-500 text-white' : 'text-slate-300'}`}>{l}</button>
          ))}
        </div>
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {['todas', 'Mundo UD', 'Nitron'].map((l) => (
            <button key={l} onClick={() => setLoja(l)} className={`rounded-lg px-3 py-1.5 font-medium capitalize ${loja === l ? 'bg-ink-600 text-white' : 'text-slate-400'}`}>{l}</button>
          ))}
        </div>
      </Card>

      {err && <div className="card p-4 text-rose-400">Erro: {err}</div>}
      {loading ? <Spinner label="Puxando perguntas e reclamações…" /> : aba === 'perguntas' ? (
        <div className="space-y-2.5">
          {perguntas.length === 0 && <Card className="p-10 text-center text-slate-400">Sem perguntas abertas. 🎉</Card>}
          {perguntas.map((p: any) => {
            const med = medidasTxt(p)
            return (
              <Card key={p.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <Badge tone="blue">{p.loja}</Badge>
                  {p.permalink ? <a href={p.permalink} target="_blank" className="inline-flex items-center gap-1 text-slate-300 hover:text-brand-300">{p.titulo} <ExternalLink size={11} /></a> : <span className="text-slate-300">{p.titulo}</span>}
                  <span>· há {timeAgo(p.date)}</span>
                </div>
                <div className="mt-1.5 text-sm font-semibold text-white">"{p.text}"</div>
                {med && <div className="mt-1 flex items-center gap-1.5 text-xs text-emerald-300"><Ruler size={12} /> medida real: {med}</div>}
                <textarea defaultValue={draft(p)} onChange={(e) => { drafts.current[p.id] = e.target.value }}
                  className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-slate-100 outline-none" rows={2} />
                <div className="mt-2 flex items-center justify-end gap-2">
                  <button disabled={busy === p.id} onClick={() => responder(p)} className="btn-primary"><Send size={14} /> {busy === p.id ? 'Enviando…' : 'Enviar resposta'}</button>
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <tr><th className="px-4 py-3 font-semibold">Produto</th><th className="px-3 py-3 font-semibold">Causa</th><th className="px-3 py-3 font-semibold">Motivo</th><th className="px-3 py-3 text-right font-semibold">Data</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {reclamacoes.map((x: any) => (
                <tr key={x.claim_id} className="hover:bg-white/[.02]">
                  <td className="px-4 py-2.5"><div className="truncate text-slate-200">{x.produto}</div><Badge tone="blue">{x.loja}</Badge></td>
                  <td className="px-3 py-2.5"><Badge tone={causaTone[x.causa] || 'slate'}>{x.causa}</Badge></td>
                  <td className="px-3 py-2.5 text-slate-400">{x.motivo}</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">{x.data}</td>
                </tr>
              ))}
              {reclamacoes.length === 0 && <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-500">Sem reclamações abertas. 🎉</td></tr>}
            </tbody>
          </table>
          <div className="flex items-start gap-2 p-3 text-xs text-slate-400"><PackageCheck size={14} className="mt-0.5 text-amber-300" />Responder a reclamação/mediação é feito no painel do ML (protege o Buy Box). Aqui ficam listadas pra não escapar nenhuma.</div>
        </Card>
      )}
    </div>
  )
}

// ---- Shopee: chat, avaliações e devoluções ----
const estrelas = (n: number) => '★★★★★'.slice(0, n) + '☆☆☆☆☆'.slice(0, 5 - n)
function rascunhoAval(x: any) {
  const nome = x.cliente ? '' : ''
  if (x.nota <= 2) return `Olá${nome}! Sentimos muito pela sua experiência. Queremos resolver: por favor, fale com a gente pelo chat da loja informando o número do pedido para encontrarmos a melhor solução. Obrigado pelo retorno!`
  if (x.nota === 3) return `Olá! Obrigado pela avaliação. Sua opinião nos ajuda a melhorar. Se algo não saiu como esperado, chame a gente no chat da loja que resolvemos. 😊`
  return `Muito obrigado pela avaliação! Ficamos felizes que gostou. Conte sempre com a gente! 😊`
}

function SacShopee() {
  const [aba, setAba] = useState<'chat' | 'avaliacoes' | 'devolucoes'>('chat')
  const [loja, setLoja] = useState('todas')
  const [d, setD] = useState<any>(null)
  const [load, setLoad] = useState(true)
  const [err, setErr] = useState('')
  const [soRuins, setSoRuins] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [feitos, setFeitos] = useState<Set<string>>(new Set())
  const txt = useRef<Record<string, string>>({})
  useEffect(() => {
    setLoad(true); setErr('')
    api.shopeeSac(aba, loja).then(setD).catch((e) => setErr(e.message)).finally(() => setLoad(false))
  }, [aba, loja])

  async function enviar(tipo: 'chat' | 'avaliacao', x: any, alvo: string, padrao: string) {
    const texto = (txt.current[alvo] ?? padrao).trim()
    if (!texto) return
    if (!confirm(`Enviar esta resposta ao comprador ${x.cliente || ''} na Shopee (${x.loja})?\n\n"${texto}"`)) return
    setBusy(alvo)
    try {
      const r = await api.shopeeResponder({ tipo, loja: x.loja, alvo, texto, confirmar: true })
      if (r.ok) setFeitos((s) => new Set(s).add(alvo))
      else alert('A Shopee recusou: ' + (r.erro || `HTTP ${r.http}`))
    } catch (e: any) { alert('Erro: ' + e.message) } finally { setBusy(null) }
  }

  const resumo = d?.resumo || []
  const totChat = resumo.reduce((s: number, x: any) => s + (Number(x.chat_nao_lidas) || 0), 0)
  const totDev = resumo.reduce((s: number, x: any) => s + (Number(x.devolucoes_abertas) || 0), 0)
  const itens = (d?.itens || []).filter((x: any) => !feitos.has(x.comentario || x.cliente_id || ''))
  const avals = aba === 'avaliacoes' ? itens.filter((x: any) => !soRuins || x.nota <= 3) : []

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi label="Chat sem resposta" value={d ? num(totChat) : '…'} sub="conversas não lidas" accent="brand" icon={<MessagesSquare size={18} />} />
        <Kpi label="Devoluções abertas" value={d ? num(totDev) : '…'} sub="últimos 15 dias" accent="rose" icon={<Undo2 size={18} />} />
        {resumo.map((x: any) => (
          <Kpi key={x.loja} label={`Shopee · ${x.loja}`} value={`${num(x.chat_nao_lidas)} · ${num(x.devolucoes_abertas)}`} sub="chat · devoluções abertas" accent="sky" icon={<MessageSquare size={18} />} />
        ))}
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-3">
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {([['chat', 'Chat'], ['avaliacoes', 'Avaliações'], ['devolucoes', 'Devoluções']] as const).map(([v, l]) => (
            <button key={v} onClick={() => setAba(v)} className={`rounded-lg px-3 py-1.5 font-medium ${aba === v ? 'bg-brand-500 text-white' : 'text-slate-300'}`}>{l}</button>
          ))}
        </div>
        <div className="flex rounded-xl bg-white/5 p-1 text-sm">
          {['todas', 'Mundo UD', 'Nitron'].map((l) => (
            <button key={l} onClick={() => setLoja(l)} className={`rounded-lg px-3 py-1.5 font-medium capitalize ${loja === l ? 'bg-ink-600 text-white' : 'text-slate-400'}`}>{l}</button>
          ))}
        </div>
        {aba === 'avaliacoes' && (
          <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={soRuins} onChange={(e) => setSoRuins(e.target.checked)} className="accent-brand-500" /> só notas de 1 a 3</label>
        )}
        <a href={aba === 'devolucoes' ? 'https://seller.shopee.com.br/portal/sale/return' : aba === 'chat' ? 'https://seller.shopee.com.br/webchat/conversations' : 'https://seller.shopee.com.br/portal/settings/shop/rating'} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-xs text-brand-300 hover:underline">Abrir no Seller Center <ExternalLink size={11} /></a>
      </Card>

      {err && <div className="card p-4 text-rose-400">Erro: {err}</div>}
      {(d?.avisos || []).length > 0 && <div className="text-xs text-amber-300">{d.avisos.join(' · ')}</div>}
      {load ? <Spinner label="Consultando a Shopee ao vivo…" /> : aba === 'chat' ? (
        <div className="space-y-2.5">
          {itens.length === 0 && <Card className="p-10 text-center text-slate-400">Nenhuma conversa sem resposta. 🎉</Card>}
          {itens.map((x: any) => {
            const padrao = 'Olá! Obrigado pelo contato. Como podemos ajudar? 😊'
            return (
              <Card key={x.conversa} className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <Badge tone="blue">{x.loja}</Badge><span className="font-semibold text-slate-300">{x.cliente}</span>
                  <Badge tone="amber">{x.nao_lidas} não lida{x.nao_lidas > 1 ? 's' : ''}</Badge>
                  {x.quando && <span>· há {timeAgo(x.quando)}</span>}
                </div>
                <div className="mt-1.5 text-sm text-white">{x.tipo === 'text' ? `"${x.texto}"` : <span className="text-slate-400">O cliente enviou um {x.tipo === 'variation_card' ? 'card de produto' : x.tipo === 'image' ? 'imagem' : x.tipo === 'order' ? 'pedido' : x.tipo}. Veja a conversa completa no Seller Center.</span>}</div>
                <textarea defaultValue={padrao} onChange={(e) => { txt.current[x.cliente_id] = e.target.value }} rows={2}
                  className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-slate-100 outline-none" />
                <div className="mt-2 flex items-center justify-end gap-2">
                  <span className="text-[11px] text-slate-500">A cabine mostra só a última mensagem; para o histórico, abra no Seller Center.</span>
                  <button disabled={busy === x.cliente_id} onClick={() => enviar('chat', x, x.cliente_id, padrao)} className="btn-primary"><Send size={14} /> {busy === x.cliente_id ? 'Enviando…' : 'Enviar no chat'}</button>
                </div>
              </Card>
            )
          })}
        </div>
      ) : aba === 'avaliacoes' ? (
        <div className="space-y-2.5">
          <div className="text-xs text-slate-400">{num(avals.length)} avaliação(ões) sem resposta{soRuins ? ' com nota de 1 a 3' : ''} · últimas 300 avaliações de cada loja.</div>
          {avals.length === 0 && <Card className="p-10 text-center text-slate-400">Nenhuma avaliação para responder. 🎉</Card>}
          {avals.slice(0, 40).map((x: any) => {
            const padrao = rascunhoAval(x)
            return (
              <Card key={x.comentario} className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                  <Badge tone="blue">{x.loja}</Badge>
                  <span className={`text-sm ${x.nota <= 2 ? 'text-rose-400' : x.nota === 3 ? 'text-amber-400' : 'text-emerald-400'}`}>{estrelas(x.nota)}</span>
                  <span className="truncate text-slate-300">{x.produto || `item ${x.item_id}`}</span>
                  <span>· {x.cliente} · pedido {x.pedido}</span>
                  {x.quando && <span>· há {timeAgo(x.quando)}</span>}
                  {x.fotos > 0 && <Badge tone="slate">{x.fotos} foto(s)</Badge>}
                </div>
                <div className="mt-1.5 text-sm text-white">{x.texto ? `"${x.texto}"` : <span className="text-slate-500">(sem texto, só a nota)</span>}</div>
                <textarea defaultValue={padrao} maxLength={500} onChange={(e) => { txt.current[x.comentario] = e.target.value }} rows={2}
                  className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-ink-900/60 px-3 py-2 text-sm text-slate-100 outline-none" />
                <div className="mt-2 flex items-center justify-end gap-2">
                  <span className="text-[11px] text-slate-500">A resposta fica pública no anúncio (até 500 caracteres).</span>
                  <button disabled={busy === x.comentario} onClick={() => enviar('avaliacao', x, x.comentario, padrao)} className="btn-primary"><Star size={14} /> {busy === x.comentario ? 'Enviando…' : 'Responder avaliação'}</button>
                </div>
              </Card>
            )
          })}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead className="border-b border-white/5 text-left text-[11px] uppercase tracking-wider text-slate-500">
              <tr><th className="px-4 py-3 font-semibold">Produto</th><th className="px-3 py-3 font-semibold">Situação</th><th className="px-3 py-3 font-semibold">Motivo</th><th className="px-3 py-3 text-right font-semibold">Valor</th><th className="px-3 py-3 text-right font-semibold">Aberta</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {itens.map((x: any) => (
                <tr key={x.devolucao} className={x.aberta ? 'hover:bg-white/[.02]' : 'opacity-60 hover:bg-white/[.02]'}>
                  <td className="px-4 py-2.5"><div className="max-w-[18rem] truncate text-slate-200">{(x.itens || []).map((i: any) => i.nome).join(', ') || x.pedido}</div><div className="flex gap-1.5"><Badge tone="blue">{x.loja}</Badge>{(x.fotos > 0 || x.videos > 0) && <Badge tone="slate">{x.fotos} foto · {x.videos} vídeo</Badge>}</div></td>
                  <td className="px-3 py-2.5"><Badge tone={x.status === 'REQUESTED' || x.status === 'SELLER_DISPUTE' ? 'red' : x.aberta ? 'amber' : 'slate'}>{x.status_txt}</Badge></td>
                  <td className="px-3 py-2.5"><div className="text-slate-300">{x.motivo}</div>{x.texto && <div className="max-w-[22rem] truncate text-xs text-slate-500" title={x.texto}>"{x.texto}"</div>}</td>
                  <td className="px-3 py-2.5 text-right text-slate-200">{brlCents(x.valor)}</td>
                  <td className="px-3 py-2.5 text-right text-slate-500">{x.quando ? `há ${timeAgo(x.quando)}` : '—'}</td>
                </tr>
              ))}
              {itens.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-slate-500">Sem devoluções nos últimos 15 dias. 🎉</td></tr>}
            </tbody>
          </table>
          <div className="flex items-start gap-2 p-3 text-xs text-slate-400"><PackageCheck size={14} className="mt-0.5 text-amber-300" />Aceitar, contestar ou reembolsar mexe em dinheiro: isso é feito no Seller Center da Shopee. Aqui você acompanha o que está aberto e os motivos. (Últimos 15 dias, até 50 por loja.)</div>
        </Card>
      )}
    </div>
  )
}
