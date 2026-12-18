// ml-item-editar: corrige UM anúncio do ML (categoria, título, atributos, fotos). NÃO mexe em preço nem estoque; status só via acao encerrar.
// POST {secret, senha, item_id, confirmar?, patch:{category_id?, title?, attributes?:[{id,value_name|value_id}], pictures?:[{source}|{id}]}}
// POST {secret, senha, item_id, acao:'encerrar', incluir_ativos?, confirmar} → status closed (não exclui; ativo só com incluir_ativos:true)
// sem confirmar = prévia (valores atuais dos campos). Log em ml_item_attr_log.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const J=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
async function sha(s:string){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');}
const CAMPOS=['category_id','title','attributes','pictures'];
Deno.serve(async(req)=>{
  const c=new Client(DB); await c.connect();
  try{
    const b=await req.json().catch(()=>({}));
    const app=(await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if(!app||b.secret!==app.state_secret) return J({error:'secret'},403);
    const conf=(await c.queryObject`SELECT senha_hash FROM comando_config WHERE id=1`).rows[0] as any;
    if(conf?.senha_hash && await sha(String(b.senha||''))!==conf.senha_hash) return J({error:'senha'},401);
    const encerrar=b.acao==='encerrar';   // {acao:'encerrar', incluir_ativos?:true} → status=closed (não exclui)
    const patch=encerrar?{status:'closed'}:(b.patch||{}); const extra=encerrar?[]:Object.keys(patch).filter(k=>!CAMPOS.includes(k));
    if(!b.item_id||!Object.keys(patch).length||extra.length) return J({error:'item_id e patch só com '+CAMPOS.join(','),extra},400);
    await c.queryObject(`CREATE TABLE IF NOT EXISTS ml_item_attr_log (id bigserial primary key, item_id text, attrs jsonb, http int, resposta text, em timestamptz default now())`);
    const toks=(await c.queryObject`SELECT ml_user_id, access_token FROM ml_conta_token`).rows as any[];
    for(const t of toks){
      const H={Authorization:'Bearer '+t.access_token,'Content-Type':'application/json'};
      const g=await fetch(`https://api.mercadolibre.com/items/${b.item_id}`,{headers:H}); if(g.status!==200) continue;
      const it:any=await g.json(); if(String(it.seller_id)!==String(t.ml_user_id)) continue;
      const antes:any={status:it.status,sub_status:it.sub_status,category_id:it.category_id,title:it.title,n_fotos:(it.pictures||[]).length};
      if(encerrar&&it.status==='active'&&b.incluir_ativos!==true) return J({error:'anúncio ATIVO: mande incluir_ativos:true para encerrar',antes},409);
      if(encerrar&&it.status==='closed') return J({ok:true,ja_encerrado:true,antes});
      if(b.confirmar!==true) return J({modo:'previa',antes,patch});
      const r=await fetch(`https://api.mercadolibre.com/items/${b.item_id}`,{method:'PUT',headers:H,body:JSON.stringify(patch)}); const tx=await r.text();
      await c.queryObject({text:`INSERT INTO ml_item_attr_log (item_id,attrs,http,resposta) VALUES ($1,$2,$3,$4)`,args:[b.item_id,JSON.stringify(patch),r.status,tx.slice(0,400)]});
      let j:any=null; try{j=JSON.parse(tx);}catch{}
      return J({ok:r.status===200,http:r.status,antes,depois:j&&r.status===200?{status:j.status,sub_status:j.sub_status,category_id:j.category_id,title:j.title}:undefined,erro:r.status!==200?(j||tx.slice(0,400)):undefined});
    }
    return J({error:'anúncio não encontrado nas contas'},404);
  }catch(e){ return J({error:String(e).slice(0,300)},500);} finally{ await c.end(); }
});
