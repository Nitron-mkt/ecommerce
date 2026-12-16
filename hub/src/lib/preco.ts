// Regras de preço da Precificação. Espelham o cálculo de hub-precos (mesmas taxas por canal),
// para a tela recalcular a margem a qualquer preço sem ir ao servidor.

export type Faixa = { min: number; max: number; pct: number; fix: number }

const MARGEM_PISO = 0.10 // abaixo disso a sugestão não desce
const MARGEM_ALVO = 0.20 // sem concorrente, a sugestão leva a margem até aqui

function partes(it: any, p: number, faixas: Faixa[]) {
  const custo = Number(it.custo) || 0
  const emb = it.emb != null ? Number(it.emb) : 3
  const imp = it.imp != null ? Number(it.imp) : 0.08
  if (it.plataforma === 'ML') return { pct: imp + (it.ml_fee != null ? Number(it.ml_fee) : 0.13), fix: custo + emb + (p >= 79 ? Number(it.frete) || 0 : 0) }
  if (it.plataforma === 'Shopee') {
    const f = faixas.find((f) => p >= f.min && p <= f.max)
    return { pct: imp + (f ? f.pct : 20) / 100, fix: custo + emb + (f ? f.fix : 4) }
  }
  if (it.plataforma === 'TikTok') return { pct: imp + (p < 50 ? 0.1 : 0.06) + 0.06, fix: custo + emb + (p < 50 ? 4 : 6) }
  return { pct: imp + 0.14, fix: custo + emb }
}

/** margem (0..1) a um preço qualquer */
export function margemA(it: any, p: number, faixas: Faixa[]): number | null {
  if (!(p > 0) || it.custo == null) return null
  const { pct, fix } = partes(it, p, faixas)
  return 1 - pct - fix / p
}

/** menor preço que dá a margem pedida (as taxas mudam de faixa com o preço, então itera) */
export function precoPara(it: any, alvo: number, faixas: Faixa[]): number | null {
  if (it.custo == null) return null
  let p = Number(it.preco_atual) || 10
  for (let i = 0; i < 8; i++) {
    const { pct, fix } = partes(it, p, faixas)
    if (1 - pct - alvo <= 0) return null
    const np = fix / (1 - pct - alvo)
    if (Math.abs(np - p) < 0.005) { p = np; break }
    p = np
  }
  // garante a margem depois do arredondamento de faixa
  for (let i = 0; i < 40 && (margemA(it, p, faixas) ?? -1) < alvo - 1e-6; i++) p += 0.5
  return p
}

/** arredonda para cima terminando em ,90 */
export const ate90 = (p: number) => { let x = Math.floor(p) + 0.9; if (x + 1e-9 < p) x += 1; return Math.round(x * 100) / 100 }
/** maior preço terminando em ,90 que fica abaixo de p */
export const abaixo90 = (p: number) => { let x = Math.floor(p - 0.01) + 0.9; if (x >= p - 1e-9) x -= 1; return Math.round(x * 100) / 100 }

export type Conco = { preco: number; fonte: string; link?: string | null } | null

/** menor preço de concorrente conhecido para a linha */
export function concoMin(it: any, live?: any): Conco {
  const c: { preco: number; fonte: string; link?: string | null }[] = []
  if (live?.min > 0) c.push({ preco: Number(live.min), fonte: live.n ? `catálogo ML ao vivo · ${live.n} vendedor${live.n === 1 ? '' : 'es'}` : 'vencedor do catálogo ML (ao vivo)', link: live.item ? `https://produto.mercadolivre.com.br/${String(live.item).replace(/^MLB/, 'MLB-')}` : null })
  for (const k of ['conco1', 'conco2', 'conco3']) if (Number(it[k]) > 0) c.push({ preco: Number(it[k]), fonte: 'concorrente mapeado' })
  // 'preço que ganha' guardado: só sem dado ao vivo e se for plausível (o ML às vezes devolve valores irreais, ex. R$ 1,70)
  if (!live?.status && it.ptw_status === 'listed' && it.ptw_ganhando === false && Number(it.ptw_preco) >= 0.5 * Number(it.preco_atual)) c.push({ preco: Number(it.ptw_preco), fonte: 'preço que ganha o Buy Box' })
  if (!c.length) return null
  c.sort((a, b) => a.preco - b.preco)
  return c[0]
}

export type Sugestao = { preco: number; margem: number | null; motivo: string; tom: 'ok' | 'alerta' | 'info' } | null

export function sugerir(it: any, conco: Conco, faixas: Faixa[]): Sugestao {
  if (it.custo == null) return null
  const piso = precoPara(it, MARGEM_PISO, faixas)
  const alvo = precoPara(it, MARGEM_ALVO, faixas)
  const atual = Number(it.preco_atual) || 0
  const mAtual = margemA(it, atual, faixas)
  const pack = (p: number, motivo: string, tom: 'ok' | 'alerta' | 'info') => ({ preco: p, margem: margemA(it, p, faixas), motivo, tom })
  if (conco && piso) {
    const sob = abaixo90(conco.preco)
    if (sob >= piso) {
      if (Math.abs(sob - atual) < 0.05) return pack(atual, 'já está logo abaixo do concorrente', 'info')
      return pack(sob, atual > conco.preco ? 'você está mais caro: fica logo abaixo do concorrente' : 'dá para subir e continuar abaixo do concorrente', 'ok')
    }
    const p = ate90(piso)
    return pack(p, 'o concorrente está abaixo do seu preço mínimo de 10% de margem: não dá para brigar sem prejuízo', 'alerta')
  }
  if (alvo && (mAtual == null || mAtual < MARGEM_ALVO - 0.005)) return pack(ate90(alvo), 'sem concorrente conhecido: leva a margem a 20%', 'info')
  return null
}
