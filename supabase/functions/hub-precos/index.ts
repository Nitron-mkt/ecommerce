// hub-precos v4: margem REAL por canal + concorrencia + edicao de preco via Anymarket. Auth x-hub-key.
// ?r=precificacao         GET  lista (igual a v3) + parametros de taxa por linha (o front recalcula a margem a qualquer preco),
//                              concorrencia guardada (conco1-3, Buy Box) e quantas ofertas do Anymarket a linha alcanca.
// ?r=conco                POST {ids:[MLB...]} -> vencedor do catalogo ML (price_to_win v2, token da propria loja), ao vivo (so leitura).
// ?r=preco_aplicar        POST {plataforma,loja,listing_id,referencia,preco,confirmar?,forcar?}
//                              sem confirmar = PREVIA (nada muda). Com confirmar = PUT /skus/marketplaces/prices no Anymarket
//                              (mesmo caminho do comando-preco), log em anymarket_preco_log (origem 'cabine').
// Taxas: ML=fee real (v_taxa_real_ml)+frete se>=79; Shopee=taxa_shopee (pct+fixa por faixa); TikTok=10/6%+PTE. Imposto/embalagem por loja.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
const MK:Record<string,string>={ML:'MERCADO_LIVRE',Shopee:'SHOPEE',TikTok:'TIKTOK_SHOP'};
const contaShopee=(loja:string)=>loja==='Nitron'?'Shopee - NITRON':'Shopee - MUNDO UD';

// CTE base: une vw_precificacao (ML+Shopee) + tiktok_produto, com imposto/embalagem por loja e taxas reais por canal
const BASE=`WITH cf AS (SELECT loja, max(imposto_pct)::float imp, max(embalagem)::float emb FROM precificacao_config GROUP BY loja),
 src AS (
   SELECT v.id ap_id,v.loja,v.plataforma,v.referencia,v.listing_id,v.titulo,v.variacao,v.preco_atual::float p,v.custo::float custo,COALESCE(v.frete,0)::float frete,
     v.conco1::float conco1,v.conco2::float conco2,v.conco3::float conco3
   FROM vw_precificacao v WHERE v.preco_atual>0 AND v.custo IS NOT NULL AND lower(v.titulo) NOT LIKE 'kit %' AND v.referencia !~* 'k[0-9]'
   UNION ALL
   SELECT NULL::bigint,tp.loja,'TikTok',tp.referencia,tp.product_id,tp.title,NULL::text,tp.preco::float,tp.custo::float,0,NULL::float,NULL::float,NULL::float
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

// mesma regra do SQL, em TS, para qualquer preco (Shopee muda de faixa com o preco)
type Faixa={min:number,max:number,pct:number,fix:number};
function margemAt(x:any,p:number,faixas:Faixa[]):number|null{
  if(!(p>0)) return null;
  const custo=Number(x.custo)||0, emb=Number(x.emb)||0, imp=Number(x.imp)||0;
  let pct=0, fix=0;
  if(x.plataforma==='ML'){ pct=imp+(x.ml_fee!=null?Number(x.ml_fee):0.13); fix=custo+emb+(p>=79?(Number(x.frete)||0):0); }
  else if(x.plataforma==='Shopee'){ const f=faixas.find(f=>p>=f.min&&p<=f.max); pct=imp+(f?f.pct:20)/100; fix=custo+emb+(f?f.fix:4); }
  else if(x.plataforma==='TikTok'){ pct=imp+(p<50?0.10:0.06)+0.06; fix=custo+emb+(p<50?4:6); }
  else { pct=imp+0.14; fix=custo+emb; }
  return 1-pct-fix/p;
}

async function ofertasDa(c:any,plataforma:string,loja:string,listing_id:string,referencia:string|null){
  const mk=MK[plataforma]; if(!mk||!listing_id) return [];
  let rows=(await c.queryObject({text:`SELECT id, conta, sku_id, referencia, preco::float preco, discount_price::float desconto, publication_status pub, transmission_status tx
    FROM anymarket_anuncio WHERE marketplace=$1 AND id_no_marketplace=$2 ORDER BY id`,args:[mk,listing_id]})).rows as any[];
  if(!rows.length && plataforma==='Shopee' && referencia){
    rows=(await c.queryObject({text:`SELECT id, conta, sku_id, referencia, preco::float preco, discount_price::float desconto, publication_status pub, transmission_status tx
      FROM anymarket_anuncio WHERE marketplace='SHOPEE' AND referencia=$1 AND conta=$2 ORDER BY id`,args:[referencia,contaShopee(loja)]})).rows as any[];
  }
  return rows;
}

Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const url=new URL(req.url); const r=url.searchParams.get('r')||'';
  const body=req.method==='POST'?await req.json().catch(()=>({})):{};
  const key=req.headers.get('x-hub-key')||'';
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||key!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    const faixas=((await c.queryObject`SELECT valor_min::float min, valor_max::float max, comissao_pct::float pct, taxa_fixa::float fix FROM taxa_shopee ORDER BY valor_min`).rows) as Faixa[];

    if(r==='precificacao'){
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
      const rows=(await c.queryObject({text:BASE+`, pg AS (
          SELECT * FROM m WHERE ${cond} ORDER BY margem ${ordem} NULLS LAST, listing_id LIMIT ${limit} OFFSET ${offset})
        SELECT pg.ap_id, pg.loja, pg.plataforma, pg.referencia, pg.listing_id, pg.titulo, pg.variacao, pg.p preco_atual, pg.custo,
          pg.conco1, pg.conco2, pg.conco3, pg.imp, pg.emb, pg.ml_fee, pg.frete,
          round((pg.margem*100)::numeric,1)::float margem_pct,
          round((pg.feefix/NULLIF(1-pg.feepct,0))::numeric,2)::float breakeven,
          round((pg.feefix/NULLIF(1-pg.feepct-0.20,0))::numeric,2)::float alvo20,
          pg.feepct, pg.ml_real,
          ap.ptw_preco::float ptw_preco, ap.ptw_status, ap.ptw_ganhando, ap.ptw_em, ap.conco_em,
          COALESCE(o.n, o2.n, 0)::int n_ofertas
        FROM pg
        LEFT JOIN anuncio_proprio ap ON ap.id=pg.ap_id
        LEFT JOIN LATERAL (SELECT NULLIF(count(*),0) n FROM anymarket_anuncio a
            WHERE a.id_no_marketplace=pg.listing_id AND a.marketplace=CASE pg.plataforma WHEN 'ML' THEN 'MERCADO_LIVRE' WHEN 'Shopee' THEN 'SHOPEE' ELSE 'TIKTOK_SHOP' END) o ON true
        LEFT JOIN LATERAL (SELECT NULLIF(count(*),0) n FROM anymarket_anuncio a
            WHERE pg.plataforma='Shopee' AND o.n IS NULL AND a.marketplace='SHOPEE' AND a.referencia=pg.referencia
              AND a.conta=CASE pg.loja WHEN 'Nitron' THEN 'Shopee - NITRON' ELSE 'Shopee - MUNDO UD' END) o2 ON true
        ORDER BY pg.margem ${ordem} NULLS LAST, pg.listing_id`,args})).rows as any[];
      const itens=rows.map((x:any)=>({...x, fonte: x.plataforma==='ML'?(x.ml_real?'ML (taxa real)':'ML (estimado 13%)'):x.plataforma==='Shopee'?'Shopee (taxa real)':x.plataforma==='TikTok'?'TikTok (regra)':'estimado'}));
      return J({resumo, loja, sit, canal, total:totalRow.n, offset, limit, itens, faixas_shopee:faixas});
    }

    if(r==='conco' && req.method==='POST'){
      // so leitura: price_to_win v2 com o token da PROPRIA loja (mesmo caminho do hub-conco). Devolve o vencedor do catalogo quando nao somos nos.
      const ids:string[]=[...new Set((Array.isArray(body.ids)?body.ids:[]).map(String).filter((s:string)=>/^MLB\d+$/.test(s)))].slice(0,60) as string[];
      if(!ids.length) return J({itens:{}});
      const toks:Record<string,string>={}; const nossos=new Set<string>();
      for(const t of (await c.queryObject`SELECT loja, ml_user_id::text uid, access_token FROM ml_conta_token WHERE access_token IS NOT NULL`).rows as any[]){ toks[t.loja]=t.access_token; nossos.add(String(t.uid)); }
      const lojaDe:Record<string,string>={};
      for(const x of (await c.queryObject({text:`SELECT DISTINCT ON (listing_id) listing_id, loja FROM anuncio_proprio WHERE plataforma='ML' AND listing_id = ANY($1)`,args:[ids]})).rows as any[]) lojaDe[x.listing_id]=x.loja;
      const itens:Record<string,any>={}; const fila=[...ids];
      const trab=async()=>{ while(fila.length){ const id=fila.shift()!; const tok=toks[lojaDe[id]];
        if(!tok){ itens[id]={erro:'sem_token_loja'}; continue; }
        try{
          const rr=await fetch(`https://api.mercadolibre.com/items/${id}/price_to_win?version=v2`,{headers:{Authorization:'Bearer '+tok}});
          if(!rr.ok){ itens[id]={erro:rr.status}; continue; }
          const d:any=await rr.json(); const w=d.winner||null;
          const deOutro = w && w.item_id && w.item_id!==id && !(w.seller_id!=null && nossos.has(String(w.seller_id)));
          itens[id]={ status:d.status||null, ptw:Number(d.price_to_win)||null, atual:Number(d.current_price)||null,
            min: deOutro&&Number(w.price)>0?Number(w.price):null, item: deOutro?w.item_id:null, n:null, catalogo:d.catalog_product_id||null };
        }catch(e){ itens[id]={erro:String(e).slice(0,40)}; }
      } };
      await Promise.all(Array.from({length:6},trab));
      return J({em:new Date().toISOString(), itens});
    }

    if(r==='preco_aplicar' && req.method==='POST'){
      const plataforma=String(body.plataforma||''), loja=String(body.loja||''), listing_id=String(body.listing_id||''), referencia=body.referencia?String(body.referencia):null;
      const preco=Math.round(Number(body.preco)*100)/100;
      if(!MK[plataforma]||!listing_id) return J({error:'params'},400);
      if(!(preco>0)) return J({error:'preco_invalido'},400);
      const base=(await c.queryObject({text:BASE+` SELECT plataforma, loja, referencia, listing_id, titulo, p preco_atual, custo, imp, emb, ml_fee, frete FROM m
        WHERE plataforma=$1 AND loja=$2 AND listing_id=$3 LIMIT 1`,args:[plataforma,loja,listing_id]})).rows[0] as any;
      if(!base) return J({error:'linha_nao_encontrada', msg:'Nao achei esse anuncio na precificacao (confira loja/canal); por seguranca o preco nao e gravado.'},404);
      const ofs=await ofertasDa(c,plataforma,loja,listing_id,referencia||base?.referencia||null);
      if(!ofs.length) return J({error:'sem_oferta_anymarket', msg:'Este anuncio nao tem oferta correspondente no Anymarket, por isso o preco nao pode ser gravado por aqui.'},404);
      const atual=base?Number(base.preco_atual):null;
      const m_atual=base&&atual?margemAt(base,atual,faixas):null;
      const m_nova=base?margemAt(base,preco,faixas):null;
      const avisos:string[]=[];
      if(m_nova!=null&&m_nova<0) avisos.push('Com esse preco a margem fica NEGATIVA (prejuizo em cada venda).');
      else if(m_nova!=null&&m_nova<0.10) avisos.push('Margem abaixo de 10%.');
      if(atual&&Math.abs(preco-atual)/atual>0.40) avisos.push(`Mudanca grande: ${Math.round((preco-atual)/atual*100)}% em relacao ao preco atual.`);
      if(ofs.some(o=>o.tx==='ERROR')) avisos.push('Ha oferta com erro de transmissao no Anymarket; o preco pode nao chegar ao canal ate a transmissao ser corrigida.');
      const exigeForcar = (m_nova!=null&&m_nova<0) || (atual&&Math.abs(preco-atual)/atual>0.40);
      const previa={ plataforma, loja, listing_id, titulo:base?.titulo||null, preco_atual:atual, preco_novo:preco,
        margem_atual:m_atual!=null?Math.round(m_atual*1000)/10:null, margem_nova:m_nova!=null?Math.round(m_nova*1000)/10:null,
        ofertas:ofs.map(o=>({offer_id:o.id, conta:o.conta, referencia:o.referencia, preco:o.preco, desconto:o.desconto, pub:o.pub, tx:o.tx})), avisos, exige_forcar:!!exigeForcar };
      if(body.confirmar!==true) return J({modo:'previa', ...previa});
      if(exigeForcar && body.forcar!==true) return J({error:'confirmacao_extra', msg:'Preco com prejuizo ou mudanca acima de 40%: confirme de novo marcando que esta ciente.', ...previa},409);

      const am=(await c.queryObject`SELECT token, base_url FROM anymarket_config LIMIT 1`).rows[0] as any;
      if(!am?.token) return J({error:'sem_token_anymarket'},500);
      const amBase=(am.base_url||'https://api.anymarket.com.br/v2').replace(/\/$/,'');
      const payload=ofs.map(o=>({id:Number(o.id), price:preco, discountPrice:preco}));
      const rr=await fetch(amBase+'/skus/marketplaces/prices',{method:'PUT',headers:{'gumgaToken':am.token,'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const txt=await rr.text();
      const errById:Record<number,string>={};
      try{ const jj=JSON.parse(txt); if(Array.isArray(jj)) for(const e of jj){ const id=Number(e.id); const msg=e.errorMsg||e.error||e.message; if(id&&msg) errById[id]=String(msg); } }catch(_){}
      const okHttp=rr.status>=200&&rr.status<300;
      const res:any[]=[];
      for(const o of ofs){
        const emsg=errById[Number(o.id)]||(okHttp?null:`HTTP ${rr.status}`);
        await c.queryObject({text:`INSERT INTO anymarket_preco_log (offer_id,sku_id,referencia,marketplace,conta,preco_antigo,preco_novo,desconto_novo,http,resultado,origem)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'cabine')`,args:[o.id,o.sku_id,o.referencia,MK[plataforma],o.conta,o.preco,preco,preco,rr.status,emsg?('ERRO: '+emsg).slice(0,300):'ok']});
        if(!emsg){ await c.queryObject({text:`UPDATE anymarket_anuncio SET preco=$1, discount_price=$1, atualizado_em=now() WHERE id=$2`,args:[preco,o.id]}); }
        res.push({offer_id:o.id, conta:o.conta, ok:!emsg, erro:emsg});
      }
      const nOk=res.filter(x=>x.ok).length;
      if(nOk>0){ await c.queryObject({text:`UPDATE anuncio_proprio SET preco_atual=$1, calc_em=NULL, atualizado_em=now() WHERE plataforma=$2 AND loja=$3 AND listing_id=$4`,args:[preco,plataforma,loja,listing_id]}); }
      return J({modo:'aplicado', http:rr.status, aplicados:nOk, total:res.length, resultado:res, resposta: nOk===res.length?undefined:txt.slice(0,800)});
    }

    return J({error:'rota',rotas:['precificacao','conco','preco_aplicar']},404);
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
