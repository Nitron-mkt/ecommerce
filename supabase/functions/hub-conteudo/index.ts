// hub-conteudo: governanca das imagens dos anuncios. READ-ONLY (acao de gerar fica em hub-api/produto_medida).
// ?r=conteudo -> resumo de cobertura de fotos (foto_ecom_scan) + lacunas priorizadas por venda + imagens geradas (anuncio_imagem_nova)
// ?r=fotos&ref= -> fotos reais (produto_foto_ecom) + imagens geradas pelo motor (anuncio_imagem_nova) p/ preview
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB=Deno.env.get('SUPABASE_DB_URL')!;
const CORS={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type,apikey,x-hub-key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Content-Type':'application/json'};
const rep=(k:string,v:any)=>typeof v==='bigint'?Number(v):v;
const J=(o:any,s=200)=>new Response(JSON.stringify(o,rep),{status:s,headers:CORS});
Deno.serve(async(req)=>{
  if(req.method==='OPTIONS') return new Response('ok',{headers:CORS});
  const u=new URL(req.url); const r=u.searchParams.get('r')||'conteudo'; const c=new Client(DB); await c.connect();
  try{
    const cfg=(await c.queryObject`SELECT hub_key FROM hub_config WHERE id=1`).rows[0] as any;
    if(!cfg||req.headers.get('x-hub-key')!==cfg.hub_key) return J({error:'nao_autorizado'},401);

    if(r==='fotos'){
      const ref=(u.searchParams.get('ref')||'').trim(); if(!ref) return J({error:'ref'},400);
      const reais=(await c.queryObject({text:`SELECT idx, url, bytes FROM produto_foto_ecom WHERE referencia=$1 ORDER BY idx LIMIT 12`,args:[ref]})).rows;
      const geradas=(await c.queryObject({text:`SELECT public_url, registrado, resultado, em FROM anuncio_imagem_nova WHERE referencia=$1 AND public_url IS NOT NULL ORDER BY em DESC LIMIT 12`,args:[ref]})).rows;
      const tit=(await c.queryObject({text:`SELECT left(descrprod,80) t FROM precificacao_produto WHERE referencia=$1 LIMIT 1`,args:[ref]})).rows[0] as any;
      return J({ref, titulo:tit?.t||ref, reais, geradas});
    }

    // === resumo + lacunas ===
    const resumo=(await c.queryObject`SELECT count(*)::int refs, round(avg(n)::numeric,1)::float media, count(*) FILTER (WHERE n=0)::int sem_foto, count(*) FILTER (WHERE n BETWEEN 1 AND 2)::int pobre, count(*) FILTER (WHERE n>=5)::int rico, max(scan_em)::date ultimo_scan FROM foto_ecom_scan`).rows[0];
    const ger=(await c.queryObject`SELECT count(*)::int total, count(*) FILTER (WHERE registrado)::int registradas, count(DISTINCT referencia)::int refs FROM anuncio_imagem_nova WHERE public_url IS NOT NULL`).rows[0];
    // lacunas: vende (classe A/B/C) e tem <=2 fotos vendaveis; prioriza por receita
    const lac=(await c.queryObject`
      SELECT f.referencia, left(COALESCE(pp.descrprod,f.referencia),46) titulo, f.n::int fotos, v.classe_abc classe, v.receita::float receita, v.qtd::int qtd,
        COALESCE(bool_or(ap.plataforma='ML'),false) tem_ml, COALESCE(bool_or(ap.plataforma='Shopee'),false) tem_shopee,
        EXISTS(SELECT 1 FROM anuncio_imagem_nova g WHERE g.referencia=f.referencia AND g.public_url IS NOT NULL) tem_gerada
      FROM foto_ecom_scan f
      JOIN v_vendas_ref v ON v.referencia=f.referencia
      LEFT JOIN precificacao_produto pp ON pp.referencia=f.referencia
      LEFT JOIN anuncio_proprio ap ON ap.referencia=f.referencia
      WHERE f.n<=2 AND v.classe_abc IN ('A','B','C')
      GROUP BY f.referencia, pp.descrprod, f.n, v.classe_abc, v.receita, v.qtd
      ORDER BY v.receita DESC NULLS LAST LIMIT 24`).rows;
    const gapAB=(await c.queryObject`SELECT count(*)::int n FROM foto_ecom_scan f JOIN v_vendas_ref v ON v.referencia=f.referencia WHERE f.n<=2 AND v.classe_abc IN ('A','B')`).rows[0];
    return J({resumo, geradas:ger, gap_ab:gapAB?.n??0, lacunas:lac});
  }catch(e){ return J({error:String(e).slice(0,400)},500); } finally{ await c.end(); }
});
