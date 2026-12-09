export const brl = (v: any) =>
  (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
export const brlCents = (v: any) =>
  (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const num = (v: any) => (Number(v) || 0).toLocaleString('pt-BR')
export const pct = (v: any, d = 1) =>
  v == null ? '—' : `${(Number(v) * 100).toFixed(d)}%`
export const timeAgo = (iso: string) => {
  if (!iso) return ''
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 3600) return `${Math.floor(s / 60)}min`
  if (s < 86400) return `${Math.floor(s / 3600)}h`
  return `${Math.floor(s / 86400)}d`
}
