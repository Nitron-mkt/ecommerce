// hub-log: Full & Logistica - cobertura de estoque (ruptura x excesso) por SKU. Auth x-hub-key.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
const BASE=`WITH v AS (
  SELECT pp.referencia, pp.descrprod, pp.linha, pp.estoque_cd::float est, COALESCE(pp.custo_final,pp.custo_best,pp.custo155,0)::float custo,
    vr.qtd::float qtd, vr.pedidos::int pedidos, GREATEST((vr.ultima::date - vr.primeira::date),1) dias
  FROM precificacao_produto pp JOIN v_vendas_ref vr ON vr.referencia=pp.referencia
  WHERE pp.estoque_cd IS NOT NULL AND lower(pp.descrprod) NOT LIKE 'kit %'
),
 c AS (SELECT *, qtd/GREATEST(dias,30) vel_dia FROM v),
 s AS (SELECT *, CASE WHEN vel_dia>0 THEN est/vel_dia ELSE NULL END cobertura,
   CASE WHEN est<=0 THEN 'ruptura' WHEN vel_dia<=0 THEN 'excesso'
        WHEN est<=vel_dia*7 THEN 'ruptura' WHEN est<=vel_dia*21 THEN 'baixo'
        WHEN est<=vel_dia*90 THEN 'ok' ELSE 'excesso' END sit,
   (est*COALESCE(custo,0)) capital FROM c)`;
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const url=new URL(req.url); const r=url.searchParams.get('r')||'';
  const key=req.headers.get('x-hub-key')||'';
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||key!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    if(r!=='logistica') return J({error:'rota'},404);
    const sit=url.searchParams.get('sit')||'ruptura'; const q=url.searchParams.get('q')||'';
    const offset=Math.max(0,Number(url.searchParams.get('offset')||'0')); const limit=Math.min(Number(url.searchParams.get('limit')||'30'),60);
    const resumo=(await c.queryObject(BASE+`
      SELECT count(*) FILTER (WHERE sit='ruptura')::int ruptura, count(*) FILTER (WHERE sit='baixo')::int baixo,
             count(*) FILTER (WHERE sit='ok')::int ok, count(*) FILTER (WHERE sit='excesso')::int excesso,
             round(sum(capital) FILTER (WHERE sit='excesso')::numeric,0)::float capital_parado
      FROM s`)).rows[0];
    const args:any[]=[]; let pi=1; let cond=`sit=$${pi++}`; args.push(sit);
    if(q){ cond+=` AND (descrprod ILIKE $${pi} OR referencia ILIKE $${pi})`; args.push('%'+q+'%'); pi++; }
    const ordem = sit==='excesso' ? 'capital DESC' : (sit==='ok'?'cobertura ASC':'cobertura ASC NULLS FIRST');
    const totalRow=(await c.queryObject({text:BASE+` SELECT count(*)::int n FROM s WHERE ${cond}`,args})).rows[0] as any;
    const rows=(await c.queryObject({text:BASE+`
      SELECT referencia, descrprod, linha, round(est::numeric,0)::float estoque, round(vel_dia::numeric,2)::float vel_dia,
        round(cobertura::numeric,0)::float cobertura_dias, round(capital::numeric,0)::float capital, pedidos,
        CASE WHEN sit IN ('ruptura','baixo') THEN GREATEST(round((vel_dia*60 - est)::numeric,0),0)::float ELSE 0 END repor
      FROM s WHERE ${cond} ORDER BY ${ordem} LIMIT ${limit} OFFSET ${offset}`,args})).rows as any[];
    return J({resumo, sit, total:totalRow.n, offset, limit, itens:rows});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
