import { ReactNode } from 'react'
import clsx from 'clsx'
import {
  LayoutDashboard, CheckCircle2, Megaphone, Boxes, Tag, Users, Sparkles,
  Package, MessageSquare, LineChart, Wallet, CalendarDays, Bot, Plug, LogOut, Store,
} from 'lucide-react'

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
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-white/5 bg-ink-900/70 px-5 py-3 backdrop-blur">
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
        <main className="flex-1 px-5 py-6">{children}</main>
      </div>
    </div>
  )
}
