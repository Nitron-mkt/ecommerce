// hub-api: BFF da cabine Mundo D Commerce Hub. Rotas ?r=. Auth x-hub-key (hub_config).
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const PROJ='https://bwbeieumxcuomtrvlqxs.supabase.co';
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
async function mlGet(url:string,tok:string,hdr?:Record<string,string>){try{const h:Record<string,string>={'Authorization':'Bearer '+tok}; if(hdr)Object.assign(h,hdr); const r=await fetch(url,{headers:h});return r.ok?await r.json():{ERR:r.status};}catch(e){return {ERR:String(e).slice(0,40)};}}
async function mlReq(method:string,url:string,tok:string,body?:any,ver:string|null='2'){try{const h:Record<string,string>={'Authorization':'Bearer '+tok,'Content-Type':'application/json'}; if(ver)h['api-version']=ver; const r=await fetch(url,{method,headers:h,body:body?JSON.stringify(body):undefined}); const t=await r.text(); let j:any=t.slice(0,240); try{j=JSON.parse(t);}catch(_){} return {status:r.status,body:j};}catch(e){return {status:0,body:String(e).slice(0,80)};}}
const D=(off:number)=>new Date(Date.now()-off*864e5).toISOString().slice(0,10);
function attrOf(attrs:any[],ids:string[]){for(const id of ids){const a=(attrs||[]).find((x:any)=>x.id===id&&x.value_name);if(a)return a.value_name;}return null;}
function cmv(v:string|null){if(!v)return null;return /\d/.test(v)?(/cm|mm|m\b/i.test(v)?v:v+' cm'):null;}
function capOf(attrs:any[],title:string){const a=attrOf(attrs,['CAPACITY','VOLUME_CAPACITY','CAPACITY_NUMBER']);if(a)return String(a).toUpperCase().replace('LITROS','L').replace('LITRO','L');const m=String(title).match(/(\d+[.,]?\d*)\s?(litros?|l|ml)\b/i);if(m)return (m[1]+' '+m[2]).toUpperCase().replace('LITROS','L').replace('LITRO','L');return null;}
async function lojaCtx(c:any,loja:string){ const l=(await c.queryObject({text:`SELECT loja, ml_user_id::text uid, access_token FROM ml_conta_token WHERE loja=$1`,args:[loja]})).rows[0] as any; if(!l) return {err:'loja'}; const adv=await mlGet('https://api.mercadolibre.com/advertising/advertisers?product_id=PADS',l.access_token,{'api-version':'1'}); const advertiser=(adv&&!adv.ERR&&adv.advertisers?.[0]?.advertiser_id)||null; return {tok:l.access_token, advertiser, uid:l.uid}; }
const PUT_CAMP=(id:any)=>'https://api.mercadolibre.com/marketplace/advertising/MLB/product_ads/campaigns/'+id;
const POST_CAMP=(adv:any)=>'https://api.mercadolibre.com/marketplace/advertising/MLB/advertisers/'+adv+'/product_ads/campaigns';
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const url=new URL(req.url); const r=url.searchParams.get('r')||'';
  const body=req.method==='POST'?await req.json().catch(()=>({})):{};
  const key=req.headers.get('x-hub-key')||body.hub_key||'';
  const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||key!==cfg.hub_key) return J({error:'nao_autorizado'},401);
    if(r==='dashboard'){
      const lojas=(await c.queryObject`SELECT loja, ml_user_id::text uid, access_token FROM ml_conta_token ORDER BY loja`).rows as any[];
      const v=(await c.queryObject`SELECT COALESCE(sum(receita),0)::float receita, COALESCE(sum(pedidos),0)::float pedidos, COALESCE(sum(qtd),0)::float qtd, COALESCE(sum(qtd_ml),0)::float ml, COALESCE(sum(qtd_shopee),0)::float shopee, COALESCE(sum(qtd_nitron),0)::float nitron, COALESCE(sum(qtd_mundoud),0)::float mundoud FROM v_vendas_ref`).rows[0] as any;
      const abc=(await c.queryObject`SELECT classe_abc classe, count(*)::int n, COALESCE(sum(receita),0)::float receita FROM v_vendas_ref GROUP BY classe_abc ORDER BY classe_abc`).rows;
      const st=(await c.queryObject`SELECT COALESCE(status,'(null)') status, count(*)::int n, COALESCE(sum(impacto_rs),0)::float impacto FROM squad_acao GROUP BY status`).rows as any[];
      const pend=st.find(x=>x.status==='pendente')||{n:0,impacto:0};
      const top=(await c.queryObject`SELECT vr.referencia, vr.receita::float receita, vr.pedidos::int pedidos, vr.classe_abc, COALESCE(a.title,'') titulo FROM v_vendas_ref vr LEFT JOIN LATERAL (SELECT title FROM anymarket_sku s WHERE s.referencia=vr.referencia LIMIT 1) a ON true ORDER BY vr.receita DESC NULLS LAST LIMIT 10`).rows;
      const reput:any[]=[];
      for(const l of lojas){ const u=await mlGet('https://api.mercadolibre.com/users/'+l.uid,l.access_token); let ativos:any={};
        const se=await mlGet('https://api.mercadolibre.com/users/'+l.uid+'/items/search?status=active&limit=1',l.access_token); if(!se.ERR) ativos=se.paging||{};
        const m=(u&&!u.ERR)?(u.seller_reputation||{}):{}; const met=m.metrics||{};
        reput.push({loja:l.loja, level:m.level_id||null, status:m.power_seller_status||null, ativos:ativos.total??null, claims_rate:met.claims?.rate??null, delayed_rate:met.delayed_handling_time?.rate??null, cancel_rate:met.cancellations?.rate??null, transacoes:met.sales?.completed??null}); }
      return J({lojas:lojas.map(l=>({loja:l.loja,uid:l.uid})), vendas:v, abc, status_fila:st, pendentes:{n:pend.n,impacto:pend.impacto}, top, reputacao:reput});
    }
    if(r==='aprovacoes'){
      const status=url.searchParams.get('status')||'pendente'; const lim=Math.min(Number(url.searchParams.get('limit')||'120'),300);
      const rows=(await c.queryObject({text:`SELECT id::text,criado_em,agente,tipo,marketplace,conta,referencia,anuncio_id,titulo,motivo,acao_sugerida,impacto_rs::float impacto_rs,risco,auto_exec,status,aprovado_por FROM squad_acao WHERE ($1='todas' OR status=$1) ORDER BY (impacto_rs IS NULL), impacto_rs DESC, criado_em DESC LIMIT $2`,args:[status,lim]})).rows;
      return J({status,itens:rows});
    }
    if(r==='decidir' && req.method==='POST'){
      const id=Number(body.id); const dec=String(body.decisao||''); const por=String(body.por||'cockpit');
      if(!id||!['aprovar','recusar'].includes(dec)) return J({error:'params'},400);
      const novo=dec==='aprovar'?'aprovada':'dispensada';
      await c.queryObject({text:`UPDATE squad_acao SET status=$1, aprovado_por=$2 WHERE id=$3`,args:[novo,por,id]});
      return J({ok:true,id,status:novo});
    }
    if(r==='relatorio'){ const rel=(await c.queryObject`SELECT dia,gerado_em,corpo,metricas FROM squad_relatorio ORDER BY dia DESC LIMIT 1`).rows[0]||null; return J({relatorio:rel}); }
    if(r==='ads'){
      const lojas=(await c.queryObject`SELECT loja, ml_user_id::text uid, access_token FROM ml_conta_token ORDER BY loja`).rows as any[];
      // periodo do filtro global da cabine (de/ate YYYY-MM-DD); sem datas = ultimos 30 dias. O Mercado Ads aceita no maximo 90 dias para tras.
      const okD=(x:string|null)=>!!x&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!isNaN(Date.parse(x));
      let de=url.searchParams.get('de'), ate=url.searchParams.get('ate'); let ajustado=false;
      if(!okD(de)||!okD(ate)){ de=D(29); ate=D(0); }
      if(de!>ate!) [de,ate]=[ate,de];
      if(de!<D(89)){ de=D(89); ajustado=true; } if(ate!>D(0)) ate=D(0);
      const contas:any[]=[];
      for(const l of lojas){
        const adv=await mlGet('https://api.mercadolibre.com/advertising/advertisers?product_id=PADS',l.access_token,{'api-version':'1'});
        let advertiser:any=null, erro:any=null, campanhas:any[]=[];
        if(adv&&!adv.ERR&&adv.advertisers?.length){ advertiser=adv.advertisers[0].advertiser_id;
          const q='date_from='+de+'&date_to='+ate+'&metrics=clicks,prints,cost,acos,cpc,total_amount,direct_amount,direct_items_quantity,organic_units_quantity&aggregation=total';
          const cs=await mlGet('https://api.mercadolibre.com/advertising/MLB/advertisers/'+advertiser+'/product_ads/campaigns/search?'+q,l.access_token,{'api-version':'2'});
          if(cs&&!cs.ERR&&cs.results){ campanhas=cs.results.map((x:any)=>{const m=x.metrics||{}; const cost=Number(m.cost||0); const vendas=Number(m.total_amount||0); return {id:String(x.id), nome:x.name, status:x.status, budget:x.budget, daily_budget:x.daily_budget, acos_target:x.acos_target, roas_target:x.roas_target, strategy:x.strategy, cost, vendas, clicks:m.clicks||0, cpc:m.cpc||0, acos:(m.acos!=null)?m.acos:(cost&&vendas?cost/vendas*100:null), roas:cost?vendas/cost:null, unidades:m.direct_items_quantity||0};}); }
          else erro='sem_campanhas';
        } else erro=(adv&&adv.ERR)?('token/acesso ('+adv.ERR+')'):'sem_advertiser';
        const tot=campanhas.reduce((a,x)=>{a.cost+=x.cost;a.vendas+=x.vendas;a.clicks+=x.clicks;return a;},{cost:0,vendas:0,clicks:0});
        contas.push({loja:l.loja, advertiser, erro, periodo:{de,ate}, resumo:{gasto:tot.cost, vendas:tot.vendas, roas:tot.cost?tot.vendas/tot.cost:null, acos:tot.vendas?tot.cost/tot.vendas*100:null, campanhas:campanhas.length}, campanhas});
      }
      const prop=(await c.queryObject`SELECT id::text,criado_em,conta,marketplace,referencia,titulo,motivo,acao_sugerida,impacto_rs::float impacto_rs,status FROM squad_acao WHERE (tipo ILIKE '%ads%' OR acao_sugerida ILIKE '%ads%' OR acao_sugerida ILIKE '%public%' OR motivo ILIKE '%ads%') AND status='pendente' ORDER BY impacto_rs DESC NULLS LAST LIMIT 40`).rows;
      return J({periodo:{de,ate,ajustado}, contas, propostas_ads:prop});
    }
    if(r==='ads_check'){
      const loja=url.searchParams.get('loja')||'Mundo UD'; const ctx=await lojaCtx(c,loja);
      if(!ctx.advertiser) return J({pode_escrever:false,motivo:'sem advertiser/token para '+loja});
      const cs=await mlGet('https://api.mercadolibre.com/advertising/MLB/advertisers/'+ctx.advertiser+'/product_ads/campaigns/search?limit=1',ctx.tok,{'api-version':'2'});
      const camp=cs?.results?.[0]; if(!camp) return J({pode_escrever:false,motivo:'sem campanha para testar'});
      const res=await mlReq('PUT',PUT_CAMP(camp.id),ctx.tok,{status:camp.status});
      const ok=res.status>=200&&res.status<300;
      return J({pode_escrever:ok, http:res.status, motivo: ok?'liberado':(typeof res.body==='object'?(res.body.message||res.body.error):res.body)});
    }
    if(r==='ads_acao' && req.method==='POST'){
      const loja=body.loja||'Mundo UD'; const acao=body.acao; const ctx=await lojaCtx(c,loja);
      if(!ctx.advertiser) return J({error:'sem advertiser/token'},400);
      let res;
      if(acao==='status') res=await mlReq('PUT',PUT_CAMP(body.campaign_id),ctx.tok,{status:body.status});
      else if(acao==='budget') res=await mlReq('PUT',PUT_CAMP(body.campaign_id),ctx.tok,{budget:Number(body.budget)});
      else if(acao==='criar') res=await mlReq('POST',POST_CAMP(ctx.advertiser),ctx.tok,{name:body.nome||'Campanha Cockpit',status:'paused',budget:Number(body.budget||50),strategy:'PROFITABILITY',roas_target:Number(body.roas_target||10),channel:'marketplace'});
      else return J({error:'acao_invalida'},400);
      const ok=res.status>=200&&res.status<300;
      return J({ok, http:res.status, resposta:res.body, dica: ok?null:'Se vier "does not have permission to write", o Mercado Ads precisa liberar escrita do app no painel de Publicidade.'});
    }
    if(r==='produtos'){
      const loja=url.searchParams.get('loja')||'Mundo UD'; const q=url.searchParams.get('q')||''; const status=url.searchParams.get('status')||'active';
      const offset=Math.max(0,Number(url.searchParams.get('offset')||'0')); const limit=Math.min(Number(url.searchParams.get('limit')||'24'),50);
      const l=(await c.queryObject({text:`SELECT ml_user_id::text uid, access_token FROM ml_conta_token WHERE loja=$1`,args:[loja]})).rows[0] as any;
      if(!l) return J({error:'loja'},400);
      let su='https://api.mercadolibre.com/users/'+l.uid+'/items/search?limit='+limit+'&offset='+offset; if(status!=='all') su+='&status='+status; if(q) su+='&q='+encodeURIComponent(q);
      const s=await mlGet(su,l.access_token); const ids=(s&&!s.ERR&&s.results)||[]; const total=s?.paging?.total||0;
      const items=await Promise.all(ids.map(async(id:string)=>{ const it=await mlGet('https://api.mercadolibre.com/items/'+id+'?attributes=id,title,price,available_quantity,sold_quantity,status,sub_status,catalog_listing,health,thumbnail,permalink,pictures',l.access_token); if(it.ERR) return {id,erro:it.ERR}; return {id:it.id,title:it.title,price:it.price,estoque:it.available_quantity,vendas:it.sold_quantity,status:it.status,sub_status:it.sub_status,catalog:it.catalog_listing,health:it.health,thumb:String(it.thumbnail||'').replace('http://','https://'),fotos:(it.pictures||[]).length,url:it.permalink}; }));
      return J({loja,total,offset,limit,q,status,items});
    }
    if(r==='produtos_acao' && req.method==='POST'){
      const loja=body.loja||'Mundo UD'; const l=(await c.queryObject({text:`SELECT access_token FROM ml_conta_token WHERE loja=$1`,args:[loja]})).rows[0] as any; if(!l) return J({error:'loja'},400); if(!body.item_id) return J({error:'item_id'},400);
      let patch:any=null, extra:any={};
      if(body.acao==='pausar') patch={status:'paused'};
      else if(body.acao==='ativar') patch={status:'active'};
      else if(body.acao==='preco'){ const v=Number(body.valor); if(!(v>0)) return J({error:'preco_invalido'},400); patch={price:v}; extra={price:v}; }
      else if(body.acao==='estoque'){ const v=Math.floor(Number(body.valor)); if(!(v>=0)) return J({error:'estoque_invalido'},400); patch={available_quantity:v}; extra={estoque:v}; }
      else return J({error:'acao_invalida'},400);
      const res=await mlReq('PUT','https://api.mercadolibre.com/items/'+body.item_id,l.access_token,patch,null);
      return J({ok:res.status>=200&&res.status<300, http:res.status, ...extra, resposta:res.body});
    }
    if(r==='produto_medida' && req.method==='POST'){
      const loja=body.loja||'Mundo UD'; const item_id=body.item_id; if(!item_id) return J({error:'item_id'},400);
      const sec=(await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
      const rr=await fetch(PROJ+'/functions/v1/comando-img-medida',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({secret:sec?.state_secret,action:'gerar',loja,item_id,registrar:body.registrar===true,index:1})});
      const jj=await rr.json().catch(()=>({error:'resp_invalida'}));
      return J(jj, rr.status);
    }
    if(r==='produto_descricao' && req.method==='POST'){
      const loja=body.loja||'Mundo UD'; const item_id=body.item_id; const modo=body.modo||'prepend'; if(!item_id) return J({error:'item_id'},400);
      const l=(await c.queryObject({text:`SELECT access_token FROM ml_conta_token WHERE loja=$1`,args:[loja]})).rows[0] as any; if(!l) return J({error:'loja'},400);
      const it=await mlGet('https://api.mercadolibre.com/items/'+item_id+'?attributes=title,attributes',l.access_token); if(it.ERR) return J({error:'item '+it.ERR},400);
      const attrs=it.attributes||[];
      const compr=cmv(attrOf(attrs,['LENGTH','PACKAGE_LENGTH','DEPTH','TOOL_BOX_DEPTH']));
      const larg=cmv(attrOf(attrs,['WIDTH','PACKAGE_WIDTH','TOOL_BOX_WIDTH','DIAMETER']));
      const alt=cmv(attrOf(attrs,['HEIGHT','PACKAGE_HEIGHT','TOTAL_HEIGHT']));
      const capac=capOf(attrs,it.title);
      const linhas:string[]=[]; if(compr)linhas.push('- Comprimento: '+compr); if(larg)linhas.push('- Largura: '+larg); if(alt)linhas.push('- Altura: '+alt); if(capac)linhas.push('- Capacidade: '+capac);
      if(!linhas.length) return J({ok:false,sem_medidas:true});
      const bloco='=============================\nMEDIDAS REAIS DO PRODUTO\n'+linhas.join('\n')+'\n=============================';
      const dsc=await mlGet('https://api.mercadolibre.com/items/'+item_id+'/description',l.access_token);
      let atual=(dsc&&!dsc.ERR&&dsc.plain_text)?String(dsc.plain_text):'';
      atual=atual.replace(/={5,}\s*\nMEDIDAS REAIS DO PRODUTO[\s\S]*?={5,}\n?/,'').replace(/^\s+/,'');
      const novo = modo==='substituir' ? bloco : (bloco+'\n\n'+atual).trim();
      if(body.aplicar!==true) return J({ok:true,dryrun:true,medidas:{compr,larg,alt,capac},preview:novo.slice(0,700)});
      const res=await mlReq('PUT','https://api.mercadolibre.com/items/'+item_id+'/description',l.access_token,{plain_text:novo},null);
      return J({ok:res.status>=200&&res.status<300,http:res.status,aplicado:true,resposta:res.body});
    }
    return J({error:'rota_desconhecida',rotas:['dashboard','aprovacoes','decidir','relatorio','ads','ads_check','ads_acao','produtos','produtos_acao','produto_medida','produto_descricao']},404);
  }catch(e){ return J({error:String(e).slice(0,300)},500); } finally{ await c.end(); }
});
