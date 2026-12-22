// tiktok-oauth: callback do TikTok Shop Open API. Recebe ?code=<auth_code>, troca por access_token e guarda. DB direto.
// ?diag=1&secret= mostra estado. PRECISA verify_jwt=FALSE (callback publico do TikTok, sem JWT).
// v2 (18/11/2026, spec Sankhya 013 T07): uma linha por VENDEDOR (upsert por open_id), com as lojas dele em `shops`.
// Antes o callback sobrescrevia id=1: autorizar a Mundo UD apagaria o token da loja MG. id=1 continua sendo a MG.
// v3 (22/12/2026): varios apps em tiktok_oauth_app (app privado so autoriza a propria loja: Casa Nitron = id 1, Mundo UD = outro id).
// O auth_code so vale para o app que o gerou: tenta o app de ?app=<id> (se vier) e depois os demais, ate um trocar o codigo.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!; const HOST='https://open-api.tiktokglobalshop.com';
const html=(t:string)=>new Response(`<!doctype html><meta charset=utf-8><body style="font-family:sans-serif;max-width:640px;margin:60px auto;color:#111">${t}</body>`,{headers:{'Content-Type':'text/html; charset=utf-8'}});
const esc=(s:string)=>String(s).replace(/[&<>"]/g,(ch)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'} as any)[ch]);
async function hmacHex(key:string,msg:string){ const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']); const s=await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(msg)); return Array.from(new Uint8Array(s)).map(b=>b.toString(16).padStart(2,'0')).join(''); }
async function ttShops(app:any,at:string){
  const path='/authorization/202309/shops'; const ts=String(Math.floor(Date.now()/1000));
  const sign=await hmacHex(String(app.app_secret),String(app.app_secret)+path+'app_key'+app.app_key+'timestamp'+ts+String(app.app_secret));
  const r=await fetch(`${HOST}${path}?app_key=${encodeURIComponent(app.app_key)}&timestamp=${ts}&sign=${sign}`,{headers:{'x-tts-access-token':at,'content-type':'application/json'}});
  const d=await r.json().catch(()=>null); return (d?.data?.shops||[]).map((s:any)=>({id:String(s.id),cipher:String(s.cipher),name:s.name||null,region:s.region||null,code:s.code||null}));
}
async function ttTokenExchange(appKey:string,appSecret:string,code:string){
  const url=`https://auth.tiktok-shops.com/api/v2/token/get?app_key=${encodeURIComponent(appKey)}&app_secret=${encodeURIComponent(appSecret)}&auth_code=${encodeURIComponent(code)}&grant_type=authorized_code`;
  const r=await fetch(url,{headers:{'Content-Type':'application/json'}}); const txt=await r.text(); let d:any=null; try{d=JSON.parse(txt);}catch{d=txt;} return {status:r.status,data:d};
}
Deno.serve(async(req)=>{
  const u=new URL(req.url); const code=u.searchParams.get('code')||u.searchParams.get('auth_code');
  const c=new Client(DB); await c.connect();
  try{
    const app1=(await c.queryObject`SELECT * FROM tiktok_oauth_app WHERE id=1`).rows[0] as any;
    if(u.searchParams.get('diag')==='1'){
      if(!app1||u.searchParams.get('secret')!==app1.state_secret) return new Response(JSON.stringify({error:'secret'}),{status:403});
      const apps=(await c.queryObject`SELECT id,label,app_key,service_id,(app_secret IS NOT NULL AND app_secret<>'') tem_secret,redirect_uri FROM tiktok_oauth_app ORDER BY id`).rows;
      const toks=(await c.queryObject`SELECT id,seller_name,shop_id,shops,app_key,access_expire,refresh_expire,atualizado_em FROM tiktok_oauth_token ORDER BY id`).rows;
      return new Response(JSON.stringify({apps,tokens:toks},null,2),{headers:{'Content-Type':'application/json'}});
    }
    if(!code) return html('<h2>Callback TikTok Shop — Nitron</h2><p>Pronto para receber a autorização. (Nenhum <code>code</code> recebido nesta visita — isso é normal ao abrir a URL direto.)</p>');
    const apps=(await c.queryObject`SELECT * FROM tiktok_oauth_app WHERE coalesce(app_key,'')<>'' AND coalesce(app_secret,'')<>'' ORDER BY id`).rows as any[];
    if(!apps.length) return html('<h2>Código recebido, mas falta configurar o app</h2><p>Falta cadastrar <b>app_key</b> e <b>app_secret</b> do app parceiro. Avise a TI.</p>');
    const pref=u.searchParams.get('app'); if(pref) apps.sort((a,b)=>(String(b.id)===pref?1:0)-(String(a.id)===pref?1:0));
    let app:any=null, d:any={}; const falhas:any[]=[];
    for(const a of apps){
      const ex=await ttTokenExchange(a.app_key,a.app_secret,code); const dd=ex.data?.data||{};
      if(ex.data?.code===0 && dd.access_token && dd.open_id){ app=a; d=dd; break; }
      falhas.push({app:a.label||a.id,code:ex.data?.code,message:ex.data?.message});
    }
    if(!app){
      return html('<h2>Recebi o código, mas a troca por token falhou</h2><pre style="white-space:pre-wrap;background:#f4f4f4;padding:12px;border-radius:8px">'+esc(JSON.stringify(falhas))+'</pre><p>Nada foi gravado. Tente autorizar de novo; se repetir, avise a TI.</p>');
    }
    // A doc chama de "expire_in", mas o valor costuma ser o instante (epoch em segundos). Acima de 10^9 é instante; abaixo, duração.
    const quando=(v:any)=>{ const n=Number(v); if(!n) return null; return new Date(n>1e9? n*1000 : Date.now()+n*1000).toISOString(); };
    const ae=quando(d.access_token_expire_in); const re=quando(d.refresh_token_expire_in);
    const shops=await ttShops(app,d.access_token);
    const s0=shops[0]||{};
    const r=await c.queryObject({text:`
      INSERT INTO tiktok_oauth_token (open_id,seller_name,access_token,refresh_token,access_expire,refresh_expire,raw,shops,shop_id,shop_cipher,app_key,atualizado_em)
      VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11,now())
      ON CONFLICT (open_id) WHERE open_id IS NOT NULL DO UPDATE SET seller_name=EXCLUDED.seller_name, access_token=EXCLUDED.access_token,
        refresh_token=EXCLUDED.refresh_token, access_expire=EXCLUDED.access_expire, refresh_expire=EXCLUDED.refresh_expire, raw=EXCLUDED.raw,
        shops=CASE WHEN jsonb_array_length(EXCLUDED.shops)>0 THEN EXCLUDED.shops ELSE tiktok_oauth_token.shops END,
        shop_id=COALESCE(tiktok_oauth_token.shop_id,EXCLUDED.shop_id), shop_cipher=COALESCE(tiktok_oauth_token.shop_cipher,EXCLUDED.shop_cipher),
        app_key=EXCLUDED.app_key, atualizado_em=now()
      RETURNING id`,
      args:[d.open_id,d.seller_name||null,d.access_token,d.refresh_token||null,ae,re,JSON.stringify({data:{open_id:d.open_id,seller_name:d.seller_name,granted_scopes:d.granted_scopes,seller_base_region:d.seller_base_region}}),JSON.stringify(shops),s0.id||null,s0.cipher||null,app.app_key]});
    const id=(r.rows[0] as any)?.id;
    return html('<h2>TikTok Shop conectado ✅</h2><p>App: <b>'+esc(app.label||String(app.id))+'</b> · vendedor: <b>'+esc(d.seller_name||'(sem nome)')+'</b> · registro '+esc(String(id))+'. Lojas: <b>'+esc(shops.map((s:any)=>s.name||s.id).join(', ')||'nenhuma retornada')+'</b>. Pode fechar esta aba.</p>');
  }catch(e){ return html('<h2>Erro</h2><pre>'+esc(String(e).slice(0,400))+'</pre>'); } finally{ await c.end(); }
});
