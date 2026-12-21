// Filtro global da cabine: marketplace + período. Vale para todas as telas (cada tela usa o que faz sentido para ela).
import { createContext, ReactNode, useContext, useEffect, useMemo, useState } from 'react'

export type Mk = 'todos' | 'ML' | 'Shopee' | 'TikTok'
export type Preset = '7d' | '30d' | 'mes' | 'mespass' | 'tudo' | 'custom'
export type Periodo = { p: Preset; de?: string; ate?: string }

export const MK_OPCOES: { v: Mk; l: string; cor: string }[] = [
  { v: 'todos', l: 'Todos', cor: '#94a3b8' },
  { v: 'ML', l: 'Mercado Livre', cor: '#f2c14e' },
  { v: 'Shopee', l: 'Shopee', cor: '#ff6a3d' },
  { v: 'TikTok', l: 'TikTok Shop', cor: '#22d3ee' },
]
export const MK_CODE: Record<Mk, string | null> = { todos: null, ML: 'MERCADO_LIVRE', Shopee: 'SHOPEE', TikTok: 'TIKTOK_SHOP' }
export const mkNome = (m: Mk) => MK_OPCOES.find((x) => x.v === m)?.l || m
// aceita os vários jeitos que as telas escrevem o canal (MERCADO_LIVRE, ML, SHOPEE, Shopee, TIKTOK_SHOP, TikTok...)
export function mkDe(s: any): Mk | null {
  const t = String(s || '').toUpperCase()
  if (!t) return null
  if (t.includes('MERCADO') || t === 'ML' || t.startsWith('MLB')) return 'ML'
  if (t.includes('SHOPEE')) return 'Shopee'
  if (t.includes('TIKTOK')) return 'TikTok'
  return null
}

export const PRESETS: { p: Preset; t: string }[] = [
  { p: '7d', t: '7 dias' }, { p: '30d', t: '30 dias' }, { p: 'mes', t: 'Este mês' },
  { p: 'mespass', t: 'Mês passado' }, { p: 'tudo', t: 'Tudo' },
]
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export function intervalo(per: Periodo): [string | null, string | null] {
  const h = new Date(); const hoje = iso(h)
  const menos = (n: number) => { const x = new Date(h); x.setDate(x.getDate() - n); return iso(x) }
  // 7 e 30 dias = dias completos (até ontem), para a comparação com o período anterior ser justa
  if (per.p === '7d') return [menos(7), menos(1)]
  if (per.p === '30d') return [menos(30), menos(1)]
  if (per.p === 'mes') return [iso(new Date(h.getFullYear(), h.getMonth(), 1)), hoje]
  if (per.p === 'mespass') return [iso(new Date(h.getFullYear(), h.getMonth() - 1, 1)), iso(new Date(h.getFullYear(), h.getMonth(), 0))]
  if (per.p === 'custom') return [per.de || null, per.ate || null]
  return [null, null]
}
export const dataBR = (s?: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '')
export const dataCurta = (s?: string | null) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : '')

type Ctx = {
  mk: Mk; setMk: (m: Mk) => void
  per: Periodo; setPer: (p: Periodo) => void
  de: string | null; ate: string | null // null,null = toda a base
  rotulo: string
  noPeriodo: (iso: any) => boolean // data (ISO) dentro do período escolhido
  noMk: (canal: any) => boolean // canal bate com o marketplace escolhido
}
const C = createContext<Ctx | null>(null)

function ler<T>(k: string, padrao: T): T { try { const x = JSON.parse(localStorage.getItem(k) || ''); return x ?? padrao } catch { return padrao } }

export function FiltroProvider({ children }: { children: ReactNode }) {
  const [mk, setMk] = useState<Mk>(() => ler<Mk>('filtro_mk', 'todos'))
  const [per, setPer] = useState<Periodo>(() => ler<Periodo>('filtro_periodo', ler<Periodo>('dash_periodo', { p: '30d' })))
  useEffect(() => { localStorage.setItem('filtro_mk', JSON.stringify(mk)) }, [mk])
  useEffect(() => { localStorage.setItem('filtro_periodo', JSON.stringify(per)) }, [per])
  const v = useMemo<Ctx>(() => {
    const [de, ate] = intervalo(per)
    const rotulo = de && ate ? `${dataBR(de)} a ${dataBR(ate)}` : 'toda a base'
    return {
      mk, setMk, per, setPer, de, ate, rotulo,
      noPeriodo: (d: any) => { if (!de || !ate || !d) return true; const s = iso(new Date(d)); return s >= de && s <= ate },
      noMk: (canal: any) => mk === 'todos' || mkDe(canal) === mk,
    }
  }, [mk, per.p, per.de, per.ate])
  return <C.Provider value={v}>{children}</C.Provider>
}
export function useFiltro() { const v = useContext(C); if (!v) throw new Error('FiltroProvider ausente'); return v }
