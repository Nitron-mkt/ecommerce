// ml-republicar: publica de novo, NA MESMA CONTA, um anúncio do ML bloqueado, trocando a categoria (o ML não deixa mudar categoria de anúncio bloqueado).
// Copia título, preço, estoque, fotos, atributos (inclui SELLER_SKU), tipo de anúncio, frete e garantia. Não encerra o antigo.
// POST {secret, senha, item_id, category_id, attributes_extra?:[{id,value_name|value_id}], confirmar?}
//   sem confirmar = valida no ML (/items/validate) e devolve o payload; confirmar:true = publica (POST /items). Log em ml_item_attr_log.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const ML='https://api.mercadolibre.com';
const J=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
async function sha(s:string){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
Deno.serve(async(req)=>{
  const c=new Client(DB); await c.connect();
  try{
    const b=await req.json().catch(()=>({}));
    const app=(await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if(!app||b.secret!==app.state_secret) return J({error:'secret'},403);
    const conf=(await c.queryObject`SELECT senha_hash FROM comando_config WHERE id=1`).rows[0] as any;
    if(conf?.senha_hash && await sha(String(b.senha||''))!==conf.senha_hash) return J({error:'senha'},401);
    if(!b.item_id||!b.category_id) return J({error:'item_id e category_id'},400);
    const toks=(await c.queryObject`SELECT ml_user_id, access_token FROM ml_conta_token`).rows as any[];
    for(const t of toks){
      const H={Authorization:'Bearer '+t.access_token,'Content-Type':'application/json'};
      const g=await fetch(`${ML}/items/${b.item_id}?include_attributes=all`,{headers:H}); if(g.status!==200) continue;
      const it:any=await g.json(); if(String(it.seller_id)!==String(t.ml_user_id)) continue;
      if(it.status==='active') return J({error:'anúncio está ATIVO; republicar é só para bloqueado/pausado'},409);
      const extra=Array.isArray(b.attributes_extra)?b.attributes_extra:[];
      const ids=new Set(extra.map((a:any)=>a.id));
      const attrs=(it.attributes||[]).filter((a:any)=>a.id&&!ids.has(a.id)&&(a.value_name!=null||a.value_id!=null)).map((a:any)=>a.value_id?{id:a.id,value_id:a.value_id}:{id:a.id,value_name:a.value_name}).concat(extra);
      const payload:any={family_name:it.family_name||it.title,category_id:String(b.category_id),price:it.price,currency_id:it.currency_id||'BRL',available_quantity:Math.max(1,it.available_quantity||1),buying_mode:'buy_it_now',listing_type_id:it.listing_type_id||'gold_special',condition:it.condition||'new',
        pictures:(it.pictures||[]).map((p:any)=>({source:p.secure_url||p.url})).filter((p:any)=>p.source),attributes:attrs,sale_terms:it.sale_terms||[]};
      if(it.shipping) payload.shipping={mode:it.shipping.mode||'me2',local_pick_up:false,free_shipping:!!it.shipping.free_shipping};
      const resumo={de:b.item_id,status:it.status,categoria_antiga:it.category_id,categoria_nova:payload.category_id,titulo:it.title,family_name:payload.family_name,preco:it.price,estoque:payload.available_quantity,n_fotos:payload.pictures.length,n_attrs:attrs.length};
      if(b.confirmar!==true){
        const v=await fetch(`${ML}/items/validate`,{method:'POST',headers:H,body:JSON.stringify(payload)}); const vt=await v.text();
        return J({modo:'validacao',valido:v.status===204,http:v.status,erros:v.status===204?undefined:(()=>{try{return JSON.parse(vt);}catch{return vt.slice(0,600);}})(),resumo});
      }
      const r=await fetch(`${ML}/items`,{method:'POST',headers:H,body:JSON.stringify(payload)}); const tx=await r.text(); let j:any=null; try{j=JSON.parse(tx);}catch{}
      await c.queryObject(`CREATE TABLE IF NOT EXISTS ml_item_attr_log (id bigserial primary key, item_id text, attrs jsonb, http int, resposta text, em timestamptz default now())`);
      await c.queryObject({text:`INSERT INTO ml_item_attr_log (item_id,attrs,http,resposta) VALUES ($1,$2,$3,$4)`,args:[b.item_id,JSON.stringify({republicar:resumo,novo:j?.id}),r.status,tx.slice(0,400)]});
      const ok=r.status>=200&&r.status<300;
      return J({ok,http:r.status,novo_mlb:ok?j.id:undefined,status:ok?j.status:undefined,permalink:ok?j.permalink:undefined,resumo,erro:ok?undefined:(j||tx.slice(0,600))});
    }
    return J({error:'anúncio não encontrado nas contas'},404);
  }catch(e){ return J({error:String(e).slice(0,300)},500);} finally{ await c.end(); }
});
