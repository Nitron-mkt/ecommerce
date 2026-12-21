import { ReactNode, useEffect, useState } from 'react'
import { useFiltro, MK_OPCOES, PRESETS, intervalo, iso, dataBR } from '../lib/filtro'
import clsx from 'clsx'
import {
  LayoutDashboard, CheckCircle2, Megaphone, Boxes, Tag, Users, Sparkles,
  Package, MessageSquare, LineChart, Wallet, CalendarDays, Bot, Plug, LogOut, Store, Info,
} from 'lucide-react'

// o que cada tela faz com o filtro global (sinceridade: nem toda tela tem data ou todos os canais)
type Suporte = { data: boolean | string; mk: boolean | string }
export const SUPORTE: Record<Tab, Suporte> = {
  dashboard: { data: true, mk: true },
  financeiro: { data: true, mk: true },
  logistica: { data: 'o período define o ritmo de vendas usado na cobertura (o estoque é o de agora, do CD)', mk: 'o canal define de quais vendas sai o ritmo (o estoque do CD é compartilhado)' },
  conteudo: { data: 'o período vale para as vendas (visitas do ML seguem em 30 dias)', mk: true },
  aprovacoes: { data: 'filtra pela data em que a proposta foi criada', mk: true },
  produtos: { data: 'o catálogo mostra a situação de agora — o período não se aplica', mk: true },
  precificacao: { data: 'os preços são os de agora — o período não se aplica', mk: true },
  sac: { data: 'mostra o que está em aberto agora — o período não se aplica', mk: 'Mercado Livre (perguntas e reclamações) e Shopee (chat, avaliações e devoluções); TikTok Shop ainda não' },
  ads: { data: true, mk: 'Publicidade cobre só o Mercado Ads (Mercado Livre)' },
  afiliados: { data: 'mostra a base de criadores de agora — o período não se aplica', mk: 'Afiliados & Criadores é só do TikTok Shop' },
  inteligencia: { data: 'crescimento, vendas por dia, ABC e previsão seguem o período (metas = mês corrente; radar = situação de agora)', mk: 'reputação, Buy Box e reclamações são do Mercado Livre' },
  ia: { data: 'não se aplica', mk: 'não se aplica' },
  integracoes: { data: 'não se aplica', mk: 'não se aplica' },
}

export type Tab = 'dashboard' | 'aprovacoes' | 'ads' | 'produtos' | 'precificacao' | 'inteligencia' | 'logistica' | 'afiliados' | 'sac' | 'ia' | 'financeiro' | 'conteudo' | 'integracoes'

const LIVE: { id: Tab; label: string; icon: any }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'produtos', label: 'Produtos & Anúncios', icon: Boxes },
  { id: 'precificacao', label: 'Precificação', icon: Tag },
  { id: 'logistica', label: 'Full & Logística', icon: Package },
  { id: 'afiliados', label: 'Afiliados & Criadores', icon: Users },
  { id: 'sac', label: 'Pedidos & SAC', icon: MessageSquare },
  { id: 'inteligencia', label: 'Inteligência', icon: LineChart },
  { id: 'financeiro', label: 'Financeiro', icon: Wallet },
  { id: 'conteudo', label: 'Conteúdo', icon: Sparkles },
  { id: 'ia', label: 'IA & Automações', icon: Bot },
  { id: 'aprovacoes', label: 'Aprovações', icon: CheckCircle2 },
  { id: 'ads', label: 'Publicidade', icon: Megaphone },
  { id: 'integracoes', label: 'Integrações', icon: Plug },
]

const SOON: { label: string; icon: any }[] = [
  { label: 'Planejamento', icon: CalendarDays },
]

export function Shell({
  tab, setTab, pendentes, onLogout, children,
}: { tab: Tab; setTab: (t: Tab) => void; pendentes?: number; onLogout: () => void; children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/5 bg-ink-850/70 px-3 py-5 lg:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-600 font-black text-white">M</div>
          <div className="leading-tight">
            <div className="text-sm font-bold text-white">Mundo D</div>
            <div className="text-[11px] text-slate-400">Commerce Hub</div>
          </div>
        </div>

        <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Cockpit</div>
        <nav className="mt-2 space-y-1">
          {LIVE.map((it) => {
            const Icon = it.icon
            const active = tab === it.id
            return (
              <button key={it.id} onClick={() => setTab(it.id)}
                className={clsx('group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                  active ? 'bg-brand-500/15 text-white' : 'text-slate-300 hover:bg-white/5')}>
                <Icon size={18} className={active ? 'text-brand-300' : 'text-slate-400 group-hover:text-slate-200'} />
                {it.label}
                {it.id === 'aprovacoes' && pendentes ? (
                  <span className="ml-auto rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-300">{pendentes}</span>
                ) : null}
              </button>
            )
          })}
        </nav>

        <div className="mt-6 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Próximas ondas</div>
        <nav className="mt-2 space-y-0.5 overflow-y-auto">
          {SOON.map((it) => {
            const Icon = it.icon
            return (
              <div key={it.label} className="flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] text-slate-500/80">
                <Icon size={16} className="text-slate-600" />
                {it.label}
                <span className="ml-auto text-[10px] text-slate-600">em breve</span>
              </div>
            )
          })}
        </nav>

        <button onClick={onLogout} className="mt-auto flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-slate-400 hover:bg-white/5 hover:text-slate-200">
          <LogOut size={16} /> Sair
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-10">
        <header className="flex items-center gap-3 border-b border-white/5 bg-ink-900/70 px-5 py-3 backdrop-blur">
          <div className="flex items-center gap-2 lg:hidden">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-brand-500 font-black text-white">M</div>
          </div>
          <div className="flex gap-1 lg:hidden">
            {LIVE.map((it) => (
              <button key={it.id} onClick={() => setTab(it.id)}
                className={clsx('rounded-lg px-3 py-1.5 text-xs font-semibold', tab === it.id ? 'bg-brand-500/20 text-white' : 'text-slate-400')}>
                {it.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-2 rounded-xl bg-white/5 px-3 py-1.5 text-xs text-slate-300">
            <Store size={14} className="text-brand-300" /> Nitron · Mundo UD
          </div>
        </header>
        <FiltroGlobal tab={tab} />
        </div>
        <main className="flex-1 px-5 py-6">{children}</main>
      </div>
    </div>
  )
}

function FiltroGlobal({ tab }: { tab: Tab }) {
  const f = useFiltro()
  const sup = SUPORTE[tab]
  const [de0, ate0] = intervalo(f.per)
  const [de, setDe] = useState(de0 || '')
  const [ate, setAte] = useState(ate0 || '')
  useEffect(() => { const [a, b] = intervalo(f.per); if (a && b) { setDe(a); setAte(b) } }, [f.per.p, f.per.de, f.per.ate])
  const max = iso(new Date())
  const aplicar = (d1: string, d2: string) => { if (d1 && d2) f.setPer({ p: 'custom', de: d1 <= d2 ? d1 : d2, ate: d1 <= d2 ? d2 : d1 }) }
  const dataOff = sup.data !== true, mkOff = sup.mk !== true
  const avisos = [typeof sup.mk === 'string' ? sup.mk : null, typeof sup.data === 'string' ? sup.data : null].filter(Boolean) as string[]
  return (
    <div className="border-b border-white/5 bg-ink-900/80 px-5 py-2 backdrop-blur">
      <div className="flex flex-wrap items-center gap-2">
        <div className={clsx('flex rounded-xl bg-white/5 p-1 text-[13px]', mkOff && 'opacity-60')} title={typeof sup.mk === 'string' ? sup.mk : 'Marketplace'}>
          {MK_OPCOES.map((m) => (
            <button key={m.v} onClick={() => f.setMk(m.v)}
              className={clsx('flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition', f.mk === m.v ? 'bg-brand-500 text-white' : 'text-slate-300 hover:text-white')}>
              {m.v !== 'todos' && <span className="h-2 w-2 rounded-full" style={{ background: m.cor }} />}{m.l}
            </button>
          ))}
        </div>
        <div className={clsx('flex flex-wrap items-center gap-1 rounded-xl bg-white/5 p-1 text-[13px]', dataOff && 'opacity-60')} title={typeof sup.data === 'string' ? sup.data : 'Período'}>
          <CalendarDays size={14} className="mx-1 text-slate-400" />
          {PRESETS.map((x) => (
            <button key={x.p} onClick={() => f.setPer({ p: x.p })}
              className={clsx('rounded-lg px-2.5 py-1 font-medium transition', f.per.p === x.p ? 'bg-brand-500 text-white' : 'text-slate-300 hover:text-white')}>{x.t}</button>
          ))}
          <div className={clsx('flex items-center gap-1 rounded-lg px-1.5', f.per.p === 'custom' && 'bg-brand-500/20 ring-1 ring-brand-500/40')}>
            <input type="date" value={de} max={max} onChange={(e) => { setDe(e.target.value); aplicar(e.target.value, ate) }} aria-label="Data inicial"
              className="w-[8.6rem] bg-transparent px-1 py-0.5 text-white [color-scheme:dark] focus:outline-none" />
            <span className="text-slate-500">até</span>
            <input type="date" value={ate} max={max} onChange={(e) => { setAte(e.target.value); aplicar(de, e.target.value) }} aria-label="Data final"
              className="w-[8.6rem] bg-transparent px-1 py-0.5 text-white [color-scheme:dark] focus:outline-none" />
          </div>
        </div>
        <div className="ml-auto text-xs text-slate-400">{f.de && f.ate ? `${dataBR(f.de)} a ${dataBR(f.ate)}` : 'toda a base'}</div>
      </div>
      {avisos.length > 0 && (
        <div className="mt-1.5 flex items-start gap-1.5 text-[11px] text-slate-400"><Info size={12} className="mt-0.5 shrink-0 text-brand-300" />{avisos.join(' · ')}</div>
      )}
    </div>
  )
}
