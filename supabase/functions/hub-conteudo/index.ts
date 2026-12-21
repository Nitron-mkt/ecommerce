// hub-conteudo: governanca das imagens dos anuncios. READ-ONLY (acao de gerar fica em hub-api/produto_medida).
// ?r=conteudo -> resumo de cobertura de fotos (foto_ecom_scan) + lacunas priorizadas por venda + imagens geradas (anuncio_imagem_nova)
// ?r=canal&mk=ML|Shopee|TikTok[&de=&ate=] -> SO LEITURA: vendas 30d x 30d anteriores, video por anuncio, visitas/visualizacoes, tendencias (ML), videos/lives/criadores (TikTok)
// ?r=saude_shopee -> SO LEITURA: saude de cada conta Shopee (account_health: nota geral, metricas, pontos de penalidade, punicoes) + anuncios ativos
// ?r=fotos&ref= -> fotos reais (produto_foto_ecom) + imagens geradas pelo motor (anuncio_imagem_nova) p/ preview
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});

// ---- clientes dos canais (tokens ficam no servidor) ----
async function hmacHex(key:string,msg:string){ const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']); const s=await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(msg)); return Array.from(new Uint8Array(s)).map(b=>b.toString(16).padStart(2,'0')).join(''); }
async function ttCall(app:any,tok:any,method:string,path:string,extra:Record<string,string>,bodyObj:any){
  const params:Record<string,string>={app_key:String(app.app_key),timestamp:String(Math.floor(Date.now()/1000)),shop_cipher:String(tok.shop_cipher),...extra};
  const body=bodyObj!=null?JSON.stringify(bodyObj):''; const sec=String(app.app_secret);
  let base=path; for(const k of Object.keys(params).sort()) base+=k+params[k]; if(body) base+=body;
  params.sign=await hmacHex(sec,sec+base+sec);
  const qs=Object.entries(params).map(([k,v])=>`${k}=${encodeURIComponent(v)}`).join('&');
  try{ const r=await fetch(`https://open-api.tiktokglobalshop.com${path}?${qs}`,{method,headers:{'x-tts-access-token':tok.access_token,'content-type':'application/json'},body:body||undefined}); const t=await r.text(); let d:any=null; try{ d=JSON.parse(t.replace(/":\s*(\d{16,})/g,'":"$1"')); }catch(_){ d=null; } return {http:r.status,d}; }catch(e){ return {http:0,d:{erro:String(e).slice(0,80)}}; }
}
async function mlGet(tok:string,url:string){ try{ const r=await fetch(url,{headers:{Authorization:'Bearer '+tok}}); const d=await r.json().catch(()=>null); return {http:r.status,d}; }catch(e){ return {http:0,d:null}; } }

Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const r=u.searchParams.get('r')||'conteudo'; const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||req.headers.get('x-hub-key')!==cfg.hub_key) return J({error:'nao_autorizado'},401);


    if(r==='canal'){ // SO LEITURA: dados de conteudo/visibilidade/video/live por marketplace
      const mk=u.searchParams.get('mk')||'ML';
      const MKN:Record<string,string>={ML:'MERCADO_LIVRE',Shopee:'SHOPEE',TikTok:'TIKTOK_SHOP'};
      if(!MKN[mk]) return J({error:'mk'},400);
      // vendas 30d x 30d anteriores por referencia e loja (Anymarket)
      // periodo (filtro global da cabine): de/ate (inclusivas, fuso SP). Sem datas = ultimos 30 dias. Compara com o periodo anterior de mesmo tamanho.
      // os campos seguem chamados q30/qprev/r30 por compatibilidade: q30 = unidades no periodo, qprev = no periodo anterior.
      const okD=(x:string|null)=>!!x&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x));
      const hojeSP=new Date(Date.now()-3*36e5).toISOString().slice(0,10);
      let pde=u.searchParams.get('de'), pate=u.searchParams.get('ate');
      if(!okD(pde)||!okD(pate)){ pate=hojeSP; pde=new Date(Date.parse(hojeSP)-30*864e5).toISOString().slice(0,10); }
      if(pde!>pate!) [pde,pate]=[pate,pde];
      const pdias=Math.round((Date.parse(pate!)-Date.parse(pde!))/864e5)+1;
      const ppAte=new Date(Date.parse(pde!)-864e5).toISOString().slice(0,10), ppDe=new Date(Date.parse(pde!)-pdias*864e5).toISOString().slice(0,10);
      const vendas=(await c.queryObject({text:`WITH d AS (SELECT i.referencia ref, p.empresa loja, (COALESCE(p.payment_date,p.created_at) AT TIME ZONE 'America/Sao_Paulo')::date dia, i.amount q, COALESCE(i.total,i.gross,0) rec
          FROM anymarket_pedido_item i JOIN anymarket_pedido p ON p.id=i.pedido_id
          WHERE p.status NOT IN ('CANCELED','CANCELLED') AND i.referencia IS NOT NULL AND p.marketplace=$1
            AND (COALESCE(p.payment_date,p.created_at) AT TIME ZONE 'America/Sao_Paulo')::date BETWEEN $4::date AND $3::date)
        SELECT d.ref, d.loja, left(COALESCE(max(pp.descrprod),d.ref),60) titulo,
          COALESCE(sum(q) FILTER (WHERE dia BETWEEN $2::date AND $3::date),0)::int q30, COALESCE(sum(q) FILTER (WHERE dia BETWEEN $4::date AND $5::date),0)::int qprev,
          round(COALESCE(sum(rec) FILTER (WHERE dia BETWEEN $2::date AND $3::date),0)::numeric,0)::float r30
        FROM d LEFT JOIN precificacao_produto pp ON pp.referencia=d.ref GROUP BY d.ref, d.loja`,args:[MKN[mk],pde,pate,ppDe,ppAte]})).rows as any[];
      for(const x of vendas){ x.q30=Number(x.q30)||0; x.qprev=Number(x.qprev)||0; x.r30=Number(x.r30)||0; }
      const tot={q30:vendas.reduce((a,x)=>a+x.q30,0), qprev:vendas.reduce((a,x)=>a+x.qprev,0), r30:Math.round(vendas.reduce((a,x)=>a+x.r30,0))};
      const bombando=vendas.filter(x=>x.q30>=3).map(x=>({...x, delta:x.q30-x.qprev})).sort((a,b)=>b.delta-a.delta).slice(0,12);
      const top=[...vendas].sort((a,b)=>b.r30-a.r30).slice(0,25);
      const out:any={mk, em:new Date().toISOString(), periodo:{de:pde, ate:pate, dias:pdias, ant_de:ppDe, ant_ate:ppAte}, totais:tot, bombando, top:[], avisos:[]};

      if(mk==='ML'){
        const toks:Record<string,string>={}; for(const t of (await c.queryObject`SELECT loja, access_token FROM ml_conta_token WHERE access_token IS NOT NULL`).rows as any[]) toks[t.loja]=t.access_token;
        const lst=(await c.queryObject({text:`SELECT referencia ref, loja, listing_id, categoria_ml cat FROM anuncio_proprio WHERE plataforma='ML' AND ml_status='active' AND listing_id ~ '^MLB' AND referencia = ANY($1)`,args:[top.map(x=>x.ref)]})).rows as any[];
        const jobs:any[]=[]; const porPar:Record<string,any[]>={};
        for(const t of top){ const ls=lst.filter(l=>l.ref===t.ref&&l.loja===t.loja).slice(0,3); porPar[t.ref+'|'+t.loja]=ls; for(const l of ls) jobs.push(l); }
        const res:Record<string,any>={}; const fila=[...jobs];
        const trab=async()=>{ while(fila.length){ const l=fila.shift()!; const tok=toks[l.loja]; if(!tok){ res[l.listing_id]={erro:'sem_token'}; continue; }
          const it=await mlGet(tok,`https://api.mercadolibre.com/items/${l.listing_id}?attributes=id,title,video_id,pictures,permalink,health,status`);
          const vi=await mlGet(tok,`https://api.mercadolibre.com/items/${l.listing_id}/visits/time_window?last=60&unit=day&ending=${new Date().toISOString().slice(0,10)}`);
          let v30=null as number|null, vprev=null as number|null;
          if(vi.http===200&&Array.isArray(vi.d?.results)){ const corte=Date.now()-30*864e5; v30=0; vprev=0; for(const p of vi.d.results){ const t=Date.parse(p.date); if(t>=corte) v30+=Number(p.total)||0; else vprev+=Number(p.total)||0; } }
          res[l.listing_id]={ http:it.http, video:it.http===200?!!it.d?.video_id:null, fotos:it.http===200?(it.d?.pictures||[]).length:null, link:it.d?.permalink||null, saude:it.d?.health??null, v30, vprev };
        } };
        await Promise.all(Array.from({length:8},trab));
        out.top=top.map(t=>{ const ls=porPar[t.ref+'|'+t.loja]||[]; const rr=ls.map(l=>({listing_id:l.listing_id,...res[l.listing_id]}));
          const sum=(k:string)=>rr.some(x=>x[k]!=null)?rr.reduce((a,x)=>a+(Number(x[k])||0),0):null;
          const principal=[...rr].sort((a,b)=>(Number(b.v30)||0)-(Number(a.v30)||0))[0]||null;
          return {...t, anuncios:rr.length, video: rr.length?rr.some(x=>x.video===true):null, fotos:principal?.fotos??null, link:principal?.link??null, saude:principal?.saude??null, listing_id:principal?.listing_id??null, v30:sum('v30'), vprev:sum('vprev')}; });
        // tendencias de busca nas categorias que mais vendem
        const catV:Record<string,{cat:string,loja:string,r:number}>={};
        for(const t of top){ for(const l of porPar[t.ref+'|'+t.loja]||[]){ if(!l.cat) continue; const k=l.cat; catV[k]=catV[k]||{cat:l.cat,loja:l.loja,r:0}; catV[k].r+=t.r30; } }
        const cats=Object.values(catV).sort((a,b)=>b.r-a.r).slice(0,5);
        out.tendencias=[];
        for(const ct of cats){ const tok=toks[ct.loja]; if(!tok) continue;
          const nm=await mlGet(tok,`https://api.mercadolibre.com/categories/${ct.cat}`); const tr=await mlGet(tok,`https://api.mercadolibre.com/trends/MLB/${ct.cat}`);
          out.tendencias.push({cat:ct.cat, nome:nm.d?.name||ct.cat, termos:Array.isArray(tr.d)?tr.d.slice(0,10).map((x:any)=>x.keyword):[], http:tr.http}); }
        out.lives={disponivel:false, motivo:'O Mercado Livre não oferece lives para vendedores pela API.'};
      }

      if(mk==='Shopee'){
        const sh=(await c.queryObject`SELECT t.shop_id, t.loja, t.access_token, a.partner_id, a.partner_key, a.host FROM shopee_conta_token t JOIN shopee_oauth_app a ON a.id=COALESCE((t.raw->>'app')::int, CASE WHEN t.shop_id='704493455' THEN 1 ELSE 2 END) WHERE t.access_token IS NOT NULL`).rows as any[];
        const itens=(await c.queryObject({text:`SELECT DISTINCT x.ref, p.loja, p.shop_id::text shop_id, p.item_id::text item_id FROM (SELECT referencia ref, item_id FROM shopee_produto UNION SELECT model_sku, item_id FROM shopee_modelo) x JOIN shopee_produto p ON p.item_id=x.item_id WHERE p.status='NORMAL' AND x.ref = ANY($1)`,args:[top.map(x=>x.ref)]})).rows as any[];
        const info:Record<string,any>={};
        for(const t of sh){
          const ids=[...new Set(itens.filter(i=>i.shop_id===String(t.shop_id)).map(i=>i.item_id))]; if(!ids.length) continue;
          const host=(t.host||'https://partner.shopeemobile.com').replace(/\/$/,'');
          const call=async(path:string,extra:string)=>{ const ts=Math.floor(Date.now()/1000); const sign=await hmacHex(String(t.partner_key),String(t.partner_id)+path+ts+t.access_token+t.shop_id); try{ const r=await fetch(`${host}${path}?partner_id=${t.partner_id}&timestamp=${ts}&access_token=${t.access_token}&shop_id=${t.shop_id}&sign=${sign}${extra}`); return {http:r.status,d:await r.json().catch(()=>null)}; }catch(e){ return {http:0,d:null}; } };
          for(let i=0;i<ids.length;i+=50){ const lote=ids.slice(i,i+50).join(',');
            const bi=await call('/api/v2/product/get_item_base_info',`&item_id_list=${lote}`);
            for(const x of bi.d?.response?.item_list||[]){ info[String(x.item_id)]={...(info[String(x.item_id)]||{}), video:(x.video_info||[]).length>0, fotos:(x.image?.image_url_list||[]).length, nome:x.item_name}; }
            const ex=await call('/api/v2/product/get_item_extra_info',`&item_id_list=${lote}`);
            for(const x of ex.d?.response?.item_list||[]){ info[String(x.item_id)]={...(info[String(x.item_id)]||{}), views:Number(x.views)||0, likes:Number(x.likes)||0, vendas_total:Number(x.sale)||0, nota:Number(x.rating_star)||null, avaliacoes:Number(x.comment_count)||0}; }
            if(bi.d?.error) out.avisos.push(`Shopee ${t.loja}: ${bi.d.error}`);
          }
        }
        out.top=top.map(t=>{ const its=itens.filter(i=>i.ref===t.ref&&i.loja===t.loja).map(i=>({item_id:i.item_id,shop_id:i.shop_id,...(info[i.item_id]||{})}));
          const p=[...its].sort((a,b)=>(b.views||0)-(a.views||0))[0]||null;
          const soma=(k:string)=>its.some(x=>x[k]!=null)?its.reduce((a,x)=>a+(Number(x[k])||0),0):null;
          return {...t, anuncios:its.length, video:its.length?its.some(x=>x.video===true):null, fotos:p?.fotos??null, views:soma('views'), likes:soma('likes'), nota:p?.nota??null, avaliacoes:soma('avaliacoes'),
            link:p?`https://shopee.com.br/product/${p.shop_id}/${p.item_id}`:null}; });
        out.lives={disponivel:false, motivo:'A Shopee não libera os dados das lives pela API (resposta 404).'};
      }

      if(mk==='TikTok'){
        const tok=(await c.queryObject`SELECT * FROM tiktok_oauth_token WHERE id=1`).rows[0] as any;
        const app=tok?((await c.queryObject({text:`SELECT * FROM tiktok_oauth_app WHERE app_key=$1`,args:[tok.app_key]})).rows[0]||(await c.queryObject`SELECT * FROM tiktok_oauth_app WHERE id=1`).rows[0]) as any:null;
        const contas=(await c.queryObject`SELECT DISTINCT conta FROM anymarket_anuncio WHERE marketplace='TIKTOK_SHOP' ORDER BY 1`).rows as any[];
        out.contas={conectada:tok?.seller_name||null, anymarket:contas.map(x=>x.conta)};
        const hoje=new Date().toISOString().slice(0,10); const d30=new Date(Date.now()-30*864e5).toISOString().slice(0,10); const d90=new Date(Date.now()-90*864e5).toISOString().slice(0,10);
        const ttProd=(await c.queryObject`SELECT product_id::text id, title, referencia, status FROM tiktok_produto`).rows as any[];
        const nomeP=(id:string)=>ttProd.find(p=>p.id===String(id))?.title||null;
        if(tok&&app){
          const vid=await ttCall(app,tok,'GET','/analytics/202409/shop_videos/performance',{start_date_ge:d90,end_date_lt:hoje,page_size:'50',currency:'LOCAL'},null);
          out.videos=(vid.d?.data?.videos||[]).map((v:any)=>({id:v.id,titulo:v.title,criador:v.username,data:v.video_post_time,views:Number(v.views)||0,ctr:Number(v.click_through_rate)||0,vendidos:Number(v.units_sold)||0,gmv:Number(v.gmv?.amount)||0,produtos:(v.products||[]).map((p:any)=>({id:String(p.id),nome:p.name}))}));
          out.videos_ok=vid.d?.code===0; out.videos.sort((a:any,b:any)=>b.gmv-a.gmv||b.views-a.views);
          const lv=await ttCall(app,tok,'GET','/analytics/202509/shop_lives/performance',{start_date_ge:d90,end_date_lt:hoje,page_size:'50',currency:'LOCAL'},null);
          out.lives={disponivel:lv.d?.code===0, motivo:lv.d?.code===0?null:(lv.d?.message||'erro'), periodo:'90 dias',
            sessoes:(lv.d?.data?.live_stream_sessions||[]).map((s:any)=>({...s})), total:lv.d?.data?.total_count??0, ate:lv.d?.data?.latest_available_date||null};
          const pr=await ttCall(app,tok,'GET','/analytics/202405/shop_products/performance',{start_date_ge:d30,end_date_lt:hoje,page_size:'50',currency:'LOCAL'},null);
          out.produtos=(pr.d?.data?.products||[]).map((p:any)=>({id:String(p.id),nome:nomeP(String(p.id)),ctr:Number(p.click_through_rate)||0,pedidos:Number(p.orders)||0,vendidos:Number(p.units_sold)||0,gmv:Number(p.gmv?.amount)||0}));
          const sp=await ttCall(app,tok,'GET','/analytics/202405/shop/performance',{start_date_ge:d30,end_date_lt:hoje,currency:'LOCAL'},null);
          const iv=sp.d?.data?.performance?.intervals?.[0]||null;
          out.origem= iv?{visitantes:(iv.avg_product_page_visitor_breakdowns||[]).map((b:any)=>({tipo:b.type,n:Number(b.amount)||0})), compradores:(iv.buyer_breakdowns||[]).map((b:any)=>({tipo:b.type,n:Number(b.amount)||0})), gmv:Number(iv.gmv?.amount)||0, ate:sp.d?.data?.latest_available_date||null}:null;
          const comVideo=new Set<string>(); for(const v of out.videos) for(const p of v.produtos) comVideo.add(p.id);
          out.sem_video=ttProd.filter(p=>p.status==='ACTIVATE'&&!comVideo.has(p.id)).map(p=>({id:p.id,nome:p.title,referencia:p.referencia}));
        } else { out.lives={disponivel:false,motivo:'Nenhuma loja TikTok conectada.'}; }
        out.criadores=(await c.queryObject`SELECT username, nickname, follower_count::int seguidores, avg_video_view::int media_views, avg_live_uv::int media_live, round(video_gmv::numeric,0)::float video_gmv, gmv_range_fmt faixa, convite_status FROM tiktok_creator WHERE video_gmv>0 ORDER BY video_gmv DESC LIMIT 10`).rows;
        out.top=top;
      }
      return J(out);
    }

    if(r==='saude_shopee'){ // SO LEITURA: saude das contas Shopee
      const sh=(await c.queryObject`SELECT t.shop_id::text shop_id, t.loja, t.access_token, a.partner_id, a.partner_key, a.host FROM shopee_conta_token t JOIN shopee_oauth_app a ON a.id=COALESCE((t.raw->>'app')::int, CASE WHEN t.shop_id='704493455' THEN 1 ELSE 2 END) WHERE t.access_token IS NOT NULL ORDER BY t.loja`).rows as any[];
      const dbg=u.searchParams.get('dbg')==='1';
      const contas=await Promise.all(sh.map(async(t:any)=>{
        const host=(t.host||'https://partner.shopeemobile.com').replace(/\/$/,'');
        const call=async(path:string,extra='')=>{ const ts=Math.floor(Date.now()/1000); const sign=await hmacHex(String(t.partner_key),String(t.partner_id)+path+ts+t.access_token+t.shop_id); try{ const r=await fetch(`${host}${path}?partner_id=${t.partner_id}&timestamp=${ts}&access_token=${t.access_token}&shop_id=${t.shop_id}&sign=${sign}${extra}`); return {http:r.status,d:await r.json().catch(()=>null)}; }catch(e){ return {http:0,d:null}; } };
        const [perf,pen,info,lista]=await Promise.all([
          call('/api/v2/account_health/get_shop_performance'),
          call('/api/v2/account_health/get_shop_penalty'),
          call('/api/v2/shop/get_shop_info'),
          call('/api/v2/product/get_item_list','&offset=0&page_size=1&item_status=NORMAL')]);
        const rp=perf.d?.response||{}; const pp=pen.d?.response||{};
        const o:any={loja:t.loja, shop_id:t.shop_id, nome:info.d?.shop_name||null, status:info.d?.status||null,
          ativos:lista.d?.response?.total_count??null,
          nota:rp.overall_performance?.rating??null, // 1 ruim, 2 precisa melhorar, 3 bom, 4 excelente
          falhas:rp.overall_performance?{envio:rp.overall_performance.fulfillment_failed??null, anuncios:rp.overall_performance.listing_failed??null, atendimento:rp.overall_performance.custom_service_failed??null}:null,
          metricas:(rp.metric_list||[]).map((m:any)=>({id:m.metric_id, pai:m.parent_metric_id, tipo:m.metric_type, nome:m.metric_name, atual:m.current_period, anterior:m.last_period, unidade:m.unit, meta:m.target?{valor:m.target.value, comp:m.target.comparator}:null})),
          pontos:pp.penalty_points||null, punicoes:pp.ongoing_punishment||[], pontos_ok:!pen.d?.error,
          erro:[perf].map(x=>x.d?.error?`${x.d.error}${x.d.message?': '+x.d.message:''}`:(x.http&&x.http!==200?`http ${x.http}`:'')).filter(Boolean).join(' · ')||null};
        if(dbg) o.raw={perf:perf.d,pen:pen.d};
        return o; }));
      return J({contas});
    }

    if(r==='fotos'){
      const ref=(u.searchParams.get('ref')||'').trim(); if(!ref) return J({error:'ref'},400);
      const reais=(await c.queryObject({text:`SELECT idx, url, bytes FROM produto_foto_ecom WHERE referencia=$1 ORDER BY idx LIMIT 12`,args:[ref]})).rows;
      const geradas=(await c.queryObject({text:`SELECT public_url, registrado, resultado, em FROM anuncio_imagem_nova WHERE referencia=$1 AND public_url IS NOT NULL ORDER BY em DESC LIMIT 12`,args:[ref]})).rows;
      const tit=(await c.queryObject({text:`SELECT left(descrprod,80) t FROM precificacao_produto WHERE referencia=$1 LIMIT 1`,args:[ref]})).rows[0] as any;
      return J({ref, titulo:tit?.t||ref, reais, geradas});
    }

    // === resumo + lacunas ===
    const resumo=(await c.queryObject`SELECT count(*)::int refs, round(avg(n)::numeric,1)::float media, count(*) FILTER (WHERE n=0)::int sem_foto, count(*) FILTER (WHERE n BETWEEN 1 AND 2)::int pobre, count(*) FILTER (WHERE n>=5)::int rico, max(scan_em)::date ultimo_scan FROM foto_ecom_scan`).rows[0];
    const ger=(await c.queryObject`SELECT count(*)::int total, count(*) FILTER (WHERE registrado)::int registradas, count(DISTINCT referencia)::int refs FROM anuncio_imagem_nova WHERE public_url IS NOT NULL`).rows[0];
    // lacunas: vende (classe A/B/C) e tem <=2 fotos vendaveis; prioriza por receita
    const lac=(await c.queryObject`
      SELECT f.referencia, left(COALESCE(pp.descrprod,f.referencia),46) titulo, f.n::int fotos, v.classe_abc classe, v.receita::float receita, v.qtd::int qtd,
        COALESCE(bool_or(ap.plataforma='ML'),false) tem_ml, COALESCE(bool_or(ap.plataforma='Shopee'),false) tem_shopee,
        EXISTS(SELECT 1 FROM anuncio_imagem_nova g WHERE g.referencia=f.referencia AND g.public_url IS NOT NULL) tem_gerada
      FROM foto_ecom_scan f
      JOIN v_vendas_ref v ON v.referencia=f.referencia
      LEFT JOIN precificacao_produto pp ON pp.referencia=f.referencia
      LEFT JOIN anuncio_proprio ap ON ap.referencia=f.referencia
      WHERE f.n<=2 AND v.classe_abc IN ('A','B','C')
      GROUP BY f.referencia, pp.descrprod, f.n, v.classe_abc, v.receita, v.qtd
      ORDER BY v.receita DESC NULLS LAST LIMIT 24`).rows;
    const gapAB=(await c.queryObject`SELECT count(*)::int n FROM foto_ecom_scan f JOIN v_vendas_ref v ON v.referencia=f.referencia WHERE f.n<=2 AND v.classe_abc IN ('A','B')`).rows[0];
    return J({resumo, geradas:ger, gap_ab:gapAB?.n??0, lacunas:lac});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
