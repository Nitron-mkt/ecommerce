// hub-afi: Afiliados & Criadores. CRM (tiktok_creator) + shortlist + LIGA o motor real tiktok-creators (descobrir/afiliados/convidar). Auth x-hub-key.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const PROJ='https://bwbeieumxcuomtrvlqxs.supabase.co';
const ANON='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ3YmVpZXVteGN1b210cnZscXhzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYwMzU2NjEsImV4cCI6MjEwMTYxMTY2MX0.r7zk6EdIxpDYkzjKNCUlzvipVFi-CZPYfoMZXXA9q0g';
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
async function ttProxy(qs:string){ try{ const r=await fetch(PROJ+'/functions/v1/tiktok-creators?'+qs,{headers:{'Authorization':'Bearer '+ANON}}); const t=await r.text(); let j:any=t.slice(0,4000); try{j=JSON.parse(t);}catch(_){} return {status:r.status,body:j}; }catch(e){ return {status:0,body:String(e).slice(0,120)}; } }
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const url=new URL(req.url); const r=url.searchParams.get('r')||'';
  const body=req.method==='POST'?await req.json().catch(()=>({})):{};
  const key=req.headers.get('x-hub-key')||body.hub_key||'';
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||key!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    const ttsec=async()=> ((await c.queryObject`SELECT state_secret FROM tiktok_oauth_app WHERE state_secret IS NOT NULL ORDER BY id LIMIT 1`).rows[0] as any)?.state_secret;
    if(r==='afiliados'){
      const status=url.searchParams.get('status')||'todos'; const q=url.searchParams.get('q')||''; const sort=url.searchParams.get('sort')||'score';
      const offset=Math.max(0,Number(url.searchParams.get('offset')||'0')); const limit=Math.min(Number(url.searchParams.get('limit')||'30'),60);
      const resumo=(await c.queryObject`SELECT count(*)::int total, count(*) FILTER (WHERE convite_status='selecionado')::int selecionados, count(*) FILTER (WHERE convite_status='convidado')::int convidados, count(*) FILTER (WHERE convite_status='descartado')::int descartados, round(avg(follower_count)::numeric,0)::float seg_medio FROM tiktok_creator`).rows[0];
      const args:any[]=[]; let pi=1; let cond='1=1';
      if(status!=='todos'){ if(status==='novo'){ cond+=` AND (convite_status IS NULL OR convite_status='novo')`; } else { cond+=` AND convite_status=$${pi++}`; args.push(status); } }
      if(q){ cond+=` AND (nickname ILIKE $${pi} OR username ILIKE $${pi})`; args.push('%'+q+'%'); pi++; }
      const ord = sort==='seguidores'?'follower_count':sort==='gmv'?'gmv_range_min':'score';
      const totalRow=(await c.queryObject({text:`SELECT count(*)::int n FROM tiktok_creator WHERE ${cond}`,args})).rows[0] as any;
      const rows=(await c.queryObject({text:`SELECT username,nickname,follower_count::float follower_count,gmv_range_fmt,avg_video_view,avg_live_uv,region,major_gender,score::float score,COALESCE(convite_status,'novo') convite_status FROM tiktok_creator WHERE ${cond} ORDER BY ${ord} DESC NULLS LAST LIMIT ${limit} OFFSET ${offset}`,args})).rows;
      return J({resumo, status, sort, total:totalRow.n, offset, limit, itens:rows});
    }
    if(r==='afiliado_marcar' && req.method==='POST'){
      const u=String(body.username||''); const st=String(body.status||''); if(!u||!['selecionado','descartado','novo'].includes(st)) return J({error:'params'},400);
      await c.queryObject({text:`UPDATE tiktok_creator SET convite_status=$1, atualizado_em=now() WHERE username=$2`,args:[st,u]});
      return J({ok:true,username:u,status:st});
    }
    if(r==='descobrir' && req.method==='POST'){
      const sec=await ttsec(); if(!sec) return J({error:'sem_tiktok_app'},400);
      const pag=Math.min(6,Math.max(1,Number(body.paginas||3)));
      const res=await ttProxy('acao=descobrir&paginas='+pag+'&secret='+encodeURIComponent(sec));
      return J({ok:res.status<300, http:res.status, resultado:res.body});
    }
    if(r==='pedidos'){
      const sec=await ttsec(); if(!sec) return J({error:'sem_tiktok_app'},400);
      const res=await ttProxy('acao=afiliados&secret='+encodeURIComponent(sec));
      return J({ok:res.status<300, http:res.status, resultado:res.body});
    }
    if(r==='convite' && req.method==='POST'){
      const sec=await ttsec(); if(!sec) return J({error:'sem_tiktok_app'},400);
      let usernames:string[]=Array.isArray(body.usernames)?body.usernames:[];
      if(!usernames.length){ usernames=((await c.queryObject`SELECT username FROM tiktok_creator WHERE convite_status='selecionado' LIMIT 50`).rows as any[]).map(x=>x.username); }
      usernames=usernames.slice(0,50);
      if(!usernames.length) return J({error:'sem_creators_na_shortlist'},400);
      let product_ids:string[]=Array.isArray(body.product_ids)?body.product_ids:[];
      if(!product_ids.length){ product_ids=((await c.queryObject`SELECT product_id FROM tiktok_produto WHERE status='ACTIVATE' LIMIT 20`).rows as any[]).map(x=>String(x.product_id)); }
      const rate=Number(body.rate||850); const dias=Number(body.dias||30);
      let qs='acao=convidar&secret='+encodeURIComponent(sec)+'&usernames='+encodeURIComponent(usernames.join(','))+'&product_ids='+encodeURIComponent(product_ids.join(','))+'&rate='+rate+'&dias='+dias;
      if(body.confirmar===true){ qs+='&senha='+encodeURIComponent(sec)+'&confirmar=1'; }
      const res=await ttProxy(qs);
      if(body.confirmar===true && res.status<300){ for(const un of usernames){ await c.queryObject({text:`UPDATE tiktok_creator SET convite_status='convidado', atualizado_em=now() WHERE username=$1`,args:[un]}); } }
      return J({ok:res.status<300, http:res.status, dry_run:body.confirmar!==true, n_creators:usernames.length, n_produtos:product_ids.length, resultado:res.body});
    }
    return J({error:'rota',rotas:['afiliados','afiliado_marcar','descobrir','pedidos','convite']},404);
  }catch(e){ return J({error:String(e).slice(0,300)},500); } finally{ await c.end(); }
});
