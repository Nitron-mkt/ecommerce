// hub-shopee: SAC da Shopee para a cabine (chat, avaliacoes, devolucoes). Auth x-hub-key. Tokens ficam no servidor.
// ?r=sac&aba=chat|avaliacoes|devolucoes&loja=todas|Nitron|Mundo UD -> SO LEITURA (resumo das 2 contas + lista da aba)
// POST ?r=responder {tipo:'chat'|'avaliacao', loja, alvo, texto, confirmar} -> SO COM CLIQUE + CONFIRMACAO. Sem confirmar = previa (nada e enviado).
//   chat: POST /api/v2/sellerchat/send_message (to_id=alvo) | avaliacao: POST /api/v2/product/reply_comment (comment_id=alvo). Log em shopee_sac_log.
// Devolucoes: so leitura (aceitar/contestar mexe em dinheiro -> feito no Seller Center).
// ?r=sondar -> diagnostico das APIs liberadas
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
async function hmacHex(key:string,msg:string){ const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']); const s=await crypto.subtle.sign('HMAC',k,new TextEncoder().encode(msg)); return Array.from(new Uint8Array(s)).map(b=>b.toString(16).padStart(2,'0')).join(''); }
function cliente(t:any){
  const host=(t.host||'https://partner.shopeemobile.com').replace(/\/$/,'');
  return async(path:string,extra='',method='GET',body?:any)=>{ const ts=Math.floor(Date.now()/1000); const sign=await hmacHex(String(t.partner_key),String(t.partner_id)+path+ts+t.access_token+t.shop_id);
    try{ const r=await fetch(`${host}${path}?partner_id=${t.partner_id}&timestamp=${ts}&access_token=${t.access_token}&shop_id=${t.shop_id}&sign=${sign}${extra}`,{method,headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
      const tx=await r.text(); let d:any=null; try{ d=JSON.parse(tx.replace(/":\s*(\d{16,})/g,'":"$1"')); }catch(_){ d={raw:tx.slice(0,200)}; } return {http:r.status,d}; }catch(e){ return {http:0,d:{erro:String(e).slice(0,80)}}; } };
}
const ABERTA=['REQUESTED','PROCESSING','JUDGING','SELLER_DISPUTE','ACCEPTED_PENDING'];
const MOTIVO:Record<string,string>={NOT_RECEIPT:'Não recebeu',DAMAGED_OTHERS:'Chegou danificado',DAMAGED_PRODUCT:'Chegou danificado',WRONG_ITEM:'Item errado',ITEM_MISSING:'Faltou item',DIFFERENT_DESCRIPTION:'Diferente do anúncio',DESCRIPTION_DIFF:'Diferente do anúncio',CHANGE_MIND:'Desistiu',MUTUAL_AGREE:'Acordo',ITEM_DAMAGED:'Chegou danificado',FUNCTIONAL_DMG:'Defeito',DEFECTIVE:'Defeito',USED:'Produto usado',WRONG_SIZE:'Tamanho errado',PHYSICAL_DMG:'Avaria física',ITEM_WRONGDAMAGED:'Errado ou danificado',NONRECEIPT:'Não recebeu'};
const STATUS:Record<string,string>={REQUESTED:'Aguardando você',PROCESSING:'Em andamento',JUDGING:'Em análise da Shopee',SELLER_DISPUTE:'Em disputa',ACCEPTED:'Aceita',CANCELLED:'Cancelada',CLOSED:'Encerrada',REFUND_PAID:'Reembolsada'};
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const r=u.searchParams.get('r')||'sac'; const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||req.headers.get('x-hub-key')!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    const sh=(await c.queryObject`SELECT t.shop_id::text shop_id, t.loja, t.access_token, a.partner_id, a.partner_key, a.host FROM shopee_conta_token t JOIN shopee_oauth_app a ON a.id=COALESCE((t.raw->>'app')::int, CASE WHEN t.shop_id='704493455' THEN 1 ELSE 2 END) WHERE t.access_token IS NOT NULL ORDER BY t.loja`).rows as any[];
    const now=Math.floor(Date.now()/1000);

    if(r==='sac'){
      const aba=u.searchParams.get('aba')||'chat'; const lojaF=u.searchParams.get('loja')||'todas';
      const alvo=lojaF==='todas'?sh:sh.filter(t=>t.loja===lojaF);
      // resumo (as 2 contas): chat nao lido + devolucoes abertas (15 dias)
      const resumo=await Promise.all(sh.map(async(t:any)=>{ const call=cliente(t);
        const [un,rt]=await Promise.all([call('/api/v2/sellerchat/get_unread_conversation_count'), call('/api/v2/returns/get_return_list',`&page_no=0&page_size=50&create_time_from=${now-15*86400}&create_time_to=${now}`)]);
        const rets=rt.d?.response?.return||[];
        return {loja:t.loja, chat_nao_lidas:un.d?.response?.total_unread_count??null, devolucoes_abertas:rets.filter((x:any)=>ABERTA.includes(x.status)).length, devolucoes_15d:rets.length, erro:un.d?.error||rt.d?.error||null}; }));
      let itens:any[]=[]; const avisos:string[]=[];
      if(aba==='chat'){
        for(const t of alvo){ const call=cliente(t);
          const cv=await call('/api/v2/sellerchat/get_conversation_list','&direction=latest&type=unread&page_size=25');
          if(cv.d?.error){ avisos.push(`${t.loja}: ${cv.d.error} ${cv.d.message||''}`); continue; }
          for(const x of cv.d?.response?.conversations||[]){
            const lc=x.latest_message_content||{}; const ts=Number(x.last_message_timestamp||0);
            itens.push({loja:t.loja, conversa:String(x.conversation_id), cliente_id:String(x.to_id), cliente:x.to_name, nao_lidas:x.unread_count, tipo:x.latest_message_type, texto:lc.text||(x.latest_message_type&&x.latest_message_type!=='text'?`[${x.latest_message_type}]`:''), quando: ts>1e15? new Date(ts/1e6).toISOString() : ts>1e12? new Date(ts).toISOString() : ts? new Date(ts*1000).toISOString():null});
          }
        }
        itens.sort((a,b)=>String(b.quando).localeCompare(String(a.quando)));
      } else if(aba==='avaliacoes'){
        for(const t of alvo){ const call=cliente(t); let cursor=''; const lista:any[]=[];
          for(let pg=0;pg<3;pg++){ const cm=await call('/api/v2/product/get_comment',`&cursor=${encodeURIComponent(cursor)}&page_size=100`); if(cm.d?.error){ avisos.push(`${t.loja}: ${cm.d.error}`); break; }
            const rr=cm.d?.response||{}; lista.push(...(rr.item_comment_list||[])); if(!rr.more||!rr.next_cursor) break; cursor=rr.next_cursor; }
          // sem resposta do vendedor e com algo a responder: nota baixa ou texto escrito
          const pend=lista.filter((x:any)=>!x.comment_reply?.reply && !x.hidden && (Number(x.rating_star)<=3 || String(x.comment||'').trim().length>0));
          for(const x of pend) itens.push({loja:t.loja, comentario:String(x.comment_id), item_id:String(x.item_id), pedido:x.order_sn, cliente:x.buyer_username, nota:Number(x.rating_star), texto:x.comment||'', quando:x.create_time?new Date(x.create_time*1000).toISOString():null, fotos:(x.media?.image_url_list||[]).length});
        }
        const ids=[...new Set(itens.map(x=>x.item_id))];
        if(ids.length){ const nomes=(await c.queryObject({text:`SELECT item_id::text id, nome, referencia FROM shopee_produto WHERE item_id::text = ANY($1)`,args:[ids]})).rows as any[]; const m:Record<string,any>={}; for(const n of nomes) m[n.id]=n; for(const x of itens){ x.produto=m[x.item_id]?.nome||null; x.referencia=m[x.item_id]?.referencia||null; } }
        itens.sort((a,b)=>(a.nota-b.nota)||String(b.quando).localeCompare(String(a.quando)));
      } else {
        for(const t of alvo){ const call=cliente(t);
          const rt=await call('/api/v2/returns/get_return_list',`&page_no=0&page_size=50&create_time_from=${now-15*86400}&create_time_to=${now}`);
          if(rt.d?.error){ avisos.push(`${t.loja}: ${rt.d.error}`); continue; }
          for(const x of rt.d?.response?.return||[]) itens.push({loja:t.loja, devolucao:x.return_sn, pedido:x.order_sn, status:x.status, status_txt:STATUS[x.status]||x.status, aberta:ABERTA.includes(x.status), motivo:MOTIVO[x.reason]||x.reason, texto:x.text_reason||'', valor:Number(x.refund_amount)||0, cliente:x.user?.username||null, prazo:x.due_date?new Date(x.due_date*1000).toISOString():null, quando:x.create_time?new Date(x.create_time*1000).toISOString():null, fotos:(x.image||[]).length, videos:(x.buyer_videos||[]).length, itens:(x.item||[]).map((i:any)=>({nome:i.name, qtd:i.amount, sku:i.item_sku||i.variation_sku||null}))});
        }
        itens.sort((a,b)=>(Number(b.aberta)-Number(a.aberta))||String(b.quando).localeCompare(String(a.quando)));
      }
      return J({aba, resumo, itens:itens.slice(0,80), total:itens.length, avisos});
    }

    if(r==='responder'){
      if(req.method!=='POST') return J({error:'use POST'},405);
      const b=await req.json().catch(()=>({}));
      const t=sh.find(x=>x.loja===b.loja); if(!t) return J({error:'loja'},400);
      const texto=String(b.texto||'').trim(); if(texto.length<2) return J({error:'texto', msg:'Escreva a resposta.'},400);
      if(b.tipo==='avaliacao' && texto.length>500) return J({error:'texto', msg:'A Shopee aceita até 500 caracteres na resposta da avaliação.'},400);
      if(!b.alvo) return J({error:'alvo'},400);
      if(b.confirmar!==true) return J({previa:true, loja:t.loja, tipo:b.tipo, alvo:String(b.alvo), texto});
      const call=cliente(t); let res:any;
      if(b.tipo==='chat') res=await call('/api/v2/sellerchat/send_message','', 'POST', {to_id:Number(b.alvo), message_type:'text', content:{text:texto}});
      else if(b.tipo==='avaliacao') res=await call('/api/v2/product/reply_comment','', 'POST', {comment_list:[{comment_id:Number(b.alvo), comment:texto}]});
      else return J({error:'tipo'},400);
      const ok=res.http>=200&&res.http<300&&!res.d?.error && !(res.d?.response?.result_list||[]).some((x:any)=>x.fail_error);
      await c.queryObject(`CREATE TABLE IF NOT EXISTS shopee_sac_log (id bigserial primary key, loja text, tipo text, alvo text, texto text, ok boolean, resposta text, em timestamptz default now())`);
      await c.queryObject({text:`INSERT INTO shopee_sac_log (loja,tipo,alvo,texto,ok,resposta) VALUES ($1,$2,$3,$4,$5,$6)`,args:[t.loja,b.tipo,String(b.alvo),texto,ok,JSON.stringify(res.d).slice(0,500)]});
      return J({ok, http:res.http, erro:ok?null:(res.d?.message||res.d?.error||JSON.stringify(res.d?.response||{}).slice(0,200))});
    }

    if(r==='sondar'){
      const out=await Promise.all(sh.map(async(t:any)=>{ const call=cliente(t);
        const resumo=(x:any)=>({http:x.http, error:x.d?.error||null, msg:(x.d?.message||'').slice(0,120), amostra:JSON.stringify(x.d?.response||x.d||{}).slice(0,600)});
        const [chat,com]=await Promise.all([call('/api/v2/sellerchat/get_conversation_list','&direction=latest&type=unread&page_size=2'), call('/api/v2/product/get_comment','&cursor=&page_size=3')]);
        return {loja:t.loja, chat:resumo(chat), avaliacoes:resumo(com)}; }));
      return J({contas:out});
    }
    return J({error:'rota'},404);
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
