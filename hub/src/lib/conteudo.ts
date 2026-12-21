// Especialista de Conteúdo & Vídeo: regras por canal (sem IA generativa; só dados reais + boas práticas de cada marketplace).
// Tudo aqui é sugestão para um humano gravar/publicar. Nada é publicado automaticamente.

export type Mk = 'ML' | 'Shopee' | 'TikTok'
export type Tom = 'alta' | 'media' | 'ok'
export type Acao = { tom: Tom; titulo: string; porque: string; produto?: string; peso: number }
export type Roteiro = { nome: string; gancho: string; cenas: string[]; legenda: string }

const n = (v: any) => Number(v) || 0
const low = (s: any) => String(s || '').toLowerCase()
export const nomeCurto = (t: any) => String(t || '').replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+-\s+/g, ' · ').slice(0, 60)
// abaixo de 5 un no período anterior a variação em % engana (ex.: canal que acabou de começar)
export const cresc = (q30: number, qprev: number) => (qprev >= 5 ? Math.round(((q30 - qprev) / qprev) * 100) : null)

/** formato de vídeo que cada canal favorece */
export const FORMATO: Record<Mk, { duracao: string; formato: string; dica: string }> = {
  ML: { duracao: '30 a 60 s', formato: 'vertical (Clips) ou horizontal no anúncio', dica: 'Mostre o produto real em uso e as medidas. O comprador do ML quer tirar dúvida antes de comprar.' },
  Shopee: { duracao: '10 a 60 s', formato: 'vertical, com capa e texto grande', dica: 'Os primeiros 3 segundos e a capa decidem o clique. Mostre o produto inteiro logo no começo.' },
  TikTok: { duracao: '15 a 30 s', formato: 'vertical, pessoa real falando ou mostrando', dica: 'Gancho nos 2 primeiros segundos (o problema), depois a solução e o convite para o carrinho.' },
}

type Familia = { chaves: RegExp; problema: string; ideias: { nome: string; cenas: string[] }[] }
const FAMILIAS: Familia[] = [
  { chaves: /frasqueira|medicament|rem[eé]dio|farm[aá]cia/, problema: 'Sua gaveta de remédios está uma bagunça?',
    ideias: [
      { nome: 'Antes e depois da farmácia de casa', cenas: ['Gaveta ou sacola de remédios bagunçada', 'Separar por tipo nas divisórias e na bandeja', 'Fechar, mostrar a alça e guardar no armário'] },
      { nome: 'Tudo o que cabe', cenas: ['Mão segurando a frasqueira vazia (noção de tamanho)', 'Encher com caixas, frascos e cartelas reais', 'Mostrar a bandeja removível saindo e voltando'] },
      { nome: 'Remédio do bebê separado', cenas: ['Mostrar dois compartimentos: adulto e criança', 'Termômetro e itens de primeiros socorros', 'Levar na viagem: tampa fechada e alça'] },
    ] },
  { chaves: /pote|herm[eé]tic|trava|mantiment|porta frios|marmita/, problema: 'Seu pote vaza ou some a tampa?',
    ideias: [
      { nome: 'Teste da vedação', cenas: ['Encher o pote com água e fechar as travas', 'Virar de cabeça para baixo e balançar (sem vazar)', 'Mostrar as 4 travas em close'] },
      { nome: 'Geladeira ou armário organizado', cenas: ['Antes: embalagens abertas e soltas', 'Transferir arroz, feijão ou frios para os potes', 'Depois: potes empilhados e etiquetados'] },
      { nome: 'Tamanhos na mão', cenas: ['Colocar os tamanhos lado a lado', 'Mostrar quanto cabe em cada um (ex.: 1 kg de arroz)', 'Empilhar e encaixar para mostrar que economiza espaço'] },
    ] },
  { chaves: /gaveteiro|organizador|caixa|cesto|nicho|prateleira/, problema: 'Armário sem espaço e tudo misturado?',
    ideias: [
      { nome: 'Antes e depois do cantinho', cenas: ['Mostrar o espaço bagunçado', 'Montar ou encaixar o organizador em segundos', 'Guardar tudo e mostrar o resultado final'] },
      { nome: 'O que cabe em cada gaveta', cenas: ['Abrir gaveta por gaveta', 'Mostrar a capacidade com objetos reais', 'Fechar e mostrar o acabamento'] },
      { nome: 'Três usos diferentes', cenas: ['Escritório', 'Banheiro ou lavanderia', 'Quarto de criança ou oficina'] },
    ] },
  { chaves: /lixeira/, problema: 'Lixeira que fica aberta e com cheiro?',
    ideias: [
      { nome: 'Pedal em ação', cenas: ['Pisar no pedal e a tampa abre sozinha', 'Soltar e a tampa fecha devagar', 'Close no balde interno saindo para esvaziar'] },
      { nome: 'Combina com o ambiente', cenas: ['Lixeira no banheiro', 'Lixeira na cozinha ou escritório', 'Comparar tamanho com a mão ou um objeto conhecido'] },
      { nome: 'Antes e depois', cenas: ['Lixeira velha e feia', 'Trocar pela nova', 'Resultado com o ambiente arrumado'] },
    ] },
  { chaves: /travessa|boleira|queijeira|bandeja|forma|tigela|petisqueira/, problema: 'Quer servir bonito sem gastar muito?',
    ideias: [
      { nome: 'Da cozinha para a mesa', cenas: ['Preparar a comida', 'Servir na travessa', 'Mesa posta com a travessa em destaque'] },
      { nome: 'Mesa de café ou petiscos', cenas: ['Montar a mesa passo a passo', 'Close nos detalhes do produto', 'Resultado final com luz natural'] },
      { nome: 'Guardar com a tampa', cenas: ['Sobrou comida: tampar', 'Empilhar na geladeira', 'No dia seguinte: servir direto'] },
    ] },
  { chaves: /escova|banheiro|saboneteira|porta sab|tanquinho/, problema: 'Bancada do banheiro sempre bagunçada?',
    ideias: [
      { nome: 'Antes e depois da bancada', cenas: ['Escovas e cremes espalhados', 'Organizar no produto', 'Bancada limpa e organizada'] },
      { nome: 'Higiene com tampa', cenas: ['Mostrar a tampa protegendo as escovas', 'Abrir e fechar com uma mão', 'Lavar e secar com facilidade'] },
      { nome: 'Cores para cada ambiente', cenas: ['Mostrar as cores lado a lado', 'Combinar com o banheiro', 'Escolher a sua: chamada para o carrinho'] },
    ] },
  { chaves: /ferrament|maleta|parafus/, problema: 'Ferramentas perdidas na hora que você precisa?',
    ideias: [
      { nome: 'Tudo no lugar', cenas: ['Ferramentas espalhadas', 'Organizar nas divisórias', 'Fechar as travas e carregar pela alça'] },
      { nome: 'O que cabe', cenas: ['Maleta vazia, com medidas', 'Encher com as ferramentas reais', 'Mostrar a bandeja e os compartimentos'] },
      { nome: 'Do carro para a obra', cenas: ['Pegar no carro', 'Abrir no local do serviço', 'Achar a peça certa em segundos'] },
    ] },
]
const GERAL: Familia = { chaves: /.*/, problema: 'Qual problema esse produto resolve?',
  ideias: [
    { nome: 'Problema e solução', cenas: ['Mostrar o problema do dia a dia', 'Usar o produto', 'Resultado final'] },
    { nome: 'Medidas na mão', cenas: ['Produto ao lado de uma fita métrica ou da mão', 'Mostrar o que cabe dentro', 'Detalhes de acabamento em close'] },
    { nome: 'Abrindo a caixa', cenas: ['Embalagem chegando', 'Tirar e mostrar todas as partes', 'Primeiro uso'] },
  ] }

/** 3 roteiros de vídeo para o produto, no formato do canal. termos = buscas em alta (ML) para reforçar a legenda. */
export function ideias(titulo: string, mk: Mk, termos: string[] = []): { problema: string; roteiros: Roteiro[]; termo?: string } {
  const t = low(titulo)
  const fam = FAMILIAS.find((f) => f.chaves.test(t)) || GERAL
  const palavras = t.split(/[^a-zà-ú0-9]+/).filter((w) => w.length > 3)
  const termo = termos.find((x) => palavras.some((w) => low(x).includes(w)))
  const nome = nomeCurto(titulo).split(' · ')[0]
  const cta = mk === 'TikTok' ? 'Toque no carrinho laranja' : mk === 'Shopee' ? 'Link do produto aqui na Shopee' : 'Compre no anúncio'
  return {
    problema: fam.problema,
    termo,
    roteiros: fam.ideias.map((i) => ({
      nome: i.nome,
      gancho: fam.problema,
      cenas: i.cenas,
      legenda: `${nome}${termo ? ` · ${termo}` : ''} · ${cta}`,
    })),
  }
}

/** as ações da semana do especialista para o canal (as 5 de maior peso) */
export function especialista(mk: Mk, d: any): Acao[] {
  const a: Acao[] = []
  const top: any[] = d?.top || []
  if (mk === 'ML' || mk === 'Shopee') {
    for (const x of top) {
      const nm = nomeCurto(x.titulo)
      if (x.video === false) a.push({ tom: 'alta', titulo: `Gravar vídeo: ${nm}`, porque: `Vendeu ${n(x.q30)} un no período (${brlk(x.r30)}) e não tem vídeo no anúncio.`, produto: x.ref, peso: 50 + n(x.r30) / 100 })
      if (x.fotos != null && x.fotos < (mk === 'ML' ? 6 : 5)) a.push({ tom: 'media', titulo: `Completar fotos: ${nm}`, porque: `Só ${x.fotos} foto${x.fotos === 1 ? '' : 's'} num produto que vendeu ${n(x.q30)} un no período. Inclua medidas, uso real e detalhes.`, produto: x.ref, peso: 30 + n(x.r30) / 150 })
      if (mk === 'ML' && n(x.vprev) >= 100 && n(x.v30) < 0.7 * n(x.vprev)) a.push({ tom: 'alta', titulo: `Visitas caindo: ${nm}`, porque: `Caiu de ${n(x.vprev)} para ${n(x.v30)} visitas (−${Math.round((1 - n(x.v30) / n(x.vprev)) * 100)}%). Revise foto principal, título e se perdeu o catálogo.`, produto: x.ref, peso: 45 + n(x.vprev) / 50 })
      if (mk === 'ML' && n(x.v30) >= 300 && n(x.q30) / n(x.v30) < 0.01) a.push({ tom: 'media', titulo: `Muita visita, pouca venda: ${nm}`, porque: `${n(x.v30)} visitas e ${n(x.q30)} vendas (${((n(x.q30) / n(x.v30)) * 100).toFixed(1)}%). Vídeo e fotos melhores costumam converter mais; confira também o preço.`, produto: x.ref, peso: 35 + n(x.v30) / 100 })
      if (mk === 'Shopee' && x.nota != null && x.nota > 0 && x.nota < 4.6) a.push({ tom: 'media', titulo: `Nota baixa: ${nm}`, porque: `Nota ${Number(x.nota).toFixed(1)}. Um vídeo mostrando o tamanho real reduz a frustração de quem compra.`, produto: x.ref, peso: 25 })
    }
    if (mk === 'ML') {
      const tend: any[] = d?.tendencias || []
      const t0 = tend.find((t) => t.termos?.length)
      if (t0) a.push({ tom: 'ok', titulo: `Usar as buscas em alta de "${t0.nome}"`, porque: `Em alta agora: ${t0.termos.slice(0, 3).join(', ')}. Coloque esses termos na legenda dos vídeos e no título quando fizer sentido.`, peso: 20 })
    }
  }
  if (mk === 'TikTok') {
    const lv = d?.lives || {}
    const camp = top.slice(0, 5).map((x) => nomeCurto(x.titulo).split(' · ')[0])
    if (lv.disponivel && n(lv.total) === 0) a.push({ tom: 'alta', titulo: 'Fazer 1 live por semana', porque: `Nenhuma live nos últimos 90 dias na conta conectada. Comece com os mais vendidos: ${[...new Set(camp)].slice(0, 3).join(', ')}.`, peso: 80 })
    const sv: any[] = d?.sem_video || []
    const cr: any[] = (d?.criadores || []).filter((c: any) => c.convite_status !== 'aceito')
    if (sv.length) a.push({ tom: 'alta', titulo: `${sv.length} produtos sem nenhum vídeo`, porque: `Produtos sem vídeo não aparecem no feed. Comece por: ${sv.slice(0, 2).map((x) => nomeCurto(x.nome).slice(0, 35)).join('; ')}.`, peso: 70 })
    if (cr.length) a.push({ tom: 'media', titulo: `Convidar criadores: ${cr.slice(0, 2).map((c) => '@' + c.username).join(', ')}`, porque: `São os que mais vendem com vídeo na sua lista (${cr[0].faixa || 'GMV alto'}). Ofereça amostra dos campeões.`, peso: 60 })
    const o = d?.origem
    if (o) { const card = (o.visitantes || []).find((v: any) => v.tipo === 'PRODUCT_CARD')?.n || 0; const tot = (o.visitantes || []).reduce((s: number, v: any) => s + v.n, 0); if (tot > 0 && card / tot > 0.8) a.push({ tom: 'media', titulo: 'Quase todo visitante vem da vitrine', porque: `${Math.round((card / tot) * 100)}% dos visitantes chegam pelo cartão do produto. Vídeo e live trazem público novo.`, peso: 50 }) }
    const ct = d?.contas
    if (ct && (ct.anymarket || []).length) a.push({ tom: 'media', titulo: 'Conectar as outras contas do TikTok', porque: `Só "${ct.conectada || '—'}" está conectada. As que mais vendem (${ct.anymarket.join(', ')}) não aparecem nos números de vídeo e live.`, peso: 55 })
    for (const x of (d?.bombando || []).slice(0, 2)) a.push({ tom: 'ok', titulo: `Aproveitar a alta: ${nomeCurto(x.titulo)}`, porque: `Vendeu ${n(x.q30)} un no período (antes ${n(x.qprev)}). Grave um vídeo e leve para a próxima live.`, produto: x.ref, peso: 40 + n(x.q30) / 20 })
  }
  // um produto aparece no máximo 2 vezes
  const cont: Record<string, number> = {}
  return a.sort((x, y) => y.peso - x.peso).filter((x) => { if (!x.produto) return true; cont[x.produto] = (cont[x.produto] || 0) + 1; return cont[x.produto] <= 1 }).slice(0, 5)
}

export const brlk = (v: any) => { const x = n(v); return x >= 1000 ? `R$ ${(x / 1000).toFixed(1).replace('.', ',')} mil` : `R$ ${x.toFixed(0)}` }
