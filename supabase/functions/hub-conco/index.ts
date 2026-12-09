// hub-conco: sinal de concorrencia no cockpit.
// ?acao=ptw (GRATIS, default): price_to_win por anuncio ML (token da PROPRIA loja). Diz ganhando/perdendo
//   e o 'preco que ganha' o catalogo. 1 chamada/anuncio, lote+teto de tempo+resume, so vencidos (>dias).
// ?acao=status: resumo de cobertura (ganhando/perdendo/sem-sinal).
// ?acao=scrape: raspagem paga (Apify) de preco de rival -> ARMADO mas DESLIGADO ate ter o actor (pendente).
// Auth x-hub-key (botao) OU secret (cron). Nao usa Apify no caminho gratis.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const N=(v:any)=>{const f=Number(v);return isFinite(f)&&f>0?f:null;};
const J=(o:any,s=200)=>new Response(JSON.stringify(o),{status:s,headers:CORS});
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const acao=u.searchParams.get('acao')||'ptw'; const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    const app=(await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    const key=req.headers.get('x-hub-key')||''; const secret=u.searchParams.get('secret')||'';
    if(!((cfg&&key===cfg.hub_key)||(app&&secret===app.state_secret))) return J({error:'nao_autorizado'},401);

    if(acao==='status'){
      const s=(await c.queryObject`SELECT
        count(*) FILTER (WHERE ptw_status='listed' AND ptw_ganhando)::int ganhando,
        count(*) FILTER (WHERE ptw_status='listed' AND ptw_ganhando=false)::int perdendo,
        count(*) FILTER (WHERE ptw_em IS NOT NULL AND (ptw_status IS DISTINCT FROM 'listed'))::int sem_sinal,
        count(*) FILTER (WHERE ptw_em IS NULL)::int nao_checado,
        count(*)::int total,
        max(ptw_em) ultimo
        FROM anuncio_proprio WHERE plataforma='ML' AND listing_id IS NOT NULL`).rows[0];
      const perd=(await c.queryObject`SELECT loja, referencia, left(titulo,48) titulo, ptw_atual::float atual, ptw_preco::float ganha, round((ptw_atual-ptw_preco)::numeric,2)::float gap
        FROM anuncio_proprio WHERE plataforma='ML' AND ptw_status='listed' AND ptw_ganhando=false AND ptw_preco IS NOT NULL
        ORDER BY (ptw_atual-ptw_preco) DESC LIMIT 12`).rows;
      return J({resumo:s, perdendo:perd});
    }

    if(acao==='scrape'){
      // ARMADO, DESLIGADO: raspagem paga de preco de rival. Requer actor Apify definido pelo operador.
      const conf=(await c.queryObject`SELECT value FROM hub_config_kv WHERE k='conco_scrape_actor'`).rows[0] as any;
      if(!conf||!conf.value) return J({armado:true, ligado:false, motivo:'actor_nao_definido', ajuda:'Defina o actor Apify (hub_config_kv.conco_scrape_actor) para habilitar a raspagem paga. Pendente ate reconectar o Apify ou receber o nome/URL do actor.'});
      return J({armado:true, ligado:false, motivo:'execucao_nao_implementada', nota:'Actor definido; falta plugar plano->correr->colher do padrao emp-apify com teto de gasto.'});
    }

    // === acao=ptw (GRATIS) ===
    const dias=Math.max(0,Number(u.searchParams.get('dias')||15));
    const lote=Math.min(Number(u.searchParams.get('lote')||80),200);
    const budget=Math.min(Number(u.searchParams.get('budget_s')||45),55)*1000;
    const t0=Date.now();
    const toks:Record<string,string>={};
    for(const r of (await c.queryObject`SELECT loja, access_token FROM ml_conta_token WHERE access_token IS NOT NULL`).rows as any[]) toks[r.loja]=r.access_token;
    const cutoff=`now() - interval '${dias} days'`;
    const due=(await c.queryObject(`SELECT id, loja, listing_id FROM anuncio_proprio
      WHERE plataforma='ML' AND listing_id IS NOT NULL AND (ptw_em IS NULL OR ptw_em < ${cutoff})
      ORDER BY ptw_em NULLS FIRST LIMIT ${lote}`)).rows as any[];
    let proc=0, listed=0, ganh=0, perd=0, semsinal=0, rate=false;
    for(const row of due){
      if(Date.now()-t0>budget) break;
      const tok=toks[row.loja]; if(!tok){ continue; }
      proc++;
      let st=0; let d:any=null;
      try{ const r=await fetch(`https://api.mercadolibre.com/items/${row.listing_id}/price_to_win?version=v2`,{headers:{'Authorization':'Bearer '+tok}}); st=r.status; if(r.ok) d=await r.json(); }catch(_e){}
      if(st===429){rate=true;break;}
      if(!d){ await c.queryObject({text:`UPDATE anuncio_proprio SET ptw_em=now(), ptw_status='erro' WHERE id=$1`,args:[row.id]}); continue; }
      const stat=d.status||null; const cur=N(d.current_price); const ptw=N(d.price_to_win);
      let ganhando:boolean|null=null;
      if(stat==='listed' && cur){ if(ptw){ ganhando = cur<=ptw*1.0005; } else { ganhando=true; } listed++; if(ganhando)ganh++; else perd++; } else { semsinal++; }
      await c.queryObject({text:`UPDATE anuncio_proprio SET ptw_atual=$2, ptw_preco=$3, ptw_status=$4, ptw_ganhando=$5, ptw_em=now() WHERE id=$1`,args:[row.id,cur,ptw,stat,ganhando]});
      await new Promise(r=>setTimeout(r,55));
    }
    const rest=(await c.queryObject(`SELECT count(*)::int n FROM anuncio_proprio WHERE plataforma='ML' AND listing_id IS NOT NULL AND (ptw_em IS NULL OR ptw_em < ${cutoff})`)).rows[0] as any;
    return J({acao:'ptw', processados:proc, competindo:listed, ganhando:ganh, perdendo:perd, sem_sinal:semsinal, rate_limited:rate, restantes:rest?.n??0, fim:(rest?.n??0)===0, ms:Date.now()-t0});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
