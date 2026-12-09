// hub-am: ponte de LEITURA para a API real do Anymarket (gumgaToken do anymarket_config, server-side). So GET.
// ?r=ficha&ref=  -> ficha COMPLETA estilo console Anymarket (produto + skus + marketplaces por sku), resolvendo ref->product_id pelo espelho.
// rotas cruas de exploracao: products|product|sku_mkt|categories|brands|origins|raw
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,OPTIONS','Content-Type':'application/json'};
const J=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:CORS});
function pathFor(u:URL):string|null{
  const r=u.searchParams.get('r')||''; const id=u.searchParams.get('id')||''; const qs=u.searchParams.get('qs')||'';
  if(r==='products') return `/products?${qs||'limit=5'}`;
  if(r==='product'&&id) return `/products/${encodeURIComponent(id)}`;
  if(r==='sku_mkt'&&id) return `/skus/${encodeURIComponent(id)}/marketplaces`;
  if(r==='categories') return `/categories?limit=${u.searchParams.get('limit')||'5'}`;
  if(r==='brands') return `/brands?limit=${u.searchParams.get('limit')||'5'}`;
  if(r==='origins') return `/origins`;
  if(r==='raw'){ const p=u.searchParams.get('p')||''; return p.startsWith('/')?p:null; }
  return null;
}
const FKEEP=['title','listing_type_id','free_shipping','category_id','catalog_product_id','marketplace_sale_price','shipping_mode','official_store_id','HAS_FULFILLMENT'];
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const r=u.searchParams.get('r')||''; const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||req.headers.get('x-hub-key')!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    const am=(await c.queryObject`SELECT token, base_url FROM anymarket_config LIMIT 1`).rows[0] as any;
    if(!am?.token) return J({error:'sem_token_anymarket'},500);
    const base=(am.base_url||'https://api.anymarket.com.br/v2').replace(/\/$/,'');
    const H={'Content-Type':'application/json','gumgaToken':am.token};
    const get=async(p:string)=>{ const rp=await fetch(base+p,{headers:H}); const t=await rp.text(); let b:any; try{b=JSON.parse(t)}catch{b=t.slice(0,500)} return {http:rp.status,body:b}; };

    if(r==='ficha'){
      const ref=(u.searchParams.get('ref')||'').trim(); if(!ref) return J({error:'ref'},400);
      const row=(await c.queryObject({text:`SELECT DISTINCT product_id FROM anymarket_sku WHERE referencia=$1 AND product_id IS NOT NULL LIMIT 1`,args:[ref]})).rows[0] as any;
      if(!row?.product_id) return J({error:'ref_sem_product_id_no_espelho'},404);
      const pr=await get(`/products/${row.product_id}`);
      if(pr.http!==200) return J({error:'anymarket_'+pr.http, detalhe:pr.body},502);
      const p=pr.body;
      const skus=p.skus||[];
      // marketplaces por sku (paralelo, limitado)
      const mkts=await Promise.all(skus.slice(0,12).map((s:any)=>get(`/skus/${s.id}/marketplaces`).then(x=>({sku:s.id, lista:Array.isArray(x.body)?x.body:[]})).catch(()=>({sku:s.id,lista:[]}))));
      const mkMap:Record<string,any[]>={};
      for(const m of mkts){ mkMap[m.sku]=m.lista.map((e:any)=>({conta:e.accountName, canal:e.marketPlace, pub:e.publicationStatus, tx:e.transmissionStatus, mkStatus:e.marketplaceStatus, preco:e.price, desconto:e.discountPrice, priceFactor:e.priceFactor, catalogo:e.isCatalog, id_mkt:e.idInMarketplace, permalink:e.permalink, origem:e.origin, titulo:e.fields?.title, fields:Object.fromEntries(FKEEP.filter(k=>e.fields&&k in e.fields).map(k=>[k,e.fields[k]])), attributes:e.attributes||{} })); }
      return J({ produto:{
        id:p.id, titulo:p.title, descricao:p.description, categoria:p.category, marca:p.brand, ncm:p.nbm, origem:p.origin, genero:p.gender, garantia:p.warrantyTime,
        altura:p.height, largura:p.width, peso:p.weight, comprimento:p.length, priceFactor:p.priceFactor, calculatedPrice:p.calculatedPrice, escopoPreco:p.definitionPriceScope,
        temVariacoes:p.hasVariations, ativo:p.isProductActive, tipo:p.type, autoCriarSku:p.allowAutomaticSkuMarketplaceCreation,
        caracteristicas:(p.characteristics||[]).map((x:any)=>({nome:x.name, valor:x.value})),
        imagens:(p.images||[]).map((x:any)=>({index:x.index, main:x.main, url:x.url, thumb:x.thumbnailUrl||x.standardUrl, status:x.status})),
        skus:(p.skus||[]).map((s:any)=>({ id:s.id, titulo:s.title, ref:s.partnerId, ean:s.ean, preco:s.price, estoque:s.amount, volumes:s.volumes, variacoes:(s.variations||[]).map((v:any)=>({tipo:v.type?.name, valor:v.description})), marketplaces: mkMap[s.id]||[] })),
      }});
    }

    const path=pathFor(u); if(!path) return J({error:'rota_invalida'},400);
    const rp=await get(path); return J({http:rp.http, url:path, body:rp.body});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
