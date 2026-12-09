// hub-sac: Pedidos & SAC - perguntas nao respondidas (+ medidas do item p/ responder rapido) e reclamacoes abertas. Responder = POST /answers (gated pelo clique). Auth x-hub-key.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
async function g(url:string,tok:string){try{const r=await fetch(url,{headers:{'Authorization':'Bearer '+tok}});return r.ok?await r.json():{ERR:r.status};}catch(e){return{ERR:String(e).slice(0,30)};}}
async function post(url:string,tok:string,body:any){try{const r=await fetch(url,{method:'POST',headers:{'Authorization':'Bearer '+tok,'Content-Type':'application/json'},body:JSON.stringify(body)});const t=await r.text();let j:any=t.slice(0,240);try{j=JSON.parse(t);}catch(_){}return{status:r.status,body:j};}catch(e){return{status:0,body:String(e).slice(0,80)};}}
function attrOf(a:any[],ids:string[]){for(const id of ids){const x=(a||[]).find((y:any)=>y.id===id&&y.value_name);if(x)return x.value_name;}return null;}
function cmv(v:string|null){if(!v)return null;return /\d/.test(v)?(/cm|mm|m\b/i.test(v)?v:v+' cm'):null;}
function capOf(a:any[],t:string){const x=attrOf(a,['CAPACITY','VOLUME_CAPACITY','CAPACITY_NUMBER']);if(x)return String(x).toUpperCase().replace('LITROS','L').replace('LITRO','L');const m=String(t).match(/(\d+[.,]?\d*)\s?(litros?|l|ml)\b/i);if(m)return (m[1]+' '+m[2]).toUpperCase().replace('LITROS','L').replace('LITRO','L');return null;}
function buck(m:string){m=(m||'').toLowerCase();if(m.includes('não recebi')||m.includes('não chegou'))return 'Entrega';if(m.includes('danific')||m.includes('quebrad')||m.includes('avaria'))return 'Avaria';if(m.includes('defeito')||m.includes('qualidade'))return 'Qualidade';if(m.includes('diferente')||m.includes('não é')||m.includes('caracter'))return 'Diferente do anúncio';if(m.includes('arrepend')||m.includes('não serviu')||m.includes('não quero')||m.includes('chegou bem'))return 'Expectativa';return 'Outros';}
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const url=new URL(req.url); const r=url.searchParams.get('r')||'';
  const body=req.method==='POST'?await req.json().catch(()=>({})):{};
  const key=req.headers.get('x-hub-key')||body.hub_key||'';
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||key!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    const lojas=(await c.queryObject`SELECT loja, ml_user_id::text uid, access_token FROM ml_conta_token ORDER BY loja`).rows as any[];
    const tokOf=(lj:string)=> (lojas.find(l=>l.loja===lj)||{}).access_token;
    if(r==='sac'){
      const aba=url.searchParams.get('aba')||'perguntas'; const lojaF=url.searchParams.get('loja')||'todas';
      const alvo=lojaF==='todas'?lojas:lojas.filter(l=>l.loja===lojaF);
      // resumo (rapido): total perguntas nao respondidas + reclamacoes abertas por loja
      const resumo:any[]=[];
      for(const l of lojas){ const q=await g('https://api.mercadolibre.com/questions/search?seller_id='+l.uid+'&status=UNANSWERED&limit=1&api_version=4',l.access_token); let ra=0; const cl=await g('https://api.mercadolibre.com/post-purchase/v1/claims/search?status=opened&limit=1',l.access_token); ra=(cl&&!cl.ERR&&(cl.paging?.total??(cl.data?Math.max(cl.data.length,0):0)))||0; resumo.push({loja:l.loja, perguntas:(q&&!q.ERR&&q.total)||0, reclamacoes:ra}); }
      let perguntas:any[]=[], reclamacoes:any[]=[], total=0;
      if(aba==='perguntas'){
        for(const l of alvo){ const q=await g('https://api.mercadolibre.com/questions/search?seller_id='+l.uid+'&status=UNANSWERED&limit=25&sort=date_desc&api_version=4',l.access_token); if(q.ERR)continue; total+=q.total||0;
          const qs=(q.questions||[]);
          const enr=await Promise.all(qs.map(async(qq:any)=>{ const it=await g('https://api.mercadolibre.com/items/'+qq.item_id+'?attributes=title,permalink,attributes,price',l.access_token); const at=it&&!it.ERR?(it.attributes||[]):[]; return {loja:l.loja, id:String(qq.id), item_id:qq.item_id, titulo:it&&!it.ERR?it.title:qq.item_id, permalink:it&&!it.ERR?it.permalink:null, text:qq.text, date:qq.date_created, capac:capOf(at,it?.title||''), compr:cmv(attrOf(at,['LENGTH','PACKAGE_LENGTH','DEPTH'])), larg:cmv(attrOf(at,['WIDTH','PACKAGE_WIDTH','DIAMETER'])), alt:cmv(attrOf(at,['HEIGHT','PACKAGE_HEIGHT','TOTAL_HEIGHT']))}; })); perguntas.push(...enr); }
        perguntas.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
      } else {
        for(const l of alvo){ const cl=await g('https://api.mercadolibre.com/post-purchase/v1/claims/search?status=opened&limit=50',l.access_token); if(cl.ERR)continue; const data=(cl.data||[]).filter((x:any)=>x.resource==='order'); total+=data.length;
          for(const x of data.slice(0,30)){ const rs=await g('https://api.mercadolibre.com/post-purchase/v1/claims/reasons/'+x.reason_id,l.access_token); const o=await g('https://api.mercadolibre.com/orders/'+x.resource_id,l.access_token); const prod=(o&&!o.ERR&&(o.order_items||[])[0])?((o.order_items[0].item||{}).title||'?'):'?'; const mot=(rs&&!rs.ERR)?(rs.detail||rs.name||x.reason_id):x.reason_id; reclamacoes.push({loja:l.loja, claim_id:String(x.id), produto:prod, motivo:mot, causa:buck(mot), data:String(x.date_created).slice(0,10), stage:x.stage, type:x.type}); } }
      }
      return J({aba, resumo, total, perguntas, reclamacoes});
    }
    if(r==='sac_responder' && req.method==='POST'){
      const loja=body.loja; const qid=body.question_id; const text=String(body.text||'').trim();
      const tok=tokOf(loja); if(!tok||!qid||!text) return J({error:'params (loja/question_id/text)'},400);
      const res=await post('https://api.mercadolibre.com/answers',tok,{question_id:Number(qid),text});
      return J({ok:res.status>=200&&res.status<300, http:res.status, resposta:res.body});
    }
    return J({error:'rota',rotas:['sac','sac_responder']},404);
  }catch(e){ return J({error:String(e).slice(0,300)},500); } finally{ await c.end(); }
});
