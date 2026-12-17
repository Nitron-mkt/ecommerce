// ml-get: proxy SOMENTE LEITURA (GET) da API do Mercado Livre, sem expor token.
// GET ?secret=…&conta=<ml_user_id|nickname>&path=/users/{uid}/items/search?status=active   ({uid} é trocado pelo id da conta)
// Só caminhos da lista PERMITIDO. Nada de escrita.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const J=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
const PERMITIDO=['/users/','/items','/orders/','/shipments/','/questions/','/post-purchase/','/sites/','/categories/','/marketplace/','/seller-promotions/','/user-products/','/inventories/','/stock/','/reputation/','/visits/','/advertising/','/catalog_','/products/','/highlights/','/trends/','/moderations/','/quality/'] ;
Deno.serve(async(req)=>{
  if(req.method!=='GET') return J({error:'só GET'},405);
  const u=new URL(req.url); const c=new Client(DB); await c.connect();
  try{
    const app=(await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if(!app||u.searchParams.get('secret')!==app.state_secret) return J({error:'secret'},403);
    const conta=String(u.searchParams.get('conta')||'');
    const toks=(await c.queryObject`SELECT ml_user_id::text AS uid, nickname, access_token FROM ml_conta_token`).rows as any[];
    const t=toks.find(x=>x.uid===conta||String(x.nickname||'').toUpperCase()===conta.toUpperCase());
    if(!t) return J({error:'conta',contas:toks.map(x=>({uid:x.uid,nickname:x.nickname}))},400);
    let path=String(u.searchParams.get('path')||'').replaceAll('{uid}',t.uid);
    if(!path.startsWith('/')||path.includes('..')||!PERMITIDO.some(p=>path.startsWith(p))) return J({error:'path não permitido',permitido:PERMITIDO},400);
    const r=await fetch('https://api.mercadolibre.com'+path,{headers:{Authorization:'Bearer '+t.access_token,'api-version':u.searchParams.get('api_version')||'1'}});
    const txt=await r.text(); let body:any; try{body=JSON.parse(txt);}catch{body=txt.slice(0,2000);}
    return J({http:r.status,conta:t.nickname,body});
  }catch(e){ return J({error:String(e).slice(0,300)},500); } finally{ await c.end(); }
});
