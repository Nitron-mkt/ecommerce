// hub-vendas: SO LEITURA. Vendas por periodo para a Visao geral da cabine (filtro de datas).
// ?de=YYYY-MM-DD&ate=YYYY-MM-DD (datas no fuso de Sao Paulo, ambas inclusivas). Sem datas = toda a base.
// Devolve: kpis do periodo + do periodo anterior de mesmo tamanho, por canal, por empresa, serie diaria, curva ABC e top produtos.
// Fonte: anymarket_pedido + anymarket_pedido_item (mesma regra da v_vendas_ref: ignora cancelados; receita = total do item, ou gross).
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
const okD=(s:string|null)=>!!s&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s));

Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||req.headers.get('x-hub-key')!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    let de=u.searchParams.get('de'), ate=u.searchParams.get('ate');
    const base=(await c.queryObject`SELECT min(d)::text de, max(d)::text ate FROM (SELECT (COALESCE(payment_date,created_at) AT TIME ZONE 'America/Sao_Paulo')::date d FROM anymarket_pedido WHERE status NOT IN ('CANCELED','CANCELLED')) x`).rows[0] as any;
    if(!okD(de)) de=base.de; if(!okD(ate)) ate=base.ate;
    if(de!>ate!) [de,ate]=[ate,de];
    const dias=Math.round((Date.parse(ate!)-Date.parse(de!))/864e5)+1;
    const pAte=new Date(Date.parse(de!)-864e5).toISOString().slice(0,10);
    const pDe=new Date(Date.parse(de!)-dias*864e5).toISOString().slice(0,10);
    const CTE=`WITH it AS (SELECT p.id pid, p.marketplace mk, p.empresa emp, (COALESCE(p.payment_date,p.created_at) AT TIME ZONE 'America/Sao_Paulo')::date dia,
        i.referencia ref, COALESCE(i.amount,0) q, COALESCE(i.total,i.gross,0) rec
      FROM anymarket_pedido p JOIN anymarket_pedido_item i ON i.pedido_id=p.id
      WHERE p.status NOT IN ('CANCELED','CANCELLED') AND (COALESCE(p.payment_date,p.created_at) AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN $1::date AND $2::date)`;
    const kpi=async(a:string,b:string)=>(await c.queryObject({text:`${CTE} SELECT COALESCE(sum(rec),0)::float receita, count(DISTINCT pid)::int pedidos, COALESCE(sum(q),0)::float qtd FROM it`,args:[a,b]})).rows[0];
    const atual=await kpi(de!,ate!); const anterior=await kpi(pDe,pAte);
    const canal=(await c.queryObject({text:`${CTE} SELECT mk, COALESCE(sum(q),0)::float qtd, COALESCE(sum(rec),0)::float receita, count(DISTINCT pid)::int pedidos FROM it GROUP BY mk ORDER BY receita DESC`,args:[de,ate]})).rows;
    const empresa=(await c.queryObject({text:`${CTE} SELECT emp, COALESCE(sum(q),0)::float qtd, COALESCE(sum(rec),0)::float receita, count(DISTINCT pid)::int pedidos FROM it GROUP BY emp ORDER BY receita DESC`,args:[de,ate]})).rows;
    const serie=(await c.queryObject({text:`${CTE} SELECT dia::text dia, COALESCE(sum(rec),0)::float receita, count(DISTINCT pid)::int pedidos FROM it GROUP BY dia ORDER BY dia`,args:[de,ate]})).rows;
    const abc=(await c.queryObject({text:`${CTE}, r AS (SELECT ref, sum(rec) rec FROM it WHERE ref IS NOT NULL GROUP BY ref),
        k AS (SELECT ref, rec, 100.0*sum(rec) OVER (ORDER BY rec DESC, ref)/NULLIF(sum(rec) OVER (),0) cum FROM r)
      SELECT CASE WHEN cum<=80 THEN 'A' WHEN cum<=95 THEN 'B' ELSE 'C' END classe, count(*)::int n, COALESCE(sum(rec),0)::float receita FROM k GROUP BY 1 ORDER BY 1`,args:[de,ate]})).rows;
    const top=(await c.queryObject({text:`${CTE} SELECT it.ref referencia, sum(rec)::float receita, count(DISTINCT pid)::int pedidos, sum(q)::float qtd,
        COALESCE((SELECT title FROM anymarket_sku s WHERE s.referencia=it.ref LIMIT 1),'') titulo
      FROM it WHERE ref IS NOT NULL GROUP BY it.ref ORDER BY receita DESC LIMIT 10`,args:[de,ate]})).rows;
    return J({de, ate, dias, base, anterior:{de:pDe, ate:pAte, ...anterior}, atual, canal, empresa, serie, abc, top});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
