// ml-reputacao: leitura (somente GET) da saúde das contas do ML. GET ?secret=…
// Para cada conta em ml_conta_token devolve seller_reputation (cor, nível, métricas de reclamação/atraso/cancelamento),
// perguntas sem resposta, reclamações abertas e contagem de anúncios por status.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const J=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:{'Content-Type':'application/json'}});
Deno.serve(async(req)=>{
  const u=new URL(req.url); const c=new Client(DB); await c.connect();
  try{
    const app=(await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if(!app||u.searchParams.get('secret')!==app.state_secret) return J({error:'secret'},403);
    const toks=(await c.queryObject`SELECT ml_user_id, nickname, access_token FROM ml_conta_token`).rows as any[];
    const out:any[]=[];
    if(u.searchParams.get('varredura')){
      const conta=u.searchParams.get('conta');
      for(const t of toks){
        if(conta&&t.nickname!==conta) continue;
        const H={headers:{Authorization:'Bearer '+t.access_token}};
        const ids:string[]=[]; let scroll='';
        for(let i=0;i<60;i++){ const r=await fetch(`https://api.mercadolibre.com/users/${t.ml_user_id}/items/search?status=active&search_type=scan&limit=100${scroll?'&scroll_id='+scroll:''}`,H); if(r.status!==200) break; const j:any=await r.json(); if(!(j.results||[]).length) break; ids.push(...j.results); scroll=j.scroll_id; }
        const ini=+(u.searchParams.get('ini')||0), fim=+(u.searchParams.get('fim')||99999); ids.sort(); const todos=ids.length; ids.splice(0,ini); ids.splice(fim-ini);
        const itens:any[]=[]; const falhas:string[]=[];
        for(let i=0;i<ids.length;i+=20){ let r:any=null; for(let k=0;k<4;k++){ r=await fetch(`https://api.mercadolibre.com/items?ids=${ids.slice(i,i+20).join(',')}&attributes=id,title,price,available_quantity,sold_quantity,attributes,catalog_listing,variations`,H); if(r.status===200) break; await new Promise(z=>setTimeout(z,1500*(k+1))); } if(r.status!==200){ falhas.push(...ids.slice(i,i+20)); continue; } const j:any=await r.json(); for(const x of j){ const b=x.body||{}; const at=(k:string)=>(b.attributes||[]).find((a:any)=>a.id===k)?.value_name??null; itens.push({id:b.id,titulo:b.title,preco:b.price,estoque:b.available_quantity,vendidos:b.sold_quantity,sku:at('SELLER_SKU'),unidades:at('UNITS_PER_PACK'),catalogo:b.catalog_listing,nvar:(b.variations||[]).length}); } }
        const q=await fetch(`https://api.mercadolibre.com/questions/search?seller_id=${t.ml_user_id}&status=UNANSWERED&api_version=4&limit=50`,H); const qj:any=q.status===200?await q.json():{};
        out.push({conta:t.nickname,total:todos,lidos:ids.length,falhas,itens,perguntas:(qj.questions||[]).map((x:any)=>({item:x.item_id,data:x.date_created,texto:x.text}))});
      }
      return J({out});
    }
    if(u.searchParams.get('claims')){
      for(const t of toks){
        if(u.searchParams.get('conta')&&t.nickname!==u.searchParams.get('conta')) continue;
        const H={headers:{Authorization:'Bearer '+t.access_token}};
        const cs:any[]=[]; let st0:any=null;
        for(let off=0;off<Number(u.searchParams.get('max')||200);off+=50){ const r=await fetch(`https://api.mercadolibre.com/post-purchase/v1/claims/search?player_role=respondent&player_user_id=${t.ml_user_id}&limit=50&offset=${off}&sort=date_created:desc`,H); st0=r.status; if(r.status!==200){ st0=[r.status,(await r.text()).slice(0,200)]; break;} const j:any=await r.json(); cs.push(...(j.data||[])); if((j.data||[]).length<50) break; }
        const rs:Record<string,any>={};
        for(const x of cs){ if(!rs[x.reason_id]){ const r=await fetch(`https://api.mercadolibre.com/post-purchase/v1/claims/reasons/${x.reason_id}`,H); const b:any=r.status===200?await r.json():{}; rs[x.reason_id]=[b.name,b.detail,b.flow].filter(Boolean).join(' | '); } }
        const desde=u.searchParams.get('desde')||'2026-10-09'; cs.sort((a:any,b:any)=>a.date_created<b.date_created?1:-1); const cs2=cs.filter((x:any)=>x.date_created>=desde); cs.length=0; cs.push(...cs2);
        const it:Record<string,any>={};
        for(const x of cs){ if(x.date_created<desde) continue;
          let oid=x.resource_id;
          if(x.resource==='pack'||x.resource==='shipment'){ const p=await fetch(`https://api.mercadolibre.com/${x.resource==='pack'?'packs':'shipments'}/${x.resource_id}`,H); if(p.status===200){ const pj:any=await p.json(); oid=(pj.orders||[])[0]?.id||pj.order_id||oid; } }
          const r=await fetch(`https://api.mercadolibre.com/orders/${oid}`,H); if(r.status===200){ const o:any=await r.json(); const i=(o.order_items||[])[0]?.item||{}; it[x.id]={item:i.id,titulo:i.title,sku:i.seller_sku,qtd:(o.order_items||[])[0]?.quantity,valor:o.total_amount}; } else it[x.id]={rec:x.resource,erro_ordem:r.status}; }
        out.push({conta:t.nickname,status:st0,claims:cs.map((x:any)=>({id:x.id,data:x.date_created,status:x.status,stage:x.stage,tipo:x.type,reason:x.reason_id,motivo:rs[x.reason_id],order:x.resource_id,resolucao:x.resolution?.reason,...(it[x.id]||{})}))});
      }
      return J({out});
    }
    for(const t of toks){
      const H={headers:{Authorization:'Bearer '+t.access_token}};
      const g=async(p:string)=>{ const r=await fetch('https://api.mercadolibre.com'+p,H); let b:any=null; try{b=await r.json();}catch{} return {s:r.status,b}; };
      const us=await g(`/users/${t.ml_user_id}`);
      const cnt=async(st:string)=>{ const r=await g(`/users/${t.ml_user_id}/items/search?status=${st}&limit=1`); return r.b?.paging?.total??null; };
      const q=await g(`/questions/search?seller_id=${t.ml_user_id}&status=UNANSWERED&api_version=4&limit=1`);
      const cl=await g(`/post-purchase/v1/claims/search?status=opened&limit=1`);
      const rep=us.b?.seller_reputation||{};
      out.push({conta:t.nickname,user:String(t.ml_user_id),nivel:rep.level_id,power_seller:rep.power_seller_status,
        metricas:rep.metrics,transacoes:rep.transactions,
        perguntas_sem_resposta:q.b?.total??q.s,reclamacoes_abertas:cl.b?.paging?.total??cl.s,
        anuncios:{active:await cnt('active'),paused:await cnt('paused'),under_review:await cnt('under_review'),inactive:await cnt('inactive')}});
    }
    return J({out});
  }catch(e){ return J({error:String(e).slice(0,300)},500);} finally{ await c.end(); }
});
