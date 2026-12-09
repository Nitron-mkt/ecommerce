// hub-status: saude dos conectores (tokens), frescor das sincronizacoes, crons e scraper. READ-ONLY.
// ?r=status
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||req.headers.get('x-hub-key')!==cfg.hub_key) return J({error:'nao_autorizado'},401);

    // conectores. A chave de saude eh o REFRESH automatico, nao o relogio de expiracao:
    // ML/Shopee tem token curto (horas) renovado por cron. Se foi renovado ha pouco, esta saudavel.
    const con=(await c.queryObject`
      SELECT nome, tipo, expira, atualizado,
        round(EXTRACT(EPOCH FROM (expira-now()))/3600)::int horas_exp,
        round(EXTRACT(EPOCH FROM (now()-atualizado))/3600,1)::float horas_ref FROM (
        SELECT 'ML '||loja nome, 'mercadolivre' tipo, expires_at expira, last_refresh atualizado FROM ml_conta_token
        UNION ALL SELECT 'ML (app OAuth)','mercadolivre', expires_at, last_refresh FROM ml_oauth_token
        UNION ALL SELECT 'Shopee '||loja,'shopee', expires_at, atualizado_em FROM shopee_conta_token
        UNION ALL SELECT 'TikTok '||COALESCE(seller_name,'loja'),'tiktok', access_expire, atualizado_em FROM tiktok_oauth_token
      ) z ORDER BY tipo, nome`).rows.map((r:any)=>{
        const he=r.horas_exp==null?null:Number(r.horas_exp);
        const hr=r.horas_ref==null?null:Number(r.horas_ref);
        // TikTok tem token longo (dias) e refresh esparso -> julga pelo relogio.
        // ML/Shopee tem token curto -> julga pelo refresh (<26h = cron vivo).
        let estado:string, nota:string;
        if(r.tipo==='tiktok'){
          estado = he==null?'sem_dado' : he<0?'vencido' : he<48?'expira_breve':'ok';
          nota = he==null?'sem data':he<0?'reconectar':he<48?`expira em ${he}h`:`ok (${Math.round(he/24)}d)`;
        }else{
          if(hr==null){ estado='sem_dado'; nota='sem data'; }
          else if(he!=null&&he<0&&hr>3){ estado='vencido'; nota='token vencido e sem renovar'; }
          else if(hr<=26){ estado='ok'; nota=`auto-renova (ult. ${hr<1?'<1':Math.round(hr)}h)`; }
          else { estado='atencao'; nota=`sem renovar ha ${Math.round(hr)}h`; }
        }
        return {nome:r.nome, tipo:r.tipo, estado, nota, horas_exp:he, horas_ref:hr, expira:r.expira, atualizado:r.atualizado};
      });

    const sinc=(await c.queryObject`
      SELECT nome, em, round(EXTRACT(EPOCH FROM (now()-em))/3600,1)::float horas FROM (
        SELECT 'Pedidos Anymarket' nome, max(atualizado_em) em FROM anymarket_pedido
        UNION ALL SELECT 'Anuncios proprios (preco/estoque)', max(atualizado_em) FROM anuncio_proprio
        UNION ALL SELECT 'Scan de fotos dos anuncios', max(scan_em) FROM foto_ecom_scan
        UNION ALL SELECT 'Sinal Buy Box (price to win)', max(ptw_em) FROM anuncio_proprio
      ) z ORDER BY horas DESC NULLS FIRST`).rows.map((r:any)=>{
        const h=r.horas==null?null:Number(r.horas);
        const estado = h==null?'sem_dado' : h<=36?'ok' : h<=168?'atencao' : 'parado';
        return {nome:r.nome, em:r.em, horas:h, estado};
      });

    const sc=(await c.queryObject`SELECT value FROM hub_config_kv WHERE k='conco_scrape_actor' LIMIT 1`).rows[0] as any;
    const scraper={ligado:!!(sc&&sc.value), actor: sc?.value||null};

    let crons:any={ativos:null, total:null, falhas_24h:null, ultimas_falhas:[], erro:null};
    try{
      const at=(await c.queryObject`SELECT count(*) FILTER (WHERE active)::int ativos, count(*)::int total FROM cron.job`).rows[0] as any;
      const fa=(await c.queryObject`SELECT count(*)::int n FROM cron.job_run_details WHERE status='failed' AND start_time>now()-interval '24 hours'`).rows[0] as any;
      const uf=(await c.queryObject`SELECT j.jobname, d.start_time em, left(COALESCE(d.return_message,''),80) msg FROM cron.job_run_details d JOIN cron.job j ON j.jobid=d.jobid WHERE d.status='failed' AND d.start_time>now()-interval '24 hours' ORDER BY d.start_time DESC LIMIT 6`).rows;
      crons={ativos:at?.ativos??null, total:at?.total??null, falhas_24h:fa?.n??0, ultimas_falhas:uf};
    }catch(e){ crons.erro=String(e).slice(0,120); }

    return J({gerado_em:new Date().toISOString(), conectores:con, sincronizacoes:sinc, scraper, crons});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
