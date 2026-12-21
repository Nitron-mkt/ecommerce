const BASE = 'https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-api'

export function getKey(): string {
  return localStorage.getItem('hub_key') || ''
}
export function setKey(k: string) {
  localStorage.setItem('hub_key', k.trim())
}
export function clearKey() {
  localStorage.removeItem('hub_key')
}

async function req(route: string, opts: { method?: string; body?: any } = {}) {
  const r = await fetch(`${BASE}?r=${route}`, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', 'x-hub-key': getKey() },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  })
  const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
  if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
  return j
}

export const api = {
  dashboard: () => req('dashboard'),
  aprovacoes: (status = 'pendente', limit = 150) => req(`aprovacoes&status=${status}&limit=${limit}`),
  decidir: (id: string, decisao: 'aprovar' | 'recusar', por = 'cockpit') =>
    req('decidir', { method: 'POST', body: { id, decisao, por } }),
  relatorio: () => req('relatorio'),
  ads: (de?: string | null, ate?: string | null) => req(`ads${de && ate ? `&de=${de}&ate=${ate}` : ''}`),
  adsCheck: (loja = 'Mundo UD') => req(`ads_check&loja=${encodeURIComponent(loja)}`),
  adsAcao: (payload: { loja?: string; acao: 'status' | 'budget' | 'criar'; campaign_id?: string; status?: string; budget?: number; nome?: string; roas_target?: number }) =>
    req('ads_acao', { method: 'POST', body: payload }),
  produtos: (p: { loja?: string; q?: string; status?: string; offset?: number; limit?: number }) =>
    req(`produtos&loja=${encodeURIComponent(p.loja || 'Mundo UD')}&status=${p.status || 'active'}&q=${encodeURIComponent(p.q || '')}&offset=${p.offset || 0}&limit=${p.limit || 24}`),
  produtosAcao: (payload: { loja?: string; item_id: string; acao: 'pausar' | 'ativar' | 'preco' | 'estoque'; valor?: number }) =>
    req('produtos_acao', { method: 'POST', body: payload }),
  produtoMedida: (payload: { loja?: string; item_id: string; registrar?: boolean }) =>
    req('produto_medida', { method: 'POST', body: payload }),
  produtoDescricao: (payload: { loja?: string; item_id: string; modo?: 'prepend' | 'substituir'; aplicar?: boolean }) =>
    req('produto_descricao', { method: 'POST', body: payload }),
  precificacao: async (p: { loja?: string; sit?: string; canal?: string; q?: string; offset?: number; limit?: number }) => {
    const u = `https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-precos?r=precificacao&loja=${encodeURIComponent(p.loja || 'todas')}&sit=${p.sit || 'prejuizo'}&canal=${p.canal || 'todos'}&q=${encodeURIComponent(p.q || '')}&offset=${p.offset || 0}&limit=${p.limit || 30}`
    const r = await fetch(u, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  // menor preço de outros vendedores no catálogo do ML, ao vivo (só leitura)
  precosConco: async (ids: string[]) => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-precos?r=conco', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-key': getKey() }, body: JSON.stringify({ ids }),
    })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  // sem confirmar = prévia (nada muda); confirmar=true grava no Anymarket. Devolve o JSON mesmo em 4xx (prévia de confirmação extra).
  precoAplicar: async (payload: { plataforma: string; loja: string; listing_id: string; referencia?: string; preco: number; confirmar?: boolean; forcar?: boolean }) => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-precos?r=preco_aplicar', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-key': getKey() }, body: JSON.stringify(payload),
    })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok && r.status !== 409) throw Object.assign(new Error(j.msg || j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  intelPanorama: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-intel?r=panorama', { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  inteligencia: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-intel?r=inteligencia', { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  concoStatus: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-conco?acao=status', { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  concoColetar: async (lote = 140) => {
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-conco?acao=ptw&lote=${lote}&budget_s=50`, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  scrapeStatus: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-conco?acao=scrape', { headers: { 'x-hub-key': getKey() } })
    return r.json().catch(() => ({ armado: true, ligado: false }))
  },
  cmdRadar: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-cmd?r=radar', { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  cmdMeta: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-cmd?r=meta', { headers: { 'x-hub-key': getKey() } })
    return r.json().catch(() => ({ error: 'resposta inválida' }))
  },
  cmdMetaSet: async (meta: number) => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-cmd?r=meta_set', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-key': getKey() }, body: JSON.stringify({ meta }) })
    return r.json().catch(() => ({ error: 'resposta inválida' }))
  },
  cmdBuscaref: async (q: string) => {
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-cmd?r=buscaref&q=${encodeURIComponent(q)}`, { headers: { 'x-hub-key': getKey() } })
    return r.json().catch(() => ({ itens: [] }))
  },
  cmdSku: async (ref: string) => {
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-cmd?r=sku&ref=${encodeURIComponent(ref)}`, { headers: { 'x-hub-key': getKey() } })
    return r.json().catch(() => ({ error: 'resposta inválida' }))
  },
  fin: async (mes: 'atual' | 'anterior' = 'atual') => {
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-fin?r=fin&mes=${mes}`, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  catProdutos: async (p: { mk?: string; st?: string; cat?: string; foto?: string; conta?: string; q?: string; offset?: number; limit?: number }) => {
    const u = `https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-cat?r=produtos&mk=${p.mk || 'todos'}&st=${p.st || 'todos'}&cat=${p.cat || 'todos'}&foto=${p.foto || 'todas'}&conta=${encodeURIComponent(p.conta || 'todos')}&q=${encodeURIComponent(p.q || '')}&offset=${p.offset || 0}&limit=${p.limit || 30}`
    const r = await fetch(u, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  catProduto: async (ref: string) => {
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-cat?r=produto&ref=${encodeURIComponent(ref)}`, { headers: { 'x-hub-key': getKey() } })
    return r.json().catch(() => ({ error: 'resposta inválida' }))
  },
  amFicha: async (ref: string) => {
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-am?r=ficha&ref=${encodeURIComponent(ref)}`, { headers: { 'x-hub-key': getKey() } })
    return r.json().catch(() => ({ error: 'resposta inválida' }))
  },
  catFacets: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-cat?r=facets', { headers: { 'x-hub-key': getKey() } })
    return r.json().catch(() => ({ contas: [] }))
  },
  conteudo: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-conteudo?r=conteudo', { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  conteudoCanal: async (mk: 'ML' | 'Shopee' | 'TikTok', de?: string | null, ate?: string | null) => {
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-conteudo?r=canal&mk=${mk}${de && ate ? `&de=${de}&ate=${ate}` : ''}`, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  vendas: async (de?: string, ate?: string, mk = 'todos', r0 = 'vendas', extra = '') => {
    const q = `?r=${r0}&mk=${mk}${de && ate ? `&de=${de}&ate=${ate}` : ''}${extra}`
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-vendas${q}`, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  acaoDetalhe: async (id: string) => {
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-acao?r=detalhe&id=${encodeURIComponent(id)}`, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  acaoExecutar: async (id: string, confirmar: boolean) => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-acao?r=executar', { method: 'POST', headers: { 'x-hub-key': getKey(), 'Content-Type': 'application/json' }, body: JSON.stringify({ id, confirmar }) })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.msg || j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  acaoDispensarResolvidas: async (confirmar: boolean) => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-acao?r=dispensar_resolvidas', { method: 'POST', headers: { 'x-hub-key': getKey(), 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmar }) })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.msg || j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  acaoSituacao: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-acao?r=situacao', { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  shopeeSac: async (aba: string, loja = 'todas') => {
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-shopee?r=sac&aba=${aba}&loja=${encodeURIComponent(loja)}`, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  // sem confirmar = prévia (nada é enviado); confirmar=true envia ao comprador na Shopee
  shopeeResponder: async (p: { tipo: 'chat' | 'avaliacao'; loja: string; alvo: string; texto: string; confirmar?: boolean }) => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-shopee?r=responder', { method: 'POST', headers: { 'x-hub-key': getKey(), 'Content-Type': 'application/json' }, body: JSON.stringify(p) })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.msg || j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  saudeShopee: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-conteudo?r=saude_shopee', { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  conteudoFotos: async (ref: string) => {
    const r = await fetch(`https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-conteudo?r=fotos&ref=${encodeURIComponent(ref)}`, { headers: { 'x-hub-key': getKey() } })
    return r.json().catch(() => ({ error: 'resposta inválida' }))
  },
  status: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-status?r=status', { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  logistica: async (p: { sit?: string; q?: string; offset?: number; limit?: number }) => {
    const u = `https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-log?r=logistica&sit=${p.sit || 'excesso'}&q=${encodeURIComponent(p.q || '')}&offset=${p.offset || 0}&limit=${p.limit || 30}`
    const r = await fetch(u, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  afiliados: async (p: { status?: string; sort?: string; q?: string; offset?: number; limit?: number }) => {
    const u = `https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-afi?r=afiliados&status=${p.status || 'todos'}&sort=${p.sort || 'score'}&q=${encodeURIComponent(p.q || '')}&offset=${p.offset || 0}&limit=${p.limit || 30}`
    const r = await fetch(u, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  afiliadoMarcar: async (username: string, status: 'selecionado' | 'descartado' | 'novo') => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-afi?r=afiliado_marcar', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-key': getKey() }, body: JSON.stringify({ username, status }),
    })
    return r.json()
  },
  afiliadoDescobrir: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-afi?r=descobrir', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-key': getKey() }, body: '{}' })
    return r.json()
  },
  afiliadoPedidos: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-afi?r=pedidos', { headers: { 'x-hub-key': getKey() } })
    return r.json()
  },
  afiliadoConvite: async (payload: { rate?: number; dias?: number; confirmar?: boolean }) => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-afi?r=convite', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-key': getKey() }, body: JSON.stringify(payload) })
    return r.json()
  },
  sac: async (p: { aba?: string; loja?: string }) => {
    const u = `https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-sac?r=sac&aba=${p.aba || 'perguntas'}&loja=${encodeURIComponent(p.loja || 'todas')}`
    const r = await fetch(u, { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  sacResponder: async (payload: { loja: string; question_id: string; text: string }) => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-sac?r=sac_responder', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-key': getKey() }, body: JSON.stringify(payload) })
    return r.json()
  },
  ia: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-ia?r=ia', { headers: { 'x-hub-key': getKey() } })
    const j = await r.json().catch(() => ({ error: 'resposta inválida' }))
    if (!r.ok) throw Object.assign(new Error(j.error || `HTTP ${r.status}`), { status: r.status })
    return j
  },
  iaToggle: async (codigo: string, ativa: boolean) => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-ia?r=ia_toggle', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-key': getKey() }, body: JSON.stringify({ codigo, ativa }) })
    return r.json()
  },
  iaRodar: async () => {
    const r = await fetch('https://bwbeieumxcuomtrvlqxs.supabase.co/functions/v1/hub-ia?r=ia_rodar', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-hub-key': getKey() }, body: '{}' })
    return r.json()
  },
}
