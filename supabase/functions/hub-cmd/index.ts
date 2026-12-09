// hub-cmd: camadas de comando da Inteligencia.
// ?r=radar  -> alertas acionaveis (o que mudou/exige acao) + ruptura (previsao x estoque)
// ?r=buscaref&q= -> acha referencia por titulo (p/ Raio-X)
// ?r=sku&ref= -> Raio-X de 1 SKU (vendas, margem, estoque, anuncios, buy box, concorrencia, squad)
// ?r=meta (GET) / ?r=meta_set (POST {meta}) -> metas & ritmo do mes
// Auth x-hub-key.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
async function g(url:string,tok:string){try{const r=await fetch(url,{headers:{'Authorization':'Bearer '+tok}});return r.ok?await r.json():{ERR:r.status};}catch(e){return{ERR:String(e).slice(0,30)};}}
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const r=u.searchParams.get('r')||'radar';
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    const key=req.headers.get('x-hub-key')||'';
    if(!cfg||key!==cfg.hub_key) return J({error:'nao_autorizado'},401);

    if(r==='meta'||r==='meta_set'){
      if(r==='meta_set'){ const b=await req.json().catch(()=>({})); const v=Number(b.meta)||0; await c.queryObject({text:`INSERT INTO hub_config_kv(k,value,atualizado_em) VALUES('meta_fat_mes',$1,now()) ON CONFLICT(k) DO UPDATE SET value=$1, atualizado_em=now()`,args:[String(v)]}); }
      const mk=(await c.queryObject`SELECT value FROM hub_config_kv WHERE k='meta_fat_mes'`).rows[0] as any; const meta=Number(mk?.value||0);
      const m=(await c.queryObject`SELECT COALESCE(sum(total),0)::float mtd, count(*)::int pedidos FROM anymarket_pedido WHERE payment_date>=date_trunc('month',now())`).rows[0] as any;
      const canal=(await c.queryObject`SELECT marketplace, COALESCE(sum(total),0)::float v, count(*)::int n FROM anymarket_pedido WHERE payment_date>=date_trunc('month',now()) GROUP BY 1 ORDER BY v DESC`).rows;
      const mesant=(await c.queryObject`SELECT COALESCE(sum(total),0)::float v FROM anymarket_pedido WHERE payment_date>=date_trunc('month',now())-interval '1 month' AND payment_date<date_trunc('month',now())`).rows[0] as any;
      const now=new Date(); const dia=now.getUTCDate(); const diasMes=new Date(now.getUTCFullYear(),now.getUTCMonth()+1,0).getUTCDate();
      const mtd=m?.mtd||0; const proj=dia>0?mtd/dia*diasMes:0;
      return J({meta, mtd, pedidos:m?.pedidos||0, canais:canal, mes_anterior:mesant?.v||0, dia, dias_mes:diasMes, projecao:proj, ating_meta:meta>0?mtd/meta:null, ritmo_proj_meta:meta>0?proj/meta:null});
    }

    if(r==='buscaref'){
      const q=(u.searchParams.get('q')||'').trim(); if(q.length<2) return J({itens:[]});
      const rows=(await c.queryObject({text:`SELECT referencia, left(COALESCE(descrprod,referencia),60) titulo FROM precificacao_produto WHERE descrprod ILIKE '%'||$1||'%' OR referencia ILIKE '%'||$1||'%' ORDER BY referencia LIMIT 15`,args:[q]})).rows;
      return J({itens:rows});
    }

    if(r==='sku'){
      const ref=(u.searchParams.get('ref')||'').trim(); if(!ref) return J({error:'ref'},400);
      const venda=(await c.queryObject({text:`SELECT referencia, qtd::int, receita::float, pedidos::int, classe_abc, primeira::date, ultima::date, qtd_ml::int, qtd_shopee::int FROM v_vendas_ref WHERE referencia=$1`,args:[ref]})).rows[0]||null;
      const prod=(await c.queryObject({text:`SELECT left(descrprod,80) titulo, custo_final::float custo, estoque_cd::float estoque_cd, estoque_nitron::float estoque_nitron, preco_ultimo::float preco_ultimo, linha, marca FROM precificacao_produto WHERE referencia=$1 LIMIT 1`,args:[ref]})).rows[0]||null;
      const anuncios=(await c.queryObject({text:`SELECT loja, plataforma, listing_id, preco_atual::float preco, margem_real::float margem, ptw_status, ptw_ganhando, ptw_preco::float ptw_preco, conco1::float conco1, conco2::float conco2, conco3::float conco3, ml_status FROM anuncio_proprio WHERE referencia=$1 ORDER BY plataforma, loja`,args:[ref]})).rows;
      const squad=(await c.queryObject({text:`SELECT agente, tipo, conta, acao_sugerida, impacto_rs::float impacto_rs, status, criado_em FROM squad_acao WHERE referencia=$1 ORDER BY criado_em DESC LIMIT 10`,args:[ref]})).rows;
      // velocidade e cobertura
      let vpd=0, dias_cob=null as any;
      if(venda){ const dd=Math.max(1,(new Date(venda.ultima).getTime()-new Date(venda.primeira).getTime())/864e5,30); vpd=Number(venda.qtd)/dd; const est=prod?Number(prod.estoque_cd||0):0; dias_cob=vpd>0?Math.round(est/vpd):null; }
      return J({ref, venda, produto:prod, anuncios, squad, giro:{vpd:Math.round(vpd*10)/10, dias_cob}});
    }

    // === RADAR ===
    const lojas=(await c.queryObject`SELECT loja, ml_user_id::text uid, access_token FROM ml_conta_token ORDER BY loja`).rows as any[];
    const alertas:any[]=[];
    // reputacao + perguntas (ML)
    for(const l of lojas){
      const uu=await g('https://api.mercadolibre.com/users/'+l.uid,l.access_token); const m=(uu&&!uu.ERR)?(uu.seller_reputation||{}):{}; const me=m.metrics||{};
      const lvl=m.level_id||null; const cr=me.claims?.rate??null; const dl=me.delayed_handling_time?.value??null;
      if(lvl==='1_red'||lvl==='2_orange') alertas.push({sev:'alto',cat:'reputacao',titulo:`${l.loja}: reputação ${String(lvl).replace(/_/g,' ')}`,detalhe:'Proteger o Buy Box: atacar atrasos e reclamações.',aba:'inteligencia'});
      if(cr!=null&&Number(cr)>0.03) alertas.push({sev:'alto',cat:'reputacao',titulo:`${l.loja}: reclamações ${(Number(cr)*100).toFixed(1)}%`,detalhe:'Acima de 3%. Ver causas em Reclamações 60d.',aba:'inteligencia'});
      if(dl!=null&&Number(dl)>20) alertas.push({sev:'medio',cat:'logistica',titulo:`${l.loja}: ${Number(dl)} envios atrasados`,detalhe:'Prazo de manuseio alto derruba reputação.',aba:'logistica'});
      const q=await g(`https://api.mercadolibre.com/questions/search?seller_id=${l.uid}&status=UNANSWERED&api_version=4&limit=1`,l.access_token);
      const nq=(q&&!q.ERR)?(q.total||0):0; if(nq>0) alertas.push({sev:'medio',cat:'sac',titulo:`${l.loja}: ${nq} perguntas sem resposta`,detalhe:'A maioria é sobre medida — responder em Pedidos & SAC.',aba:'sac',n:nq});
    }
    // perdendo buy box
    const pb=(await c.queryObject`SELECT count(*)::int n FROM anuncio_proprio WHERE plataforma='ML' AND ptw_status='listed' AND ptw_ganhando=false`).rows[0] as any;
    if(pb?.n>0) alertas.push({sev:'alto',cat:'concorrencia',titulo:`${pb.n} anúncios perdendo o Buy Box`,detalhe:'Rival mais barato no catálogo. Repricing em Precificação.',aba:'inteligencia',n:pb.n});
    // prejuizo A/B
    const pj=(await c.queryObject`SELECT count(DISTINCT a.referencia)::int n FROM anuncio_proprio a JOIN v_vendas_ref v ON v.referencia=a.referencia WHERE a.margem_real IS NOT NULL AND a.margem_real<0 AND v.classe_abc IN ('A','B')`).rows[0] as any;
    if(pj?.n>0) alertas.push({sev:'alto',cat:'margem',titulo:`${pj.n} SKUs A/B no prejuízo`,detalhe:'Margem real negativa em itens que vendem. Corrigir preço.',aba:'precificacao',n:pj.n});
    // RUPTURA: previsao x estoque (acelerando e com pouca cobertura)
    const ruptura=(await c.queryObject`
      WITH vel AS (SELECT referencia, (qtd/GREATEST((ultima::date-primeira::date),30.0)) vpd, classe_abc FROM v_vendas_ref WHERE qtd>0),
      acc AS (SELECT ai.referencia r, COALESCE(sum(ai.amount) FILTER (WHERE ap.payment_date>=now()-interval '7 days'),0) u7, COALESCE(sum(ai.amount) FILTER (WHERE ap.payment_date>=now()-interval '14 days' AND ap.payment_date<now()-interval '7 days'),0) u7a FROM anymarket_pedido ap JOIN anymarket_pedido_item ai ON ai.pedido_id=ap.id WHERE ap.payment_date>=now()-interval '14 days' GROUP BY 1),
      est AS (SELECT referencia, max(estoque_cd) estoque, max(left(descrprod,46)) titulo FROM precificacao_produto GROUP BY referencia)
      SELECT vel.referencia, COALESCE(e.titulo,vel.referencia) titulo, vel.classe_abc classe, round(vel.vpd::numeric,1)::float vpd, COALESCE(e.estoque,0)::float estoque,
        CASE WHEN vel.vpd>0 THEN round((COALESCE(e.estoque,0)/vel.vpd)::numeric,0)::int ELSE NULL END dias_cob, (acc.u7-acc.u7a)::int acel
      FROM vel JOIN acc ON acc.r=vel.referencia LEFT JOIN est e ON e.referencia=vel.referencia
      WHERE vel.vpd>0 AND (acc.u7-acc.u7a)>0 AND (COALESCE(e.estoque,0)/vel.vpd)<15
      ORDER BY (acc.u7-acc.u7a) DESC, dias_cob ASC NULLS FIRST LIMIT 15`).rows;
    if(ruptura.length>0) alertas.push({sev:'alto',cat:'estoque',titulo:`${ruptura.length} SKUs acelerando com estoque curto`,detalhe:'Vão vender mais do que o estoque cobre. Repor / mandar pro Full.',aba:'logistica',n:ruptura.length});
    const ordem:any={alto:0,medio:1,baixo:2};
    alertas.sort((a,b)=>(ordem[a.sev]??9)-(ordem[b.sev]??9));
    return J({gerado_em:new Date().toISOString(), alertas, ruptura});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
