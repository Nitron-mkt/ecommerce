// hub-fin: Financeiro. Resultado REAL por canal e loja (margem de contribuicao).
// Receita=soma item.total; Taxa=regra do canal (Shopee 20%+fixa faixa, ML 13%, TikTok 10%+PTE6%);
// Custo=amount*custo_final (precificacao_produto, cobertura ~100%); Imposto=regime da loja (Nitron 27,25% / Mundo UD 8%).
// Margem contrib = receita - taxa - custo - imposto. Frete informado a parte. ?r=fin&mes=atual|anterior. Auth x-hub-key. READ-ONLY.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
// clausula de taxa por canal (SQL)
const TAXA=`CASE ap.marketplace
  WHEN 'SHOPEE' THEN ai.total*0.20 + (CASE WHEN ai.total<80 THEN 4 WHEN ai.total<100 THEN 16 WHEN ai.total<200 THEN 20 ELSE 26 END)
  WHEN 'MERCADO_LIVRE' THEN ai.total*0.13
  WHEN 'TIKTOK_SHOP' THEN ai.total*0.16
  ELSE ai.total*0.15 END`;
const IMP=`CASE ap.empresa WHEN 'Nitron' THEN 0.2725 ELSE 0.08 END`;
const CUSTO=`COALESCE(ai.amount*pp.custo_final,0)`;
const FROMW=`FROM anymarket_pedido ap JOIN anymarket_pedido_item ai ON ai.pedido_id=ap.id LEFT JOIN precificacao_produto pp ON pp.referencia=ai.referencia WHERE ap.payment_date>=$1 AND ap.payment_date<$2`;
function cols(){ return `round(sum(ai.total)::numeric,0)::float receita, round(sum(${TAXA})::numeric,0)::float taxa, round(sum(${CUSTO})::numeric,0)::float custo, round(sum(ai.total*(${IMP}))::numeric,0)::float imposto, round(sum(ai.total - (${TAXA}) - (${CUSTO}) - ai.total*(${IMP}))::numeric,0)::float margem, count(DISTINCT ap.id)::int pedidos, count(*)::int itens, round((sum(ai.total) FILTER (WHERE pp.custo_final>0)/NULLIF(sum(ai.total),0)*100)::numeric,0)::float cob_custo`; }
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const mes=u.searchParams.get('mes')||'atual';
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||req.headers.get('x-hub-key')!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    // janela
    const ini = mes==='anterior' ? `date_trunc('month',now())-interval '1 month'` : `date_trunc('month',now())`;
    const fim = mes==='anterior' ? `date_trunc('month',now())` : `now()+interval '1 day'`;
    const args=[]; // usamos SQL puro nas datas
    const W=FROMW.replace('$1',ini).replace('$2',fim);
    const tot=(await c.queryObject(`SELECT ${cols()} ${W}`)).rows[0];
    const canal=(await c.queryObject(`SELECT ap.marketplace mk, ${cols()} ${W} GROUP BY 1 ORDER BY receita DESC`)).rows;
    const loja=(await c.queryObject(`SELECT ap.empresa loja, ${cols()} ${W} GROUP BY 1 ORDER BY receita DESC`)).rows;
    const frete=(await c.queryObject(`SELECT round(COALESCE(sum(freight),0)::numeric,0)::float frete, round(COALESCE(sum(discount),0)::numeric,0)::float desconto FROM anymarket_pedido ap WHERE ap.payment_date>=${ini} AND ap.payment_date<${fim}`)).rows[0];
    // comparativo: mes anterior (sempre, p/ delta) - margem e receita
    const prev=(await c.queryObject(`SELECT round(sum(ai.total)::numeric,0)::float receita, round(sum(ai.total - (${TAXA}) - (${CUSTO}) - ai.total*(${IMP}))::numeric,0)::float margem FROM anymarket_pedido ap JOIN anymarket_pedido_item ai ON ai.pedido_id=ap.id LEFT JOIN precificacao_produto pp ON pp.referencia=ai.referencia WHERE ap.payment_date>=date_trunc('month',now())-interval '1 month' AND ap.payment_date<date_trunc('month',now())`)).rows[0];
    // piores SKUs por margem (prejuizo) no periodo
    const piores=(await c.queryObject(`SELECT ai.referencia, max(left(COALESCE(pp.descrprod,ai.titulo),46)) titulo, round(sum(ai.total)::numeric,0)::float receita, round(sum(ai.total - (${TAXA}) - (${CUSTO}) - ai.total*(${IMP}))::numeric,0)::float margem, sum(ai.amount)::int un ${W} GROUP BY ai.referencia HAVING sum(ai.total)>0 ORDER BY margem ASC LIMIT 10`)).rows;
    const now=new Date(); const dia=now.getUTCDate(); const diasMes=new Date(now.getUTCFullYear(),now.getUTCMonth()+1,0).getUTCDate();
    return J({mes, periodo: mes==='anterior'?'Mes anterior (fechado)':'Mes corrente (parcial)', dia, dias_mes:diasMes, total:tot, canais:canal, lojas:loja, frete:frete?.frete||0, desconto:frete?.desconto||0, comparativo_mes_anterior:prev, piores_margem:piores});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
