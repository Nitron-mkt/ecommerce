// shopee-pausar: pausa (unlist) ou reativa anúncios da Shopee.
// POST ?secret=…  body {senha, shop:"426417349", item_ids:[…], unlist:true}
// estoque: body {senha, shop, acao:'estoque', item_id, modelos:[{model_id, estoque}]}  (zera/ajusta estoque de variações SEM vínculo no Anymarket)
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
async function hmac(key:string,msg:string){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);const s=await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(msg));return Array.from(new Uint8Array(s)).map(b=>b.toString(16).padStart(2,'0')).join('');}
async function sha(s:string){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
const J=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
Deno.serve(async(req)=>{
  const u=new URL(req.url); const c=new Client(DB); await c.connect();
  try{
    const app1=(await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if(!app1||u.searchParams.get('secret')!==app1.state_secret) return J({error:'secret'},403);
    if(req.method!=='POST') return J({error:'POST'},405);
    const b=await req.json().catch(()=>({}));
    const conf=(await c.queryObject`SELECT senha_hash FROM comando_config WHERE id=1`).rows[0] as any;
    if(!conf?.senha_hash || await sha(String(b.senha||''))!==conf.senha_hash) return J({error:'senha'},401);
    if(b.acao==='estoque'){
      const sid=String(b.shop||''); const iid=Number(b.item_id); const mods=(b.modelos||[]).filter((m:any)=>Number(m.model_id)>0&&Number(m.estoque)>=0);
      if(!sid||!iid||!mods.length) return J({error:'shop, item_id e modelos obrigatórios'},400);
      const tk=(await c.queryObject({text:`SELECT access_token, COALESCE((raw->>'app')::int, CASE WHEN shop_id='704493455' THEN 1 ELSE 2 END) app_id FROM shopee_conta_token WHERE shop_id=$1`,args:[sid]})).rows[0] as any;
      if(!tk?.access_token) return J({error:'sem token'},400);
      const ap=(await c.queryObject({text:`SELECT partner_id, partner_key, host FROM shopee_oauth_app WHERE id=$1`,args:[tk.app_id]})).rows[0] as any;
      const hst=(ap.host||'https://partner.shopeemobile.com').replace(/\/$/,''); const path='/api/v2/product/update_stock'; const ts=Math.floor(Date.now()/1000);
      const sg=await hmac(String(ap.partner_key),String(ap.partner_id)+path+ts+tk.access_token+sid);
      const r=await fetch(`${hst}${path}?partner_id=${ap.partner_id}&timestamp=${ts}&access_token=${tk.access_token}&shop_id=${sid}&sign=${sg}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item_id:iid,stock_list:mods.map((m:any)=>({model_id:Number(m.model_id),seller_stock:[{stock:Number(m.estoque)}]}))})});
      const o=await r.json().catch(()=>({}));
      for(const m of (o.response?.success_list||[])) await c.queryObject({text:`UPDATE shopee_modelo SET estoque=$1, atualizado_em=now() WHERE model_id=$2`,args:[Number(mods.find((x:any)=>Number(x.model_id)===Number(m.model_id))?.estoque??0),m.model_id]});
      return J({http:r.status,ok:o.response?.success_list||[],falhas:o.response?.failure_list||[],error:o.error||null,message:o.message||null});
    }
    const sid=String(b.shop||''); const ids=(b.item_ids||[]).map((x:any)=>Number(x)).filter((x:number)=>x>0);
    const unlist=b.unlist!==false;
    if(!sid||!ids.length||ids.length>20) return J({error:'shop e item_ids (1-20) obrigatórios'},400);
    const tok=(await c.queryObject({text:`SELECT access_token, COALESCE((raw->>'app')::int, CASE WHEN shop_id='704493455' THEN 1 ELSE 2 END) app_id FROM shopee_conta_token WHERE shop_id=$1`,args:[sid]})).rows[0] as any;
    if(!tok?.access_token) return J({error:'sem token'},400);
    const app=(await c.queryObject({text:`SELECT partner_id, partner_key, host FROM shopee_oauth_app WHERE id=$1`,args:[tok.app_id]})).rows[0] as any;
    const host=(app.host||'https://partner.shopeemobile.com').replace(/\/$/,''); const pid=String(app.partner_id); const at=tok.access_token;
    const path='/api/v2/product/unlist_item'; const ts=Math.floor(Date.now()/1000);
    const sign=await hmac(String(app.partner_key),pid+path+ts+at+sid);
    const r=await fetch(`${host}${path}?partner_id=${pid}&timestamp=${ts}&access_token=${at}&shop_id=${sid}&sign=${sign}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({item_list:ids.map((i:number)=>({item_id:i,unlist}))})});
    const out=await r.json().catch(()=>({}));
    const ok=(out.response?.success_list||[]).map((x:any)=>x.item_id);
    if(ok.length) await c.queryObject({text:`UPDATE shopee_produto SET status=$1, atualizado_em=now() WHERE item_id = ANY($2::bigint[])`,args:[unlist?'UNLIST':'NORMAL',ok]});
    return J({http:r.status,ok,falhas:out.response?.failure_list||[],error:out.error||null,message:out.message||null});
  } finally { await c.end(); }
});
