// shopee-reclamacoes: SÓ LEITURA. Devolve as avaliações ruins (1–3★) respondidas pela automação, para o resumo semanal.
// GET ?secret=…&dias=14  → {status_automacao, linhas:[{em,loja,referencia,produto,estrelas,comentario}]}
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB = Deno.env.get('SUPABASE_DB_URL')!;
const J = (o: any, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
Deno.serve(async (req) => {
  const u = new URL(req.url); const c = new Client(DB); await c.connect();
  try {
    const app = (await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if (!app || u.searchParams.get('secret') !== app.state_secret) return J({ error: 'secret' }, 403);
    const dias = Math.min(Math.max(Number(u.searchParams.get('dias')) || 14, 1), 60);
    const st = (await c.queryObject({ text: `SELECT max(em)::text ultima_resposta, count(*) FILTER (WHERE em >= now()-interval '7 days')::int respostas_7d, count(*) FILTER (WHERE NOT ok AND em >= now()-interval '7 days')::int falhas_7d FROM shopee_avaliacao_log` })).rows[0];
    const linhas = (await c.queryObject({ text: `SELECT em::text, loja, referencia, produto, estrelas, comentario FROM v_shopee_reclamacoes WHERE em >= now() - ($1 || ' days')::interval ORDER BY em DESC LIMIT 3000`, args: [String(dias)] })).rows;
    return J({ dias, status_automacao: st, total: linhas.length, linhas });
  } catch (e) { return J({ error: String(e).slice(0, 300) }, 500); } finally { await c.end(); }
});
