// hub-ia: IA & Automacoes - roster COMPLETO dos 11 agentes do squad (papel + estado), rotinas da cabine, e rodar o squad. Auth x-hub-key.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const PROJ='https://bwbeieumxcuomtrvlqxs.supabase.co'; const SQUAD_SECRET='__REDIGIDO__'; // valor real so na versao publicada no Supabase: NAO publicar esta copia sem recoloca-lo (ideal: mover para Deno.env)
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});

// roster fixo dos 11 agentes (key = squad_acao.agente quando ligado ao motor)
const ROSTER=[
  {key:'gestor', nome:'Gestor do squad', emoji:'🧭', grupo:'gestor', fonte:null, papel:'Conduz a reunião, arbitra entre os agentes, consolida o relatório e enfileira as propostas para você aprovar.'},
  {key:'desempenho', nome:'Desempenho', emoji:'📈', grupo:'negócio', fonte:'desempenho', papel:'Explica por que vendas, margem, visitas ou reputação subiram ou caíram, em que canal, e acompanha metas.'},
  {key:'preco', nome:'Preço & Concorrência', emoji:'🏷️', grupo:'negócio', fonte:'preco', papel:'Margem real por SKU e canal com o custo do Sankhya, concorrência e Buy Box; ajusta preços nas travas.'},
  {key:'estoque', nome:'Estoque', emoji:'📦', grupo:'negócio', fonte:'estoque', papel:'Cobertura em dias por SKU/canal, prevê ruptura, cuida do Full e sugere reposição e redistribuição.'},
  {key:'promocoes', nome:'Promoções', emoji:'🎟️', grupo:'negócio', fonte:'promocoes', papel:'Avalia cada convite de promoção, oferta relâmpago e cupom contra a margem mínima; aceita, recusa ou migra.'},
  {key:'anuncios', nome:'Anúncios & Cadastro', emoji:'📝', grupo:'negócio', fonte:'anuncios', papel:'Cria e corrige produtos/anúncios no Anymarket (título, descrição, atributos, categoria, variações) e qualidade.'},
  {key:'criativo', nome:'Criativo (imagens)', emoji:'🎨', grupo:'negócio', fonte:'criativo', papel:'Planeja o conjunto de imagens do anúncio (principal, infográficos, medidas, capas) com a trava de identidade.'},
  {key:'ads', nome:'Publicidade (Ads)', emoji:'📣', grupo:'negócio', fonte:'ads', papel:'ML Ads, Shopee Ads e TikTok: verba, lances, ACOS/ROAS/TACOS, pausa e realocação conforme margem e stock.'},
  {key:'sac', nome:'Atendimento (SAC)', emoji:'💬', grupo:'negócio', fonte:'sac', papel:'Responde perguntas, pós-venda, reclamações, devoluções e mediações; protege a reputação.'},
  {key:'tiktok', nome:'TikTok Shop', emoji:'🎵', grupo:'negócio', fonte:'tiktok', papel:'Criadores, afiliados, comissões, amostras, lives e vídeos — o canal pelo lado que mais vende.'},
  {key:'tecnico', nome:'Técnico de plataformas', emoji:'🔧', grupo:'técnico', fonte:'tecnico', papel:'Transmite anúncios, habilita canais, escreve preço/estoque e depura erros de transmissão (Anymarket/ML/Shopee/TikTok).'},
];
// rotinas REAIS da cabine (nada de Nina/CRM)
const ROTINAS=[
  {nome:'Motor do squad', detalhe:'Varre os anúncios, gera as propostas e monta o relatório', cadencia:'diário 08:00', jobs:['squad-motor-diario']},
  {nome:'Sinal de concorrência (Buy Box)', detalhe:'Atualiza quem ganha o catálogo no Mercado Livre', cadencia:'diário', jobs:['hub-conco-ptw-diario']},
  {nome:'Espelho Anymarket', detalhe:'Produtos, anúncios por canal e estoque sempre frescos', cadencia:'cada 6h', jobs:['anymarket-produtos-sync','anymarket-anuncios-0','anymarket-estoque-cd']},
  {nome:'Tokens dos canais', detalhe:'Renova o acesso a ML, Shopee e TikTok', cadencia:'cada 2–4h', jobs:['ml-token-refresh','shopee-refresh']},
  {nome:'Coleta de vendas e devoluções', detalhe:'Puxa pedidos e devoluções de Shopee e TikTok', cadencia:'contínuo', jobs:['mkt-coleta-shopee','mkt-coleta-tiktok','mkt-devolucoes-coleta-shopee']},
];

Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const url=new URL(req.url); const r=url.searchParams.get('r')||'';
  const body=req.method==='POST'?await req.json().catch(()=>({})):{};
  const key=req.headers.get('x-hub-key')||body.hub_key||'';
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||key!==cfg.hub_key) return J({error:'nao_autorizado'},401);

    if(r==='ia'){
      const ag=(await c.queryObject`SELECT agente, count(*)::int total, count(*) FILTER (WHERE status='pendente')::int pendentes, count(*) FILTER (WHERE status IN ('aprovada','executada'))::int aceitas, count(*) FILTER (WHERE status='dispensada')::int dispensadas, count(*) FILTER (WHERE auto_exec)::int auto, round(COALESCE(sum(impacto_rs) FILTER (WHERE status='pendente'),0)::numeric,0)::float impacto FROM squad_acao GROUP BY agente`).rows as any[];
      const tipos=(await c.queryObject`SELECT agente, tipo, count(*)::int n FROM squad_acao WHERE status='pendente' GROUP BY agente,tipo ORDER BY count(*) DESC`).rows as any[];
      const byKey:Record<string,any>={}; for(const a of ag) byKey[a.agente]=a;
      const agentes=ROSTER.map(rr=>{
        const live = rr.fonte ? byKey[rr.fonte] : null;
        const ligado = !!live || rr.key==='gestor';
        return { ...rr, ligado,
          total: live?.total||0, pendentes: live?.pendentes||0, aceitas: live?.aceitas||0, dispensadas: live?.dispensadas||0, auto: live?.auto||0, impacto: live?.impacto||0,
          tipos: live ? tipos.filter(t=>t.agente===rr.fonte).slice(0,4).map(t=>({tipo:t.tipo,n:t.n})) : [] };
      });
      // rotinas da cabine: ultima execucao por job
      const jobnames=[...new Set(ROTINAS.flatMap(x=>x.jobs))];
      const runs=(await c.queryObject({text:`SELECT j.jobname, j.active, d.start_time, d.status FROM cron.job j LEFT JOIN LATERAL (SELECT start_time,status FROM cron.job_run_details dd WHERE dd.jobid=j.jobid ORDER BY start_time DESC LIMIT 1) d ON true WHERE j.jobname = ANY($1)`,args:[jobnames]})).rows as any[];
      const rmap:Record<string,any>={}; for(const x of runs) rmap[x.jobname]=x;
      const rotinas=ROTINAS.map(g=>{
        const js=g.jobs.map(n=>rmap[n]).filter(Boolean);
        const ult=js.map(x=>x.start_time).filter(Boolean).sort().slice(-1)[0]||null;
        const ativa=js.length>0 && js.every(x=>x.active);
        const falhou=js.some(x=>x.status==='failed');
        return { nome:g.nome, detalhe:g.detalhe, cadencia:g.cadencia, ativa, ultima:ult, estado: !ativa?'parada':falhou?'falha':'ok' };
      });
      const rel=(await c.queryObject`SELECT dia,gerado_em FROM squad_relatorio ORDER BY dia DESC LIMIT 1`).rows[0]||null;
      const tot=(await c.queryObject`SELECT count(*) FILTER (WHERE status='pendente')::int pend, round(COALESCE(sum(impacto_rs) FILTER (WHERE status='pendente'),0)::numeric,0)::float impacto FROM squad_acao`).rows[0];
      const ligados=agentes.filter(a=>a.ligado && a.total>0).length;
      return J({agentes, rotinas, relatorio:rel, pendentes:tot, ligados});
    }
    if(r==='ia_rodar' && req.method==='POST'){
      const antes=(await c.queryObject`SELECT count(*)::int n FROM squad_acao WHERE status='pendente'`).rows[0] as any;
      const rr=await fetch(PROJ+'/functions/v1/squad-motor?acao=rodar&secret='+SQUAD_SECRET);
      const txt=await rr.text();
      const depois=(await c.queryObject`SELECT count(*)::int n FROM squad_acao WHERE status='pendente'`).rows[0] as any;
      return J({ok:rr.status<300, http:rr.status, novas: Math.max(0,(depois.n||0)-(antes.n||0)), pendentes_agora: depois.n, relatorio: txt.slice(0,1500)});
    }
    return J({error:'rota',rotas:['ia','ia_rodar']},404);
  }catch(e){ return J({error:String(e).slice(0,300)},500); } finally{ await c.end(); }
});
