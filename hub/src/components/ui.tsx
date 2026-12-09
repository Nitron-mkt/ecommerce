import { ReactNode } from 'react'
import clsx from 'clsx'

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={clsx('card', className)}>{children}</div>
}

export function Kpi({
  label, value, sub, accent = 'brand', icon,
}: { label: string; value: ReactNode; sub?: ReactNode; accent?: string; icon?: ReactNode }) {
  const ring: Record<string, string> = {
    brand: 'text-brand-400 bg-brand-500/10',
    emerald: 'text-emerald-400 bg-emerald-500/10',
    amber: 'text-amber-400 bg-amber-500/10',
    rose: 'text-rose-400 bg-rose-500/10',
    sky: 'text-sky-400 bg-sky-500/10',
  }
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[13px] font-medium text-slate-400">{label}</div>
          <div className="mt-1.5 text-2xl font-extrabold tracking-tight text-white">{value}</div>
          {sub && <div className="mt-1 text-xs text-slate-400">{sub}</div>}
        </div>
        {icon && <div className={clsx('grid h-10 w-10 place-items-center rounded-xl', ring[accent])}>{icon}</div>}
      </div>
    </Card>
  )
}

export function Badge({ tone = 'slate', children }: { tone?: string; children: ReactNode }) {
  const m: Record<string, string> = {
    slate: 'bg-white/5 text-slate-300',
    green: 'bg-emerald-500/15 text-emerald-300',
    amber: 'bg-amber-500/15 text-amber-300',
    red: 'bg-rose-500/15 text-rose-300',
    blue: 'bg-sky-500/15 text-sky-300',
    brand: 'bg-brand-500/15 text-brand-300',
  }
  return <span className={clsx('chip', m[tone])}>{children}</span>
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 p-8 text-slate-400">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-brand-400" />
      {label || 'Carregando…'}
    </div>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">{children}</h3>
      {right}
    </div>
  )
}
