// shopee-campanhas: leitura (somente GET) de campanhas da Shopee — descontos, cupons, flash sale, combos e Shopee Ads.
// GET ?secret=…&shop=426417349&path=/api/v2/discount/get_discount_list&q=discount_status=all%26page_no=1%26page_size=100
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const OK=new Set(['/api/v2/discount/get_discount_list','/api/v2/discount/get_discount','/api/v2/voucher/get_voucher_list','/api/v2/voucher/get_voucher',
 '/api/v2/shop_flash_sale/get_shop_flash_sale_list','/api/v2/shop_flash_sale/get_shop_flash_sale_items','/api/v2/bundle_deal/get_bundle_deal_list',
 '/api/v2/add_on_deal/get_add_on_deal_list','/api/v2/ads/get_all_cpc_ads_daily_performance','/api/v2/ads/get_product_level_campaign_id_list',
 '/api/v2/ads/get_product_campaign_daily_performance','/api/v2/ads/get_total_balance','/api/v2/ams/get_performance','/api/v2/sellerchat/get_conversation_list','/api/v2/sellerchat/get_unread_conversation_count','/api/v2/product/get_item_extra_info','/api/v2/product/get_item_base_info','/api/v2/product/get_model_list','/api/v2/order/get_order_list','/api/v2/order/get_order_detail']);
async function hmac(key:string,msg:string){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);const s=await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(msg));return Array.from(new Uint8Array(s)).map(b=>b.toString(16).padStart(2,'0')).join('');}
const J=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
Deno.serve(async(req)=>{
  const u=new URL(req.url); const c=new Client(DB); await c.connect();
  try{
    const app1=(await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if(!app1||u.searchParams.get('secret')!==app1.state_secret) return J({error:'secret'},403);
    const sid=u.searchParams.get('shop')||'426417349'; const path=u.searchParams.get('path')||''; const q=u.searchParams.get('q')||'';
    if(!OK.has(path)) return J({error:'path não permitido',permitidos:[...OK]},400);
    const tok=(await c.queryObject({text:`SELECT access_token, COALESCE((raw->>'app')::int, CASE WHEN shop_id='704493455' THEN 1 ELSE 2 END) app_id FROM shopee_conta_token WHERE shop_id=$1`,args:[sid]})).rows[0] as any;
    if(!tok?.access_token) return J({error:'sem token'},400);
    const app=(await c.queryObject({text:`SELECT partner_id, partner_key, host FROM shopee_oauth_app WHERE id=$1`,args:[tok.app_id]})).rows[0] as any;
    const host=(app.host||'https://partner.shopeemobile.com').replace(/\/$/,''); const pid=String(app.partner_id); const at=tok.access_token;
    const ts=Math.floor(Date.now()/1000); const sign=await hmac(String(app.partner_key),pid+path+ts+at+sid);
    const r=await fetch(`${host}${path}?partner_id=${pid}&timestamp=${ts}&access_token=${at}&shop_id=${sid}&sign=${sign}${q?'&'+q:''}`);
    return J({http:r.status,...(await r.json().catch(()=>({})))});
  } finally { await c.end(); }
});
