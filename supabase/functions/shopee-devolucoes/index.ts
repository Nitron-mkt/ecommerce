// shopee-devolucoes: LEITURA das devoluções/reembolsos da Shopee (v2.returns.get_return_list), em janelas de 15 dias.
// GET ?secret=…&shop=704493455&ini=2026-11-01&fim=2026-12-09 → [{return_sn, order_sn, criado, status, motivo, texto, valor, itens:[{sku, nome, qtd, preco}]}]
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const J=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
async function hmac(key:string,msg:string){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);const s=await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(msg));return Array.from(new Uint8Array(s)).map(b=>b.toString(16).padStart(2,'0')).join('');}
Deno.serve(async(req)=>{
  const u=new URL(req.url); const c=new Client(DB); await c.connect();
  try{
    const app1=(await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if(!app1||u.searchParams.get('secret')!==app1.state_secret) return J({error:'secret'},403);
    const sid=u.searchParams.get('shop')||'704493455';
    const tok=(await c.queryObject({text:`SELECT access_token, loja, COALESCE((raw->>'app')::int, CASE WHEN shop_id='704493455' THEN 1 ELSE 2 END) app_id FROM shopee_conta_token WHERE shop_id=$1`,args:[sid]})).rows[0] as any;
    if(!tok?.access_token) return J({error:'sem token p/ shop '+sid},400);
    const app=(await c.queryObject({text:`SELECT partner_id, partner_key, host FROM shopee_oauth_app WHERE id=$1`,args:[tok.app_id]})).rows[0] as any;
    const host=(app.host||'https://partner.shopeemobile.com').replace(/\/$/,''); const pid=String(app.partner_id); const at=tok.access_token;
    const call=async(path:string,extra:string)=>{ const ts=Math.floor(Date.now()/1000); const sign=await hmac(String(app.partner_key),pid+path+ts+at+sid); const r=await fetch(`${host}${path}?partner_id=${pid}&timestamp=${ts}&access_token=${at}&shop_id=${sid}&sign=${sign}${extra}`); return await r.json().catch(()=>({})); };
    const ini=Math.floor(new Date((u.searchParams.get('ini')||'2026-11-01')+'T00:00:00-03:00').getTime()/1000);
    const fim=Math.floor(new Date((u.searchParams.get('fim')||new Date().toISOString().slice(0,10))+'T23:59:59-03:00').getTime()/1000);
    const out:any[]=[]; const erros:any[]=[];
    for(let a=ini;a<fim;a+=15*86400){
      const b=Math.min(fim,a+15*86400-1);
      for(let p=0;p<50;p++){
        const j:any=await call('/api/v2/returns/get_return_list',`&page_no=${p}&page_size=100&create_time_from=${a}&create_time_to=${b}`);
        if(j.error){ erros.push({janela:a,error:j.error,msg:j.message}); break; }
        const L=j.response?.return||[];
        for(const r of L) out.push({return_sn:r.return_sn,order_sn:r.order_sn,criado:new Date(r.create_time*1000).toISOString(),status:r.status,motivo:r.reason,texto:r.text_reason,
          valor:r.refund_amount,tipo:r.return_refund_type||r.negotiation?.negotiation_status,solucao:r.return_solution,
          itens:(r.item||[]).map((i:any)=>({sku:i.variation_sku||i.item_sku,item_sku:i.item_sku,nome:i.name,qtd:i.amount,preco:i.item_price}))});
        if(!j.response?.more) break;
      }
    }
    return J({shop:sid,loja:tok.loja,n:out.length,erros,out});
  }catch(e){ return J({error:String(e).slice(0,300)},500);} finally{ await c.end(); }
});
