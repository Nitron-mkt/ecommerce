// hub-vendas: SO LEITURA. Numeros por periodo e marketplace para o filtro global da cabine.
// Parametros comuns: de=YYYY-MM-DD&ate=YYYY-MM-DD (fuso de Sao Paulo, inclusivas; sem datas = toda a base) e mk=todos|ML|Shopee|TikTok.
// ?r=vendas (padrao) -> Visao geral | ?r=fin -> Financeiro (margem de contribuicao, mesma regra do hub-fin) | ?r=log -> Logistica (cobertura pelo ritmo do periodo)
// ?r=intel -> Inteligencia: crescimento por canal (periodo x anterior), unidades por dia e canal, curva ABC, acelerando/desacelerando e demanda projetada
// Devolve: kpis do periodo + do periodo anterior de mesmo tamanho, por canal, por empresa, serie diaria, curva ABC e top produtos.
// Fonte: anymarket_pedido + anymarket_pedido_item (mesma regra da v_vendas_ref: ignora cancelados; receita = total do item, ou gross).
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
const okD=(s:string|null)=>!!s&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s));
const MKS:Record<string,string>={ML:'MERCADO_LIVRE',Shopee:'SHOPEE',TikTok:'TIKTOK_SHOP'};
// regras do Financeiro (copiadas do hub-fin): taxa por canal, imposto pelo regime da loja, custo = custo_final
const TAXA=`CASE p.marketplace
  WHEN 'SHOPEE' THEN i.total*0.20 + (CASE WHEN i.total<80 THEN 4 WHEN i.total<100 THEN 16 WHEN i.total<200 THEN 20 ELSE 26 END)
  WHEN 'MERCADO_LIVRE' THEN i.total*0.13
  WHEN 'TIKTOK_SHOP' THEN i.total*0.16
  ELSE i.total*0.15 END`;
const IMP=`CASE p.empresa WHEN 'Nitron' THEN 0.2725 ELSE 0.08 END`;
const CUSTO=`COALESCE(i.amount*pp.custo_final,0)`;
const FINCOLS=`round(sum(i.total)::numeric,0)::float receita, round(sum(${TAXA})::numeric,0)::float taxa, round(sum(${CUSTO})::numeric,0)::float custo, round(sum(i.total*(${IMP}))::numeric,0)::float imposto, round(sum(i.total - (${TAXA}) - (${CUSTO}) - i.total*(${IMP}))::numeric,0)::float margem, count(DISTINCT p.id)::int pedidos, count(*)::int itens, round((sum(i.total) FILTER (WHERE pp.custo_final>0)/NULLIF(sum(i.total),0)*100)::numeric,0)::float cob_custo`;

Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||req.headers.get('x-hub-key')!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    const r=u.searchParams.get('r')||'vendas';
    const mkP=u.searchParams.get('mk')||'todos'; const mkCode=MKS[mkP]||null; // null = todos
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
      WHERE p.status NOT IN ('CANCELED','CANCELLED') AND (COALESCE(p.payment_date,p.created_at) AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN $1::date AND $2::date
        AND ($3::text IS NULL OR p.marketplace=$3::text))`;
    const DIA=`(COALESCE(p.payment_date,p.created_at) AT TIME ZONE 'America/Sao_Paulo')::date`;
    const W=`FROM anymarket_pedido p JOIN anymarket_pedido_item i ON i.pedido_id=p.id LEFT JOIN precificacao_produto pp ON pp.referencia=i.referencia
      WHERE p.status NOT IN ('CANCELED','CANCELLED') AND ${DIA} BETWEEN $1::date AND $2::date AND ($3::text IS NULL OR p.marketplace=$3::text)`;

    if(r==='fin'){
      const tot=(await c.queryObject({text:`SELECT ${FINCOLS} ${W}`,args:[de,ate,mkCode]})).rows[0];
      const canais=(await c.queryObject({text:`SELECT p.marketplace mk, ${FINCOLS} ${W} GROUP BY 1 ORDER BY receita DESC`,args:[de,ate,mkCode]})).rows;
      const lojas=(await c.queryObject({text:`SELECT p.empresa loja, ${FINCOLS} ${W} GROUP BY 1 ORDER BY receita DESC`,args:[de,ate,mkCode]})).rows;
      const frete=(await c.queryObject({text:`SELECT round(COALESCE(sum(freight),0)::numeric,0)::float frete, round(COALESCE(sum(discount),0)::numeric,0)::float desconto FROM anymarket_pedido p WHERE p.status NOT IN ('CANCELED','CANCELLED') AND ${DIA} BETWEEN $1::date AND $2::date AND ($3::text IS NULL OR p.marketplace=$3::text)`,args:[de,ate,mkCode]})).rows[0] as any;
      const prev=(await c.queryObject({text:`SELECT round(sum(i.total)::numeric,0)::float receita, round(sum(i.total - (${TAXA}) - (${CUSTO}) - i.total*(${IMP}))::numeric,0)::float margem ${W}`,args:[pDe,pAte,mkCode]})).rows[0];
      const piores=(await c.queryObject({text:`SELECT i.referencia, max(left(COALESCE(pp.descrprod,i.titulo),46)) titulo, round(sum(i.total)::numeric,0)::float receita, round(sum(i.total - (${TAXA}) - (${CUSTO}) - i.total*(${IMP}))::numeric,0)::float margem, sum(i.amount)::int un ${W} GROUP BY i.referencia HAVING sum(i.total)>0 ORDER BY margem ASC LIMIT 10`,args:[de,ate,mkCode]})).rows;
      return J({de, ate, dias, mk:mkP, base, total:tot, canais, lojas, frete:frete?.frete||0, desconto:frete?.desconto||0, anterior:{de:pDe, ate:pAte, ...(prev as any)}, piores_margem:piores});
    }

    if(r==='log'){
      // cobertura de estoque do CD pelo ritmo de vendas do periodo (e do canal escolhido). Mesma regra de faixas do hub-log.
      const sit=u.searchParams.get('sit')||'ruptura'; const q=u.searchParams.get('q')||'';
      const offset=Math.max(0,Number(u.searchParams.get('offset')||'0')); const limit=Math.min(Number(u.searchParams.get('limit')||'30'),60);
      const BASE=`WITH vv AS (SELECT i.referencia ref, sum(i.amount)::float qtd, count(DISTINCT p.id)::int pedidos ${W.replace('LEFT JOIN precificacao_produto pp ON pp.referencia=i.referencia','')} GROUP BY 1),
        v AS (SELECT pp.referencia, pp.descrprod, pp.linha, pp.estoque_cd::float est, COALESCE(pp.custo_final,pp.custo_best,pp.custo155,0)::float custo,
            COALESCE(vv.qtd,0) qtd, COALESCE(vv.pedidos,0) pedidos
          FROM precificacao_produto pp LEFT JOIN vv ON vv.ref=pp.referencia
          WHERE pp.estoque_cd IS NOT NULL AND lower(pp.descrprod) NOT LIKE 'kit %' AND (vv.ref IS NOT NULL OR EXISTS (SELECT 1 FROM anymarket_pedido_item i2 JOIN anymarket_pedido p2 ON p2.id=i2.pedido_id WHERE i2.referencia=pp.referencia AND p2.status NOT IN ('CANCELED','CANCELLED') AND ($3::text IS NULL OR p2.marketplace=$3::text)))),
        c AS (SELECT *, qtd/${dias}::float vel_dia FROM v),
        s AS (SELECT *, CASE WHEN vel_dia>0 THEN est/vel_dia ELSE NULL END cobertura,
          CASE WHEN est<=0 THEN 'ruptura' WHEN vel_dia<=0 THEN 'excesso' WHEN est<=vel_dia*7 THEN 'ruptura' WHEN est<=vel_dia*21 THEN 'baixo'
               WHEN est<=vel_dia*90 THEN 'ok' ELSE 'excesso' END sit, (est*COALESCE(custo,0)) capital FROM c)`;
      const resumo=(await c.queryObject({text:BASE+` SELECT count(*) FILTER (WHERE sit='ruptura')::int ruptura, count(*) FILTER (WHERE sit='baixo')::int baixo, count(*) FILTER (WHERE sit='ok')::int ok, count(*) FILTER (WHERE sit='excesso')::int excesso, round(sum(capital) FILTER (WHERE sit='excesso')::numeric,0)::float capital_parado FROM s`,args:[de,ate,mkCode]})).rows[0];
      const args:any[]=[de,ate,mkCode,sit]; let cond=`sit=$4`;
      if(q){ cond+=` AND (descrprod ILIKE $5 OR referencia ILIKE $5)`; args.push('%'+q+'%'); }
      const ordem = sit==='excesso' ? 'capital DESC' : (sit==='ok'?'cobertura ASC':'cobertura ASC NULLS FIRST');
      const totalRow=(await c.queryObject({text:BASE+` SELECT count(*)::int n FROM s WHERE ${cond}`,args})).rows[0] as any;
      const itens=(await c.queryObject({text:BASE+` SELECT referencia, descrprod, linha, round(est::numeric,0)::float estoque, round(vel_dia::numeric,2)::float vel_dia,
          round(cobertura::numeric,0)::float cobertura_dias, round(capital::numeric,0)::float capital, pedidos,
          CASE WHEN sit IN ('ruptura','baixo') THEN GREATEST(round((vel_dia*60 - est)::numeric,0),0)::float ELSE 0 END repor
        FROM s WHERE ${cond} ORDER BY ${ordem} LIMIT ${limit} OFFSET ${offset}`,args})).rows;
      return J({de, ate, dias, mk:mkP, resumo, sit, total:totalRow.n, offset, limit, itens});
    }
    if(r==='intel'){
      const CMP=`WITH x AS (SELECT p.marketplace mk, i.referencia ref, i.titulo tit, COALESCE(i.amount,0) q, COALESCE(i.total,i.gross,0) rec, ${DIA} dia
          FROM anymarket_pedido p JOIN anymarket_pedido_item i ON i.pedido_id=p.id
          WHERE p.status NOT IN ('CANCELED','CANCELLED') AND ${DIA} BETWEEN $4::date AND $2::date AND ($3::text IS NULL OR p.marketplace=$3::text))`;
      const A=[de,ate,mkCode,pDe,pAte];
      const cresc=(await c.queryObject({text:`${CMP} SELECT mk, COALESCE(sum(q) FILTER (WHERE dia>=$1::date),0)::float atual, COALESCE(sum(q) FILTER (WHERE dia<=$5::date),0)::float ant FROM x GROUP BY mk ORDER BY atual DESC`,args:A})).rows as any[];
      for(const w of cresc){ const a=Number(w.atual), b=Number(w.ant); w.var = b>=5 ? Math.round((a-b)/b*100) : null; }
      const diasRows=(await c.queryObject({text:`${CTE} SELECT dia::text dia, COALESCE(sum(q) FILTER (WHERE mk='MERCADO_LIVRE'),0)::float ml, COALESCE(sum(q) FILTER (WHERE mk='SHOPEE'),0)::float shopee, COALESCE(sum(q) FILTER (WHERE mk='TIKTOK_SHOP'),0)::float tiktok FROM it GROUP BY dia ORDER BY dia`,args:[de,ate,mkCode]})).rows;
      const abc=(await c.queryObject({text:`${CTE}, r AS (SELECT ref, sum(rec) rec FROM it WHERE ref IS NOT NULL GROUP BY ref),
          k AS (SELECT ref, rec, 100.0*sum(rec) OVER (ORDER BY rec DESC, ref)/NULLIF(sum(rec) OVER (),0) cum FROM r)
        SELECT CASE WHEN cum<=80 THEN 'A' WHEN cum<=95 THEN 'B' ELSE 'C' END classe, count(*)::int n, COALESCE(sum(rec),0)::float receita FROM k GROUP BY 1 ORDER BY 1`,args:[de,ate,mkCode]})).rows;
      const mov=(await c.queryObject({text:`${CMP}, m AS (SELECT ref r, max(left(tit,40)) t, COALESCE(sum(q) FILTER (WHERE dia>=$1::date),0) u, COALESCE(sum(q) FILTER (WHERE dia<=$5::date),0) ua FROM x WHERE ref IS NOT NULL GROUP BY ref)
        SELECT r, t, (u-ua)::float d, u::float u, ua::float ua FROM m ORDER BY (u-ua) DESC`,args:A})).rows as any[];
      const acel=mov.filter(x=>Number(x.d)>0).slice(0,6), desac=mov.filter(x=>Number(x.d)<0).slice(-6).reverse();
      const proj=(await c.queryObject({text:`${CTE} SELECT it.ref referencia, round((sum(q)/${dias}::float*30)::numeric,0)::float proj, COALESCE((SELECT title FROM anymarket_sku s WHERE s.referencia=it.ref LIMIT 1), max(it.ref)) titulo
        FROM it WHERE ref IS NOT NULL GROUP BY it.ref ORDER BY sum(q) DESC LIMIT 8`,args:[de,ate,mkCode]})).rows;
      const totq=(await c.queryObject({text:`${CTE} SELECT COALESCE(sum(q),0)::float q FROM it`,args:[de,ate,mkCode]})).rows[0] as any;
      return J({de, ate, dias, mk:mkP, base, anterior:{de:pDe, ate:pAte}, crescimento:cresc, dias_canal:diasRows, abc,
        previsao:{total_30d:Math.round(Number(totq.q)/dias*30), acelerando:acel, desacelerando:desac, top:proj}});
    }
    const kpi=async(a:string,b:string)=>(await c.queryObject({text:`${CTE} SELECT COALESCE(sum(rec),0)::float receita, count(DISTINCT pid)::int pedidos, COALESCE(sum(q),0)::float qtd FROM it`,args:[a,b,mkCode]})).rows[0];
    const atual=await kpi(de!,ate!); const anterior=await kpi(pDe,pAte);
    const canal=(await c.queryObject({text:`${CTE} SELECT mk, COALESCE(sum(q),0)::float qtd, COALESCE(sum(rec),0)::float receita, count(DISTINCT pid)::int pedidos FROM it GROUP BY mk ORDER BY receita DESC`,args:[de,ate,mkCode]})).rows;
    const empresa=(await c.queryObject({text:`${CTE} SELECT emp, COALESCE(sum(q),0)::float qtd, COALESCE(sum(rec),0)::float receita, count(DISTINCT pid)::int pedidos FROM it GROUP BY emp ORDER BY receita DESC`,args:[de,ate,mkCode]})).rows;
    const serie=(await c.queryObject({text:`${CTE} SELECT dia::text dia, COALESCE(sum(rec),0)::float receita, count(DISTINCT pid)::int pedidos FROM it GROUP BY dia ORDER BY dia`,args:[de,ate,mkCode]})).rows;
    const abc=(await c.queryObject({text:`${CTE}, r AS (SELECT ref, sum(rec) rec FROM it WHERE ref IS NOT NULL GROUP BY ref),
        k AS (SELECT ref, rec, 100.0*sum(rec) OVER (ORDER BY rec DESC, ref)/NULLIF(sum(rec) OVER (),0) cum FROM r)
      SELECT CASE WHEN cum<=80 THEN 'A' WHEN cum<=95 THEN 'B' ELSE 'C' END classe, count(*)::int n, COALESCE(sum(rec),0)::float receita FROM k GROUP BY 1 ORDER BY 1`,args:[de,ate,mkCode]})).rows;
    // top produtos com a divisao por canal; top_mk = os 10 primeiros dentro de cada marketplace (filtro do proprio quadro)
    const TOPQ=`SELECT it.ref referencia, sum(rec)::float receita, count(DISTINCT pid)::int pedidos, sum(q)::float qtd,
        COALESCE(sum(rec) FILTER (WHERE mk='MERCADO_LIVRE'),0)::float r_ml, COALESCE(sum(rec) FILTER (WHERE mk='SHOPEE'),0)::float r_shopee, COALESCE(sum(rec) FILTER (WHERE mk='TIKTOK_SHOP'),0)::float r_tiktok,
        COALESCE(count(DISTINCT pid) FILTER (WHERE mk='MERCADO_LIVRE'),0)::int p_ml, COALESCE(count(DISTINCT pid) FILTER (WHERE mk='SHOPEE'),0)::int p_shopee, COALESCE(count(DISTINCT pid) FILTER (WHERE mk='TIKTOK_SHOP'),0)::int p_tiktok,
        COALESCE((SELECT title FROM anymarket_sku s WHERE s.referencia=it.ref LIMIT 1),'') titulo
      FROM it WHERE ref IS NOT NULL GROUP BY it.ref`;
    const top=(await c.queryObject({text:`${CTE} ${TOPQ} ORDER BY receita DESC LIMIT 10`,args:[de,ate,mkCode]})).rows;
    const top_mk:Record<string,any[]>={};
    for(const [k,col] of [['ML','r_ml'],['Shopee','r_shopee'],['TikTok','r_tiktok']] as const){
      top_mk[k]=(await c.queryObject({text:`${CTE}, t AS (${TOPQ}) SELECT * FROM t WHERE ${col}>0 ORDER BY ${col} DESC LIMIT 10`,args:[de,ate,mkCode]})).rows;
    }
    return J({de, ate, dias, mk:mkP, base, anterior:{de:pDe, ate:pAte, ...anterior}, atual, canal, empresa, serie, abc, top, top_mk});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
