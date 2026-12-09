// hub-precos v3: margem REAL por canal, tudo em SQL. ML=fee real (v_taxa_real_ml)+frete se>=79; Shopee=taxa_shopee(20%+fixa/faixa); TikTok=regra 10/6%+PTE (tiktok_produto). Imposto/embalagem por loja (precificacao_config). Auth x-hub-key.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
// CTE base: une vw_precificacao (ML+Shopee) + tiktok_produto, com imposto/embalagem por loja e taxas reais por canal
const BASE=`WITH cf AS (SELECT loja, max(imposto_pct)::float imp, max(embalagem)::float emb FROM precificacao_config GROUP BY loja),
 src AS (
   SELECT v.loja,v.plataforma,v.referencia,v.listing_id,v.titulo,v.preco_atual::float p,v.custo::float custo,COALESCE(v.frete,0)::float frete,v.conco1::float conco1
   FROM vw_precificacao v WHERE v.preco_atual>0 AND v.custo IS NOT NULL AND lower(v.titulo) NOT LIKE 'kit %' AND v.referencia !~* 'k[0-9]'
   UNION ALL
   SELECT tp.loja,'TikTok',tp.referencia,tp.product_id,tp.title,tp.preco::float,tp.custo::float,0,NULL::float
   FROM tiktok_produto tp WHERE tp.status='ACTIVATE' AND tp.preco>0 AND tp.custo IS NOT NULL
 ),
 j AS (
   SELECT s.*, COALESCE(cf.imp,0.08) imp, COALESCE(cf.emb,3) emb, tr.fee_pct::float ml_fee, ts.comissao_pct::float sh_pct, ts.taxa_fixa::float sh_fix
   FROM src s LEFT JOIN cf ON cf.loja=s.loja
   LEFT JOIN v_taxa_real_ml tr ON s.plataforma='ML' AND tr.referencia=s.referencia AND tr.loja=s.loja
   LEFT JOIN taxa_shopee ts ON s.plataforma='Shopee' AND s.p>=ts.valor_min AND s.p<=ts.valor_max
 ),
 calc AS (
   SELECT *,
     CASE WHEN plataforma='ML' THEN imp + COALESCE(ml_fee,0.13)
          WHEN plataforma='Shopee' THEN imp + COALESCE(sh_pct,20)/100
          WHEN plataforma='TikTok' THEN imp + (CASE WHEN p<50 THEN 0.10 ELSE 0.06 END) + 0.06
          ELSE imp+0.14 END AS feepct,
     CASE WHEN plataforma='ML' THEN custo+emb+(CASE WHEN p>=79 THEN frete ELSE 0 END)
          WHEN plataforma='Shopee' THEN custo+emb+COALESCE(sh_fix,4)
          WHEN plataforma='TikTok' THEN custo+emb+(CASE WHEN p<50 THEN 4 ELSE 6 END)
          ELSE custo+emb END AS feefix,
     (ml_fee IS NOT NULL) ml_real
   FROM j
 ),
 m AS (SELECT *, (1 - feepct - feefix/p) AS margem FROM calc)`;
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const url=new URL(req.url); const r=url.searchParams.get('r')||'';
  const key=req.headers.get('x-hub-key')||'';
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||key!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    if(r!=='precificacao') return J({error:'rota'},404);
    const loja=url.searchParams.get('loja')||'todas'; const sit=url.searchParams.get('sit')||'prejuizo'; const q=url.searchParams.get('q')||'';
    const canal=url.searchParams.get('canal')||'todos';
    const offset=Math.max(0,Number(url.searchParams.get('offset')||'0')); const limit=Math.min(Number(url.searchParams.get('limit')||'30'),60);
    const resumo=(await c.queryObject(BASE+`
      SELECT count(*) FILTER (WHERE margem<0)::int prejuizo, count(*) FILTER (WHERE margem>=0 AND margem<0.10)::int fina,
             count(*) FILTER (WHERE margem>=0.10)::int saudavel, round((avg(margem)*100)::numeric,1)::float margem_media,
             count(*) FILTER (WHERE plataforma='ML')::int ml, count(*) FILTER (WHERE plataforma='Shopee')::int shopee, count(*) FILTER (WHERE plataforma='TikTok')::int tiktok
      FROM m`)).rows[0];
    const args:any[]=[]; let pi=1; let cond='1=1';
    if(loja!=='todas'){ cond+=` AND loja=$${pi++}`; args.push(loja); }
    if(canal!=='todos'){ cond+=` AND plataforma=$${pi++}`; args.push(canal); }
    if(q){ cond+=` AND (titulo ILIKE $${pi} OR referencia ILIKE $${pi})`; args.push('%'+q+'%'); pi++; }
    if(sit==='prejuizo') cond+=' AND margem<0'; else if(sit==='fina') cond+=' AND margem>=0 AND margem<0.10'; else if(sit==='saudavel') cond+=' AND margem>=0.10';
    const ordem = sit==='saudavel' ? 'DESC' : 'ASC';
    const totalRow=(await c.queryObject({text:BASE+` SELECT count(*)::int n FROM m WHERE ${cond}`,args})).rows[0] as any;
    const rows=(await c.queryObject({text:BASE+`
      SELECT loja,plataforma,referencia,listing_id,titulo,p preco_atual,custo,conco1,
        round((margem*100)::numeric,1)::float margem_pct,
        round((feefix/NULLIF(1-feepct,0))::numeric,2)::float breakeven,
        round((feefix/NULLIF(1-feepct-0.20,0))::numeric,2)::float alvo20,
        feepct, ml_real
      FROM m WHERE ${cond} ORDER BY margem ${ordem} NULLS LAST LIMIT ${limit} OFFSET ${offset}`,args})).rows as any[];
    const itens=rows.map((x:any)=>({...x, fonte: x.plataforma==='ML'?(x.ml_real?'ML (taxa real)':'ML (estimado 13%)'):x.plataforma==='Shopee'?'Shopee (taxa real)':x.plataforma==='TikTok'?'TikTok (regra)':'estimado'}));
    return J({resumo, loja, sit, canal, total:totalRow.n, offset, limit, itens});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
