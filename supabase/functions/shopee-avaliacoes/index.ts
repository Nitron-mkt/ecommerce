// shopee-avaliacoes: responde avaliações da Shopee (v2.product.get_comment / v2.product.reply_comment).
// POST ?secret=…  body {modo:"previa"|"responder", senha (obrigatória p/ responder), shops?:["426417349","704493455"], estrelas?:[4,5], max?:300, paginas?:20}
//  - Só pega avaliações SEM resposta. 4–5★: agradecimento (textos alternados). 1–3★: pedido de desculpas + chamar no chat.
//  - estrelas define quais notas responder (padrão [4,5]; para incluir ruins mande [1,2,3,4,5]).
//  - previa: não envia nada, devolve contagem e amostra. Log em shopee_avaliacao_log.
//  - modo "auto" (cron de hora em hora): sem senha, só roda se shopee_avaliacao_auto.ativo=true; usa estrelas/max_por_loja de lá.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB = Deno.env.get('SUPABASE_DB_URL')!;
const J = (o: any, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
async function hmac(key: string, msg: string) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)); return Array.from(new Uint8Array(s)).map(b => b.toString(16).padStart(2, '0')).join(''); }
async function sha(s: string) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const BOAS = [
  'Muito obrigado pela sua avaliação! 😊 Ficamos felizes que você gostou. Siga a nossa loja para acompanhar as novidades e promoções!',
  'Que bom que você gostou! Agradecemos a confiança e esperamos você de volta em breve. 💛',
  'Obrigado pela compra e pela avaliação! Seu feedback é muito importante para nós. Conte sempre com a nossa loja!',
  'Agradecemos pela avaliação! Esperamos que aproveite muito o seu produto. Até a próxima compra! 😊',
  'Ficamos muito felizes com a sua avaliação! Obrigado por escolher a nossa loja. Siga a gente para não perder as ofertas!',
];
const QUATRO = [
  'Obrigado pela avaliação! 😊 Se algo puder melhorar, fale com a gente pelo chat — queremos que a sua próxima experiência seja nota 5!',
  'Agradecemos o seu feedback! Estamos sempre buscando melhorar. Qualquer coisa, é só chamar no chat da loja. 💛',
];
const RUIM = [
  'Olá! Sentimos muito pela sua experiência. Queremos resolver: por favor, fale com a gente pelo chat da loja informando o número do pedido, que vamos te ajudar o mais rápido possível.',
  'Olá! Lamentamos que o produto não tenha atendido às suas expectativas. Chame a gente no chat da loja com o número do pedido para encontrarmos a melhor solução para você.',
];
function texto(star: number, i: number) { const arr = star >= 5 ? BOAS : star === 4 ? QUATRO : RUIM; return arr[i % arr.length]; }
Deno.serve(async (req) => {
  if (req.method !== 'POST') return J({ error: 'POST' }, 405);
  const u = new URL(req.url); const c = new Client(DB); await c.connect();
  try {
    const app1 = (await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if (!app1 || u.searchParams.get('secret') !== app1.state_secret) return J({ error: 'secret' }, 403);
    const b = await req.json().catch(() => ({}));
    let auto: any = null;
    if (b.modo === 'auto') {
      auto = (await c.queryObject`SELECT ativo, estrelas, max_por_loja FROM shopee_avaliacao_auto WHERE id=1`).rows[0] as any;
      if (!auto?.ativo) return J({ modo: 'auto', desligado: true });
      b.estrelas = auto.estrelas; b.max = auto.max_por_loja; b.paginas = b.paginas || 5;
    }
    const enviar = b.modo === 'responder' || !!auto;
    if (enviar && !auto) { const conf = (await c.queryObject`SELECT senha_hash FROM comando_config WHERE id=1`).rows[0] as any; if (conf?.senha_hash && await sha(String(b.senha || '')) !== conf.senha_hash) return J({ error: 'senha' }, 401); }
    const shops: string[] = Array.isArray(b.shops) && b.shops.length ? b.shops.map(String) : ['426417349', '704493455'];
    const estrelas: number[] = Array.isArray(b.estrelas) && b.estrelas.length ? b.estrelas.map(Number) : [4, 5];
    const max = Math.min(Number(b.max) || 300, 2000); const paginas = Math.min(Number(b.paginas) || 20, 100);
    await c.queryObject(`CREATE TABLE IF NOT EXISTS shopee_avaliacao_log (id bigserial primary key, shop_id text, comment_id text, item_id text, estrelas int, comentario text, resposta text, ok boolean, erro text, em timestamptz default now())`);
    const out: any[] = [];
    for (const sid of shops) {
      const tok = (await c.queryObject({ text: `SELECT access_token, COALESCE((raw->>'app')::int, CASE WHEN shop_id='704493455' THEN 1 ELSE 2 END) app_id FROM shopee_conta_token WHERE shop_id=$1`, args: [sid] })).rows[0] as any;
      if (!tok?.access_token) { out.push({ shop: sid, erro: 'sem token' }); continue; }
      const app = (await c.queryObject({ text: `SELECT partner_id, partner_key, host FROM shopee_oauth_app WHERE id=$1`, args: [tok.app_id] })).rows[0] as any;
      const host = (app.host || 'https://partner.shopeemobile.com').replace(/\/$/, ''); const pid = String(app.partner_id); const at = tok.access_token;
      async function call(path: string, q: string, body?: any) {
        const ts = Math.floor(Date.now() / 1000); const sign = await hmac(String(app.partner_key), pid + path + ts + at + sid);
        const r = await fetch(`${host}${path}?partner_id=${pid}&timestamp=${ts}&access_token=${at}&shop_id=${sid}&sign=${sign}${q ? '&' + q : ''}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
        return await r.json().catch(() => ({}));
      }
      const pend: any[] = []; const cont: Record<string, number> = {}; let cursor = ''; let lidas = 0; let erroLeitura: any = null;
      for (let p = 0; p < paginas && pend.length < max; p++) {
        const d = await call('/api/v2/product/get_comment', `cursor=${encodeURIComponent(cursor)}&page_size=100`);
        if (d.error) { erroLeitura = { error: d.error, message: d.message }; break; }
        const lst = d.response?.item_comment_list || []; lidas += lst.length;
        for (const cm of lst) {
          const st = Number(cm.rating_star) || 0; const tem = !!(cm.comment_reply && cm.comment_reply.reply);
          const k = `${st}★_${tem ? 'respondida' : 'sem_resposta'}`; cont[k] = (cont[k] || 0) + 1;
          if (!tem && estrelas.includes(st) && pend.length < max) pend.push({ comment_id: cm.comment_id, item_id: cm.item_id, star: st, comment: String(cm.comment || '').slice(0, 300) });
        }
        if (!d.response?.more || !d.response?.next_cursor) break; cursor = String(d.response.next_cursor);
      }
      pend.forEach((x, i) => { x.resposta = texto(x.star, i); });
      const res: any = { shop: sid, lidas, contagem: cont, a_responder: pend.length, erro_leitura: erroLeitura, amostra: pend.filter(x => x.star <= 3).slice(0, 5).concat(pend.filter(x => x.star >= 4).slice(0, 3)) };
      if (enviar && pend.length) {
        let ok = 0, falha = 0; const erros: any[] = [];
        for (let i = 0; i < pend.length; i += 100) {
          const lote = pend.slice(i, i + 100);
          const d = await call('/api/v2/product/reply_comment', '', { comment_list: lote.map(x => ({ comment_id: Number(x.comment_id), comment: x.resposta })) });
          const rl = d.response?.result_list || [];
          for (const x of lote) {
            const r = rl.find((y: any) => String(y.comment_id) === String(x.comment_id));
            const okx = !d.error && (!r || !r.fail_error); if (okx) ok++; else { falha++; if (erros.length < 10) erros.push({ id: x.comment_id, e: r?.fail_error || d.error, m: r?.fail_message || d.message }); }
            await c.queryObject({ text: `INSERT INTO shopee_avaliacao_log (shop_id,comment_id,item_id,estrelas,comentario,resposta,ok,erro) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, args: [sid, String(x.comment_id), String(x.item_id), x.star, x.comment, x.resposta, okx, okx ? null : String(r?.fail_message || d.message || d.error || '').slice(0, 200)] });
          }
        }
        res.respondidas = ok; res.falhas = falha; res.erros = erros;
      }
      out.push(res);
    }
    return J({ modo: auto ? 'auto' : enviar ? 'responder' : 'previa', estrelas, out });
  } catch (e) { return J({ error: String(e).slice(0, 300) }, 500); } finally { await c.end(); }
});
