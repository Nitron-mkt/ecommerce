// any-oferta-reenviar: força nova transmissão de ofertas (anúncios) do Anymarket com PUT do próprio conteúdo da oferta.
// acao:'pausar'|'ativar' muda o status da oferta (PAUSED/ACTIVE); 'excluir' apaga oferta NUNCA publicada (sem idInMarketplace).
// acao:'mover' troca o anúncio do canal ligado à oferta (PUT com idInMarketplace=it.novo_id; it.fields/it.price opcionais, ex. SHOPEE_ITEM_ID e title do anúncio novo). acao:'desvincular' apaga a oferta JÁ publicada (para mover o vínculo do SKU para outro anúncio); exige desvincular_publicada:true. Pode refletir no canal.
// POST {secret, senha, confirmar?, acao?, itens:[{sku_id, offer_id, attributes?, price?}]}  price = novo preço da oferta  (até 20 por chamada; sem confirmar = prévia). Log em anymarket_reenvio_log.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey','Access-Control-Allow-Methods':'POST,OPTIONS','Content-Type':'application/json'};
const J=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:CORS});
async function sha(s:string){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const c=new Client(DB); await c.connect();
  try{
    const b=await req.json().catch(()=>({}));
    const app=(await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if(!app||b.secret!==app.state_secret) return J({error:'secret'},403);
    const conf=(await c.queryObject`SELECT senha_hash FROM comando_config WHERE id=1`).rows[0] as any;
    if(conf?.senha_hash && await sha(String(b.senha||''))!==conf.senha_hash) return J({error:'senha'},401);
    const cfg=(await c.queryObject`SELECT token, base_url FROM anymarket_config WHERE id=1`).rows[0] as any;
    const base=(cfg.base_url||'https://api.anymarket.com.br/v2').replace(/\/$/,''); const H={'gumgaToken':cfg.token,'Content-Type':'application/json'};
    await c.queryObject(`CREATE TABLE IF NOT EXISTS anymarket_reenvio_log (id bigserial primary key, sku_id text, offer_id text, http int, resposta text, em timestamptz default now())`);
    const out:any[]=[];
    for(const it of (b.itens||[]).slice(0,20)){
      const g=await fetch(`${base}/skus/${it.sku_id}/marketplaces`,{headers:H}); const arr:any=await g.json().catch(()=>[]);
      const o=(Array.isArray(arr)?arr:[]).find((x:any)=>String(x.id)===String(it.offer_id));
      if(!o){ out.push({...it,erro:'oferta não encontrada'}); continue; }
      if(b.confirmar!==true){ out.push({...it,acc:o.idAccount,tr:o.transmissionStatus}); continue; }
      if(b.acao==='excluir'||b.acao==='desvincular'){
        if(b.acao==='desvincular'&&b.desvincular_publicada!==true){ out.push({...it,erro:'desvincular exige desvincular_publicada:true'}); continue; }
        if(b.acao==='excluir'&&o.idInMarketplace){ out.push({...it,erro:'oferta já publicada (tem idInMarketplace) — não excluo'}); continue; }
        const r=await fetch(`${base}/skus/${it.sku_id}/marketplaces/${it.offer_id}`,{method:'DELETE',headers:H}); const t=await r.text();
        await c.queryObject({text:`INSERT INTO anymarket_reenvio_log (sku_id,offer_id,http,resposta) VALUES ($1,$2,$3,$4)`,args:[String(it.sku_id),String(it.offer_id),r.status,(b.acao+' '+(o.idInMarketplace||'')+' '+t).slice(0,400)]});
        out.push({...it,acc:o.idAccount,ok:r.status>=200&&r.status<300,http:r.status,t:t.slice(0,200)}); continue;
      }
      if(b.acao==='mover'){
        if(!it.novo_id){ out.push({...it,erro:'mover exige novo_id'}); continue; }
        const pm=Number(it.price)>0?Math.round(Number(it.price)*100)/100:null;
        const bd={price:pm??o.price,discountPrice:pm??o.discountPrice,fields:{...(o.fields||{}),...(it.fields||{})},additionalTime:o.additionalTime||0,idInMarketplace:String(it.novo_id),skuInMarketplace:o.skuInMarketplace};
        const r=await fetch(`${base}/skus/${it.sku_id}/marketplaces/${it.offer_id}`,{method:'PUT',headers:H,body:JSON.stringify(bd)}); const t=await r.text();
        let novo=null; try{novo=JSON.parse(t).idInMarketplace;}catch{}
        await c.queryObject({text:`INSERT INTO anymarket_reenvio_log (sku_id,offer_id,http,resposta) VALUES ($1,$2,$3,$4)`,args:[String(it.sku_id),String(it.offer_id),r.status,('mover '+o.idInMarketplace+'->'+it.novo_id+' '+t).slice(0,400)]});
        let fx=null,px=null; try{const jj=JSON.parse(t);fx=jj.fields;px=jj.price;}catch{}
        out.push({...it,acc:o.idAccount,http:r.status,antes:o.idInMarketplace,agora:novo,preco:px,fields:fx,t:r.status>=300?t.slice(0,300):undefined}); continue;
      }
      if(b.acao==='pausar'||b.acao==='ativar'){
        const st=b.acao==='pausar'?'PAUSED':'ACTIVE'; const tent:any[]=[];
        for(const [m,p,bd] of [['PUT',`/skus/${it.sku_id}/marketplaces/${it.offer_id}`,{price:o.price,discountPrice:o.discountPrice,fields:o.fields||{},additionalTime:o.additionalTime||0,publicationStatus:st,status:st}]] as any){
          const r=await fetch(base+p,{method:m,headers:H,body:JSON.stringify(bd)}); const t=await r.text(); let ps=null; try{ps=JSON.parse(t).publicationStatus;}catch{}
          tent.push({m,p,http:r.status,ps,t:t.slice(0,200)});
          await c.queryObject({text:`INSERT INTO anymarket_reenvio_log (sku_id,offer_id,http,resposta) VALUES ($1,$2,$3,$4)`,args:[String(it.sku_id),String(it.offer_id),r.status,(b.acao+' '+t).slice(0,400)]});
          if(r.status<300) break;
        }
        out.push({...it,acc:o.idAccount,antes:o.publicationStatus,tent}); continue;
      }
      const novoP=Number(it.price)>0?Math.round(Number(it.price)*100)/100:null;
      const body:any={price:novoP??o.price,discountPrice:novoP??o.discountPrice,fields:o.fields||{},additionalTime:o.additionalTime||0};
      if(it.attributes&&typeof it.attributes==='object') body.attributes={...(o.attributes||{}),...it.attributes};
      const r=await fetch(`${base}/skus/${it.sku_id}/marketplaces/${it.offer_id}`,{method:'PUT',headers:H,body:JSON.stringify(body)}); const t=await r.text();
      await c.queryObject({text:`INSERT INTO anymarket_reenvio_log (sku_id,offer_id,http,resposta) VALUES ($1,$2,$3,$4)`,args:[String(it.sku_id),String(it.offer_id),r.status,t.slice(0,400)]});
      let tr=null,at=null,pr=null; try{const jj=JSON.parse(t);tr=jj.transmissionStatus;at=jj.attributes;pr=jj.price;}catch{}
      out.push({...it,ok:r.status>=200&&r.status<300,http:r.status,tr,preco_antes:o.price,preco_agora:pr,at,erro:r.status>=300?t.slice(0,300):undefined});
    }
    return J({confirmar:b.confirmar===true,out});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
