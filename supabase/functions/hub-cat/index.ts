// hub-cat: catalogo multicanal estilo Anymarket, lido do espelho (anymarket_anuncio + anymarket_sku). READ-ONLY.
// ?r=produtos  -> grade por referencia com chip de estado por canal + filtros + resumo (KPIs)
// ?r=produto&ref=  -> detalhe (todas exposicoes por canal + SKUs)
// ?r=facets  -> valores distintos p/ filtros (contas)
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
const MKMAP:Record<string,string>={ML:'MERCADO_LIVRE',SHOPEE:'SHOPEE',TIKTOK:'TIKTOK_SHOP',SHOPIFY:'SHOPIFY'};
const STOK=['ativo','pausa','erro','sem_estoque','naopub','fechado'];
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const r=u.searchParams.get('r')||'produtos'; const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||req.headers.get('x-hub-key')!==cfg.hub_key) return J({error:'nao_autorizado'},401);

    if(r==='facets'){
      const contas=(await c.queryObject`SELECT conta, count(*)::int n FROM anymarket_anuncio GROUP BY conta ORDER BY n DESC`).rows;
      return J({contas});
    }

    if(r==='produto'){
      const ref=(u.searchParams.get('ref')||'').trim(); if(!ref) return J({error:'ref'},400);
      const exp=(await c.queryObject({text:`SELECT marketplace, conta, publication_status pub, transmission_status tx, is_catalog cat, preco::float preco, discount_price::float desc_p, id_no_marketplace mlid, permalink,
        CASE WHEN transmission_status='ERROR' THEN 'erro' WHEN publication_status='ACTIVE' THEN 'ativo' WHEN publication_status='PAUSED' THEN 'pausa' WHEN publication_status='WITHOUT_STOCK' THEN 'sem_estoque' WHEN publication_status='UNPUBLISHED' THEN 'naopub' ELSE 'fechado' END estado
        FROM anymarket_anuncio WHERE referencia=$1 ORDER BY marketplace, conta`,args:[ref]})).rows;
      const skus=(await c.queryObject({text:`SELECT sku_id, ean, estoque::int estoque, preco::float preco, title FROM anymarket_sku WHERE referencia=$1 ORDER BY sku_id`,args:[ref]})).rows;
      const tit=(await c.queryObject({text:`SELECT max(product_title) t FROM anymarket_sku WHERE referencia=$1`,args:[ref]})).rows[0] as any;
      const fotos=(await c.queryObject({text:`SELECT idx, url FROM produto_foto_ecom WHERE referencia=$1 ORDER BY idx LIMIT 12`,args:[ref]})).rows;
      const ger=(await c.queryObject({text:`SELECT public_url FROM anuncio_imagem_nova WHERE referencia=$1 AND public_url IS NOT NULL ORDER BY em DESC LIMIT 8`,args:[ref]})).rows;
      return J({ref, titulo:tit?.t||ref, exposicoes:exp, skus, fotos, geradas:ger});
    }

    // === grade ===
    const mk=(u.searchParams.get('mk')||'todos').toUpperCase();
    const mkval=MKMAP[mk]||null;
    const st=(u.searchParams.get('st')||'todos').toLowerCase(); const stv=STOK.includes(st)?st:'todos';
    const cat=(u.searchParams.get('cat')||'todos').toLowerCase(); // sim|nao|todos
    const foto=(u.searchParams.get('foto')||'todas').toLowerCase(); // sem|poucas|todas
    const conta=(u.searchParams.get('conta')||'todos');
    const q=(u.searchParams.get('q')||'').trim();
    const off=Math.max(0,parseInt(u.searchParams.get('offset')||'0')||0);
    const lim=Math.min(60,Math.max(10,parseInt(u.searchParams.get('limit')||'30')||30));

    const cond:string[]=['1=1']; const args:any[]=[];
    if(mkval){ args.push(mkval); cond.push(`marketplace=$${args.length}`); }
    if(cat==='sim') cond.push(`is_catalog=true`); else if(cat==='nao') cond.push(`is_catalog=false`);
    if(conta!=='todos'){ args.push(conta); cond.push(`conta=$${args.length}`); }
    const baseWhere=cond.join(' AND ');
    // estado por linha
    const estadoExpr=`CASE WHEN transmission_status='ERROR' THEN 'erro' WHEN publication_status='ACTIVE' THEN 'ativo' WHEN publication_status='PAUSED' THEN 'pausa' WHEN publication_status='WITHOUT_STOCK' THEN 'sem_estoque' WHEN publication_status='UNPUBLISHED' THEN 'naopub' ELSE 'fechado' END`;
    // refs que passam no filtro de estado (dentro do recorte de canal/conta/catalogo)
    const stWhere = stv==='todos' ? '' : `AND estado='${stv}'`;
    const qWhere = q ? `AND (referencia ILIKE $Q OR titulo ILIKE $Q)` : '';

    // monta query com placeholders nomeados simples
    const qArgIdx = q? (args.push(`%${q}%`), args.length):0;
    const sql=`
      WITH base AS (
        SELECT referencia, marketplace, conta, is_catalog, preco::float preco, titulo, ${estadoExpr} estado
        FROM anymarket_anuncio WHERE ${baseWhere}
      ),
      refs_ok AS (
        SELECT DISTINCT referencia FROM base WHERE 1=1 ${stWhere} ${q?qWhere.replace('$Q',`$${qArgIdx}`):''}
      ),
      permk AS (
        SELECT b.referencia, b.marketplace,
          count(*)::int n,
          count(*) FILTER (WHERE estado='erro')::int erro,
          count(*) FILTER (WHERE estado='ativo')::int ativo,
          count(*) FILTER (WHERE estado='pausa')::int pausa,
          count(*) FILTER (WHERE estado='sem_estoque')::int sem_estoque,
          count(*) FILTER (WHERE estado='naopub')::int naopub,
          count(*) FILTER (WHERE estado='fechado')::int fechado
        FROM base b JOIN refs_ok ro ON ro.referencia=b.referencia
        GROUP BY b.referencia, b.marketplace
      ),
      canais AS (
        SELECT referencia,
          json_object_agg(marketplace, json_build_object(
            'e', CASE WHEN erro>0 THEN 'erro' WHEN ativo>0 THEN 'ativo' WHEN pausa>0 THEN 'pausa' WHEN sem_estoque>0 THEN 'sem_estoque' WHEN naopub>0 THEN 'naopub' ELSE 'fechado' END,
            'n', n, 'ativo', ativo, 'erro', erro)) canais,
          bool_or(erro>0) em_erro
        FROM permk GROUP BY referencia
      ),
      agg AS (
        SELECT b.referencia,
          max(b.titulo) titulo, min(b.preco) preco_min, max(b.preco) preco_max,
          bool_or(b.is_catalog) tem_catalogo
        FROM base b JOIN refs_ok ro ON ro.referencia=b.referencia GROUP BY b.referencia
      )
      SELECT a.referencia,
        COALESCE(sk.product_title, a.titulo, a.referencia) titulo,
        a.preco_min, a.preco_max, a.tem_catalogo,
        cn.canais, cn.em_erro,
        COALESCE(fs.n,0)::int fotos,
        (SELECT url FROM produto_foto_ecom pf WHERE pf.referencia=a.referencia ORDER BY idx LIMIT 1) thumb,
        COALESCE(stk.estoque,0)::int estoque,
        vr.qtd::int vendas, vr.receita::float receita, vr.classe_abc classe,
        count(*) OVER()::int total
      FROM agg a
      JOIN canais cn ON cn.referencia=a.referencia
      LEFT JOIN LATERAL (SELECT max(product_title) product_title FROM anymarket_sku s WHERE s.referencia=a.referencia) sk ON true
      LEFT JOIN LATERAL (SELECT sum(estoque)::bigint estoque FROM anymarket_sku s WHERE s.referencia=a.referencia) stk ON true
      LEFT JOIN foto_ecom_scan fs ON fs.referencia=a.referencia
      LEFT JOIN v_vendas_ref vr ON vr.referencia=a.referencia
      WHERE 1=1 ${foto==='sem'?'AND COALESCE(fs.n,0)=0':foto==='poucas'?'AND COALESCE(fs.n,0) BETWEEN 1 AND 2':''}
      ORDER BY vr.receita DESC NULLS LAST, a.referencia
      OFFSET ${off} LIMIT ${lim}`;
    const rows=(await c.queryObject({text:sql,args})).rows as any[];
    const total=rows[0]?.total??0;
    rows.forEach(x=>delete x.total);

    // resumo (KPIs) independente de pagina/filtro de estado, mas dentro do recorte canal/conta/catalogo
    const resumo=(await c.queryObject({text:`
      WITH b AS (SELECT referencia, ${estadoExpr} estado, transmission_status tx, marketplace FROM anymarket_anuncio WHERE ${baseWhere})
      SELECT count(DISTINCT referencia)::int produtos,
        count(DISTINCT referencia) FILTER (WHERE tx='ERROR')::int em_erro,
        count(DISTINCT referencia) FILTER (WHERE estado='ativo')::int com_ativo,
        count(DISTINCT referencia) FILTER (WHERE estado='sem_estoque')::int sem_estoque,
        count(*) FILTER (WHERE marketplace='MERCADO_LIVRE')::int ml,
        count(*) FILTER (WHERE marketplace='SHOPEE')::int shopee,
        count(*) FILTER (WHERE marketplace='TIKTOK_SHOP')::int tiktok,
        count(*) FILTER (WHERE marketplace='SHOPIFY')::int shopify
      FROM b`,args})).rows[0];
    const semfoto=(await c.queryObject`SELECT count(*)::int n FROM (SELECT DISTINCT a.referencia FROM anymarket_anuncio a LEFT JOIN foto_ecom_scan f ON f.referencia=a.referencia WHERE COALESCE(f.n,0)=0) z`).rows[0];
    return J({total, itens:rows, resumo:{...resumo, sem_foto:semfoto?.n??0}});
  }catch(e){ return J({error:String(e).slice(0,500)},500); } finally{ await c.end(); }
});
