// hub-intel: Inteligencia. ?r=panorama (crescimento+vendas/dia+squad+ABC+reputacao+concorrencia+previsao) | ?r=inteligencia (reclamacoes 60d, lento). Auth x-hub-key.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
async function g(url:string,tok:string){try{const r=await fetch(url,{headers:{'Authorization':'Bearer '+tok}});return r.ok?await r.json():{ERR:r.status};}catch(e){return{ERR:String(e).slice(0,30)};}}
function bucket(m:string){m=(m||'').toLowerCase();
  if(m.includes('não recebi')||m.includes('nao recebi')||m.includes('não chegou')||m.includes('não enviado')) return 'Entrega (não recebido)';
  if(m.includes('danificad')||m.includes('quebrad')||m.includes('avaria')) return 'Avaria no transporte';
  if(m.includes('defeito')||m.includes('não funciona')||m.includes('qualidade')) return 'Qualidade / defeito';
  if(m.includes('diferente')||m.includes('não é')||m.includes('nao é')||m.includes('outro tipo')||m.includes('descumpre')||m.includes('características')) return 'Diferente do anúncio';
  if(m.includes('não serviu')||m.includes('arrepend')||m.includes('não quero')||m.includes('nao quero')||m.includes('chegou bem')||m.includes('boas condições')) return 'Expectativa / arrependimento';
  return 'Outros';
}
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const url=new URL(req.url); const r=url.searchParams.get('r')||'inteligencia';
  const key=req.headers.get('x-hub-key')||'';
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||key!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    const lojas=(await c.queryObject`SELECT loja, ml_user_id::text uid, access_token FROM ml_conta_token ORDER BY loja`).rows as any[];
    if(r==='panorama'){
      const relrow=(await c.queryObject`SELECT dia,gerado_em,metricas FROM squad_relatorio ORDER BY gerado_em DESC LIMIT 1`).rows[0] as any;
      const met=relrow?.metricas||{};
      const ag=(await c.queryObject`SELECT agente, count(*)::int total, count(*) FILTER (WHERE status='pendente')::int pendentes, count(*) FILTER (WHERE status IN ('aprovada','executada'))::int aceitas, count(*) FILTER (WHERE status='dispensada')::int dispensadas, round(COALESCE(sum(impacto_rs) FILTER (WHERE status='pendente'),0)::numeric,0)::float impacto FROM squad_acao GROUP BY agente ORDER BY impacto DESC`).rows;
      const recq=(await c.queryObject`SELECT id::text, agente, tipo, conta, left(COALESCE(titulo,referencia,''),48) titulo, impacto_rs::float impacto_rs, risco, status, criado_em FROM squad_acao ORDER BY criado_em DESC LIMIT 12`).rows;
      const tot=(await c.queryObject`SELECT count(*) FILTER (WHERE status='pendente')::int pend, round(COALESCE(sum(impacto_rs) FILTER (WHERE status='pendente'),0)::numeric,0)::float impacto, count(*)::int total FROM squad_acao`).rows[0];
      const top=(await c.queryObject`SELECT id::text, agente, tipo, conta, left(COALESCE(titulo,referencia,''),48) titulo, impacto_rs::float impacto_rs, acao_sugerida FROM squad_acao WHERE status='pendente' ORDER BY impacto_rs DESC NULLS LAST LIMIT 8`).rows;
      const abc=(await c.queryObject`SELECT classe_abc classe, count(*)::int n, COALESCE(sum(receita),0)::float receita FROM v_vendas_ref GROUP BY classe_abc ORDER BY classe_abc`).rows;
      // CONCORRENCIA (vw_precificacao conco1-3)
      const ccr=(await c.queryObject`SELECT count(*)::int com_conco, count(*) FILTER (WHERE p>mc)::int mais_caro, count(*) FILTER (WHERE p<=mc)::int ok FROM (SELECT preco_atual::float p, LEAST(COALESCE(conco1,1e9),COALESCE(conco2,1e9),COALESCE(conco3,1e9)) mc FROM vw_precificacao WHERE COALESCE(conco1,conco2,conco3) IS NOT NULL AND preco_atual>0) q`).rows[0];
      const ccl=(await c.queryObject`SELECT vp.referencia, left(vp.titulo,44) titulo, COALESCE(vr.classe_abc,'-') classe, vp.preco_atual::float p, LEAST(COALESCE(vp.conco1,1e9),COALESCE(vp.conco2,1e9),COALESCE(vp.conco3,1e9))::float mc, round((vp.preco_atual-LEAST(COALESCE(vp.conco1,1e9),COALESCE(vp.conco2,1e9),COALESCE(vp.conco3,1e9)))::numeric,2)::float gap FROM vw_precificacao vp LEFT JOIN v_vendas_ref vr ON vr.referencia=vp.referencia WHERE COALESCE(vp.conco1,vp.conco2,vp.conco3) IS NOT NULL AND vp.preco_atual>LEAST(COALESCE(vp.conco1,1e9),COALESCE(vp.conco2,1e9),COALESCE(vp.conco3,1e9)) ORDER BY gap DESC LIMIT 8`).rows;
      // PREVISAO (giro de v_vendas_ref + aceleracao dos pedidos)
      const pvt=(await c.queryObject`SELECT round(sum(qtd/GREATEST((ultima::date-primeira::date),30)*30)::numeric,0)::float total FROM v_vendas_ref WHERE qtd>0`).rows[0];
      const pvtop=(await c.queryObject`SELECT vr.referencia, round((vr.qtd/GREATEST((vr.ultima::date-vr.primeira::date),30)*30)::numeric,0)::float proj, COALESCE(a.title,vr.referencia) titulo, vr.classe_abc classe FROM v_vendas_ref vr LEFT JOIN LATERAL(SELECT title FROM anymarket_sku s WHERE s.referencia=vr.referencia LIMIT 1) a ON true WHERE vr.qtd>0 ORDER BY proj DESC LIMIT 8`).rows;
      const mv=(await c.queryObject`WITH m AS (SELECT ai.referencia r, max(left(ai.titulo,40)) t, COALESCE(sum(ai.amount) FILTER (WHERE ap.payment_date>=now()-interval '7 days'),0) u, COALESCE(sum(ai.amount) FILTER (WHERE ap.payment_date>=now()-interval '14 days' AND ap.payment_date<now()-interval '7 days'),0) ua FROM anymarket_pedido ap JOIN anymarket_pedido_item ai ON ai.pedido_id=ap.id WHERE ap.payment_date>=now()-interval '14 days' GROUP BY 1) SELECT r,t,(u-ua)::int d, u::int atual FROM m WHERE (u-ua)<>0 ORDER BY (u-ua) DESC LIMIT 5`).rows;
      const mvd=(await c.queryObject`WITH m AS (SELECT ai.referencia r, max(left(ai.titulo,40)) t, COALESCE(sum(ai.amount) FILTER (WHERE ap.payment_date>=now()-interval '7 days'),0) u, COALESCE(sum(ai.amount) FILTER (WHERE ap.payment_date>=now()-interval '14 days' AND ap.payment_date<now()-interval '7 days'),0) ua FROM anymarket_pedido ap JOIN anymarket_pedido_item ai ON ai.pedido_id=ap.id WHERE ap.payment_date>=now()-interval '14 days' GROUP BY 1) SELECT r,t,(u-ua)::int d, u::int atual FROM m WHERE (u-ua)<>0 ORDER BY (u-ua) ASC LIMIT 5`).rows;
      const reput:any[]=[];
      for(const l of lojas){ const u=await g('https://api.mercadolibre.com/users/'+l.uid,l.access_token); const m=(u&&!u.ERR)?(u.seller_reputation||{}):{}; const me=m.metrics||{}; reput.push({loja:l.loja, level:m.level_id||null, claims_rate:me.claims?.rate??null, delayed_val:me.delayed_handling_time?.value??null, cancel_rate:me.cancellations?.rate??null, vendas:me.sales?.completed??null}); }
      return J({gerado_em:relrow?.gerado_em||null, desempenho:{wow:met.wow||[], dias:met.dias||[]}, squad:{agentes:ag, recentes:recq, total:tot, prioritarias:top}, abc, reputacao:reput, concorrencia:{resumo:ccr, lista:ccl}, previsao:{total_30d:pvt?.total, top:pvtop, acelerando:mv, desacelerando:mvd}});
    }
    const CUT=new Date(Date.now()-60*864e5).toISOString().slice(0,10);
    const contas:any[]=[];
    for(const l of lojas){ const tok=l.access_token;
      const u=await g('https://api.mercadolibre.com/users/'+l.uid,tok); const m=(u&&!u.ERR)?(u.seller_reputation||{}):{}; const met=m.metrics||{};
      const reput={level:m.level_id||null, claims_rate:met.claims?.rate??null, delayed_val:met.delayed_handling_time?.value??null, cancel_rate:met.cancellations?.rate??null, vendas:met.sales?.completed??null};
      const seen:Record<string,any>={};
      for(const f of ['status=opened','stage=claim','stage=dispute','type=mediations','type=returns','type=cancel_purchase']){
        for(const off of [0,50,100]){ const d=await g('https://api.mercadolibre.com/post-purchase/v1/claims/search?'+f+'&limit=50&offset='+off,tok); if(d.ERR){break;} const data=d.data||[]; for(const cl of data){ if(cl.resource==='order') seen[cl.id]=cl; } if(data.length<50) break; } }
      const recent=Object.values(seen).filter((x:any)=>String(x.date_created).slice(0,10)>=CUT).slice(0,150) as any[];
      const rcache:Record<string,string>={};
      async function reason(rid:string){ if(rcache[rid]!=null) return rcache[rid]; const d=await g('https://api.mercadolibre.com/post-purchase/v1/claims/reasons/'+rid,tok); const t=(d&&!d.ERR)?(d.detail||d.name||rid):rid; rcache[rid]=t; return t; }
      for(const cl of recent){ cl._motivo=await reason(cl.reason_id); }
      await Promise.all(recent.map(async(cl:any)=>{ const o=await g('https://api.mercadolibre.com/orders/'+cl.resource_id,tok); let t='?'; if(o&&!o.ERR){ const its=o.order_items||[]; if(its[0]) t=(its[0].item||{}).title||'?'; } cl._produto=t; }));
      const porCausa:Record<string,number>={}; const porProd:Record<string,number>={}; let abertas=0;
      for(const cl of recent){ const b=bucket(cl._motivo); porCausa[b]=(porCausa[b]||0)+1; porProd[cl._produto]=(porProd[cl._produto]||0)+1; if(cl.status==='opened') abertas++; }
      const causas=Object.entries(porCausa).map(([k,v])=>({causa:k,n:v})).sort((a,b)=>b.n-a.n);
      const produtos=Object.entries(porProd).map(([k,v])=>({produto:k,n:v})).sort((a,b)=>b.n-a.n).slice(0,8);
      contas.push({loja:l.loja, reputacao:reput, total_60d:recent.length, abertas, causas, produtos});
    }
    return J({desde:CUT, contas});
  }catch(e){ return J({error:String(e).slice(0,300)},500); } finally{ await c.end(); }
});
