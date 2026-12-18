// hub-acao: fila de aprovacoes (squad_acao) da cabine. Leitura do detalhe + 2 escritas que SO rodam com clique e confirmacao humana (executar / dispensar_resolvidas).
// ?r=detalhe&id=N -> proposta + anuncio no Anymarket (situacao AGORA) + o que muda ao executar + vendas do produto + outros anuncios do produto + historico
// ?r=situacao      -> {id: transmission_status atual} das propostas pendentes/aprovadas (para marcar na lista as que ja se resolveram sozinhas)
// POST ?r=executar {id, confirmar}  -> SO COM CLIQUE + CONFIRMACAO: reenvia o preco/promo ATUAIS (lidos ao vivo no Anymarket) da oferta; sem confirmar = previa. Marca executada.
// POST ?r=dispensar_resolvidas {confirmar} -> dispensa as propostas de reenvio pendentes cujo anuncio ja voltou a sincronizar (OK). Sem confirmar = previa (quantas).
// Regras de origem (squad-motor): impacto_rs = receita TOTAL do produto (referencia) na base desde o inicio, todos os canais/contas.
// Execucao (squad-exec, disparado pelo "aprovar" do WhatsApp): reenviar_preco_estoque = PUT /skus/marketplaces/prices com o preco e o preco promocional atuais do anuncio; demais tipos = encaminhada (manual).
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
const N=(x:any)=>x==null?null:Number(x);

Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const r=u.searchParams.get('r')||'detalhe'; const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||req.headers.get('x-hub-key')!==cfg.hub_key) return J({error:'nao_autorizado'},401);

    const body=req.method==='POST'?await req.json().catch(()=>({})):{};

    if(r==='dispensar_resolvidas'){
      if(req.method!=='POST') return J({error:'use POST'},405);
      const alvo=(await c.queryObject`SELECT q.id FROM squad_acao q JOIN anymarket_anuncio an ON an.id::text=q.anuncio_id WHERE q.status='pendente' AND q.tipo='reenviar_preco_estoque' AND upper(an.transmission_status)='OK'`).rows as any[];
      if(body.confirmar!==true) return J({previa:true, n:alvo.length});
      const ids=alvo.map(x=>Number(x.id));
      if(ids.length) await c.queryObject({text:`UPDATE squad_acao SET status='dispensada', aprovado_por='cockpit', resultado='dispensada em lote pela cabine: anuncio ja voltou a sincronizar (OK no Anymarket)' WHERE id = ANY($1) AND status='pendente'`,args:[ids]});
      return J({ok:true, n:ids.length});
    }

    if(r==='executar'){
      if(req.method!=='POST') return J({error:'use POST'},405);
      const id=Number(body.id); if(!id) return J({error:'id'},400);
      const q=(await c.queryObject({text:`SELECT q.id::text, q.tipo, q.status, q.anuncio_id, an.sku_id::text sku_id, an.preco::float preco_espelho, an.discount_price::float promo_espelho FROM squad_acao q LEFT JOIN anymarket_anuncio an ON an.id::text=q.anuncio_id WHERE q.id=$1`,args:[id]})).rows[0] as any;
      if(!q) return J({error:'nao_encontrada'},404);
      if(q.tipo!=='reenviar_preco_estoque') return J({error:'tipo_sem_execucao', msg:'Só o reenvio de preço/estoque roda pela cabine.'},400);
      if(!['pendente','aprovada'].includes(q.status)) return J({error:'status', msg:`Proposta já está ${q.status}.`},409);
      if(!q.sku_id) return J({error:'anuncio', msg:'Anúncio não encontrado no espelho do Anymarket.'},409);
      const cfgA=(await c.queryObject`SELECT token, base_url FROM anymarket_config WHERE id=1`).rows[0] as any;
      const base=(cfgA.base_url||'https://api.anymarket.com.br/v2').replace(/\/$/,''); const H={'gumgaToken':cfgA.token,'Content-Type':'application/json'};
      // le a oferta AO VIVO para nao reenviar preco velho do espelho
      const g=await fetch(`${base}/skus/${q.sku_id}/marketplaces`,{headers:H}); const arr:any=await g.json().catch(()=>[]);
      const o=(Array.isArray(arr)?arr:[]).find((x:any)=>String(x.id)===String(q.anuncio_id));
      if(!o) return J({error:'oferta', msg:`Oferta não encontrada no Anymarket (HTTP ${g.status}).`},409);
      const preco=Number(o.price), promo=Number(o.discountPrice??o.price);
      if(!(preco>0)) return J({error:'preco', msg:'Oferta sem preço válido no Anymarket — não reenvio.'},409);
      const previa={anuncio:q.anuncio_id, preco, preco_promocional:promo, transmissao:o.transmissionStatus||null, espelho:{preco:q.preco_espelho, promo:q.promo_espelho}};
      if(body.confirmar!==true) return J({previa:true, ...previa});
      const pr=await fetch(`${base}/skus/marketplaces/prices`,{method:'PUT',headers:H,body:JSON.stringify([{id:Number(q.anuncio_id),price:preco,discountPrice:promo}])});
      const t=(await pr.text()).slice(0,300); const ok=pr.status>=200&&pr.status<300;
      await c.queryObject({text:`INSERT INTO anymarket_reenvio_log (sku_id,offer_id,http,resposta) VALUES ($1,$2,$3,$4)`,args:[q.sku_id,String(q.anuncio_id),pr.status,('cabine reenvio preco '+t).slice(0,400)]}).catch(()=>{});
      if(ok) await c.queryObject({text:`UPDATE squad_acao SET status='executada', executado_em=now(), aprovado_por='cockpit', resultado=$2 WHERE id=$1`,args:[id,`reenvio pela cabine: preco ${preco} / promo ${promo} · HTTP ${pr.status}`]});
      else await c.queryObject({text:`UPDATE squad_acao SET resultado=$2 WHERE id=$1`,args:[id,`tentativa de reenvio pela cabine falhou · HTTP ${pr.status} ${t.slice(0,120)}`]});
      return J({ok, http:pr.status, resposta:ok?undefined:t, ...previa});
    }

    if(r==='situacao'){
      const rows=(await c.queryObject`SELECT q.id::text id, upper(an.transmission_status) tr FROM squad_acao q LEFT JOIN anymarket_anuncio an ON an.id::text=q.anuncio_id WHERE q.status IN ('pendente','aprovada')`).rows as any[];
      const m:Record<string,string|null>={}; for(const x of rows) m[x.id]=x.tr||null; return J({situacao:m});
    }

    const id=Number(u.searchParams.get('id')); if(!id) return J({error:'id'},400);
    const q=(await c.queryObject({text:`SELECT id::text,criado_em,agente,tipo,marketplace,conta,referencia,anuncio_id,titulo,motivo,acao_sugerida,impacto_rs::float impacto_rs,risco,auto_exec,status,aprovado_por,executado_em,resultado FROM squad_acao WHERE id=$1`,args:[id]})).rows[0] as any;
    if(!q) return J({error:'nao_encontrada'},404);
    const an=q.anuncio_id?(await c.queryObject({text:`SELECT id::text, sku_id::text, referencia, marketplace, conta, id_no_marketplace, publication_status, marketplace_status, transmission_status, is_catalog, preco::float preco, discount_price::float discount_price, titulo, permalink, atualizado_em FROM anymarket_anuncio WHERE id::text=$1`,args:[q.anuncio_id]})).rows[0] as any:null;
    const sku=an?.sku_id?(await c.queryObject({text:`SELECT title, preco::float preco, estoque::float estoque, ean FROM anymarket_sku WHERE sku_id::text=$1`,args:[an.sku_id]})).rows[0]:null;
    const prod=q.referencia?(await c.queryObject({text:`SELECT descrprod, custo_final::float custo, estoque_cd::float estoque_cd, linha, marca FROM precificacao_produto WHERE referencia=$1`,args:[q.referencia]})).rows[0]:null;
    // vendas do produto: neste anuncio/conta (30d e 30d anteriores) e no total da base (base do impacto)
    const v=q.referencia?(await c.queryObject({text:`SELECT
        COALESCE(sum(i.amount) FILTER (WHERE p.marketplace=$2 AND p.conta=$3 AND p.payment_date>=now()-interval '30 days'),0)::float q30_conta,
        COALESCE(sum(COALESCE(i.total,i.gross,0)) FILTER (WHERE p.marketplace=$2 AND p.conta=$3 AND p.payment_date>=now()-interval '30 days'),0)::float r30_conta,
        COALESCE(sum(i.amount) FILTER (WHERE p.marketplace=$2 AND p.conta=$3 AND p.payment_date>=now()-interval '60 days' AND p.payment_date<now()-interval '30 days'),0)::float qprev_conta,
        COALESCE(sum(COALESCE(i.total,i.gross,0)) FILTER (WHERE p.marketplace=$2 AND p.conta=$3),0)::float rbase_conta,
        COALESCE(sum(i.amount) FILTER (WHERE p.payment_date>=now()-interval '30 days'),0)::float q30_total,
        COALESCE(sum(COALESCE(i.total,i.gross,0)) FILTER (WHERE p.payment_date>=now()-interval '30 days'),0)::float r30_total,
        COALESCE(sum(COALESCE(i.total,i.gross,0)),0)::float rbase_total,
        min(p.payment_date)::date primeira, max(p.payment_date) ultima_venda,
        max(p.payment_date) FILTER (WHERE p.marketplace=$2 AND p.conta=$3) ultima_venda_conta
      FROM anymarket_pedido_item i JOIN anymarket_pedido p ON p.id=i.pedido_id
      WHERE i.referencia=$1 AND p.status NOT IN ('CANCELED','CANCELLED')`,args:[q.referencia,q.marketplace,q.conta]})).rows[0]:null;
    const outros=q.referencia?(await c.queryObject({text:`SELECT id::text, marketplace, conta, marketplace_status, transmission_status, preco::float preco, discount_price::float discount_price, permalink FROM anymarket_anuncio WHERE referencia=$1 AND id::text<>$2 ORDER BY marketplace, conta LIMIT 20`,args:[q.referencia,q.anuncio_id||'']})).rows:[];
    const hist=q.referencia?(await c.queryObject({text:`SELECT id::text, criado_em, tipo, marketplace, conta, status, executado_em, resultado FROM squad_acao WHERE referencia=$1 AND id<>$2 ORDER BY criado_em DESC LIMIT 10`,args:[q.referencia,id]})).rows:[];

    // o que acontece se executar (descricao fiel ao squad-exec)
    let execucao:any;
    if(q.tipo==='reenviar_preco_estoque'){
      const preco=N(an?.preco), promo=N(an?.discount_price)??N(an?.preco);
      execucao={automatica:true, pela_cabine:true, descricao:'Reenvia ao Anymarket o preço e o preço promocional que o anúncio JÁ tem (lidos ao vivo na hora de confirmar), para forçar uma nova sincronização com o marketplace. Não altera valores.',
        envia:{endpoint:'Anymarket · PUT /skus/marketplaces/prices', anuncio_anymarket:q.anuncio_id, preco, preco_promocional:promo},
        muda_valor:false, reversivel:true};
    } else {
      execucao={automatica:false, pela_cabine:false, descricao:'Não executa nada sozinho: a proposta é marcada como encaminhada e a correção é feita manualmente (no marketplace ou no Anymarket).', muda_valor:false, reversivel:true};
    }
    const tr=String(an?.transmission_status||'').toUpperCase();
    const situacao_agora = !an ? {codigo:'sem_anuncio', texto:'O anúncio não foi encontrado no espelho do Anymarket.'}
      : q.tipo==='reenviar_preco_estoque' && tr==='OK' ? {codigo:'resolvido', texto:'A sincronização já voltou ao normal (OK) no Anymarket. Esta proposta não é mais necessária.'}
      : tr==='ERROR' ? {codigo:'erro', texto:'A última sincronização com o marketplace continua com ERRO no Anymarket.'}
      : {codigo:'outro', texto:`Sincronização no Anymarket: ${an.transmission_status||'—'}.`};
    return J({acao:q, anuncio:an, sku, produto:prod, vendas:v, outros, historico:hist, execucao, situacao_agora,
      impacto_explicacao:'Receita total que este produto (referência) já gerou na base, somando todos os canais e contas. Não é ganho garantido nem valor que muda ao aprovar: indica o quanto o produto pesa no faturamento.'});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
