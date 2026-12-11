// shopee-chat-auto: responde sozinho dúvidas simples no chat da Shopee (medida, cor, prazo, estoque).
// Reclamação, devolução, desconto e qualquer dúvida incerta ficam para a equipe (não responde).
// POST ?secret=…  body {modo:"rascunho"|"enviar", senha (obrigatória p/ enviar), shops?:[...], tipo?:"unread"|"all", max?:10, horas?:24}
// teste:true (só rascunho) = simula nas conversas já respondidas e mostra a resposta da equipe ao lado; não grava.
// rascunho = só classifica e escreve a resposta, grava em shopee_chat_auto_log, não envia nada.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB = Deno.env.get('SUPABASE_DB_URL')!;
const KEY = ['ANTHROPIC_API_KEY', 'ANTHROPIC_KEY', 'CLAUDE_API_KEY'].map(k => Deno.env.get(k)).find(Boolean) || '';
const MODELO = Deno.env.get('CHAT_AUTO_MODELO') || 'claude-sonnet-5-5';
const LOJAS: Record<string, string> = { '426417349': 'Mundo UD', '704493455': 'Nitron' };
async function hmac(key: string, msg: string) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)); return Array.from(new Uint8Array(s)).map(b => b.toString(16).padStart(2, '0')).join(''); }
async function sha(s: string) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const J = (o: any, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });

const SISTEMA = `Você atende o chat da loja {LOJA} na Shopee (utilidades domésticas: potes, organizadores, jarras, maletas).
Leia a conversa e os dados do anúncio/pedido e responda SOMENTE com um JSON:
{"categoria":"medida|cor|estoque|prazo|uso|reclamacao|devolucao|desconto|pedido_problema|outro","simples":true|false,"resposta":"texto"}

simples=true SÓ quando TODAS valem:
- a pergunta é sobre medida, capacidade, cor/variação, estoque, prazo de envio/entrega, material ou uso do produto;
- a resposta está nos DADOS fornecidos (não invente medida, cor, prazo ou estoque);
- o cliente não está bravo, não reclama, não fala de produto quebrado/errado/faltando, devolução, reembolso, cancelamento, desconto, cupom ou preço menor.
Em qualquer outro caso: simples=false e resposta="" (a equipe responde).

Regras da resposta (quando simples=true):
- português do Brasil, cordial, curta (até 3 frases), sem emojis em excesso (no máximo 1);
- comece com "Olá!"; não prometa nada que não está nos dados; não cite outros sites, WhatsApp, telefone ou links;
- prazo de entrega: diga que o prazo exato aparece no anúncio ao informar o CEP e que enviamos em até {DIAS_ENVIO} dia(s) útil(eis) após a confirmação do pagamento, a menos que o pedido mostre outra situação;
- estoque: se estoque > 0 diga que tem disponível; se 0, diga que no momento está sem estoque;
- se o cliente fez mais de uma pergunta e alguma não é simples, simples=false.`;

async function shopeeCtx(c: Client, sid: string) {
  const tok = (await c.queryObject({ text: `SELECT access_token, COALESCE((raw->>'app')::int, CASE WHEN shop_id='704493455' THEN 1 ELSE 2 END) app_id FROM shopee_conta_token WHERE shop_id=$1`, args: [sid] })).rows[0] as any;
  if (!tok?.access_token) return null;
  const app = (await c.queryObject({ text: `SELECT partner_id, partner_key, host FROM shopee_oauth_app WHERE id=$1`, args: [tok.app_id] })).rows[0] as any;
  const host = (app.host || 'https://partner.shopeemobile.com').replace(/\/$/, '');
  const pid = String(app.partner_id); const at = tok.access_token; const pkey = String(app.partner_key);
  return async (path: string, q = '', body?: any) => {
    const ts = Math.floor(Date.now() / 1000); const sign = await hmac(pkey, pid + path + ts + at + sid);
    const url = `${host}${path}?partner_id=${pid}&timestamp=${ts}&access_token=${at}&shop_id=${sid}&sign=${sign}${q ? '&' + q : ''}`;
    const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    return await r.json().catch(() => ({ error: 'json', http: r.status }));
  };
}

function txt(m: any) {
  const ct = m.content || {};
  if (m.message_type === 'text') return ct.text || '';
  if (m.message_type === 'item') return `[enviou o anúncio ${ct.item_id}]`;
  if (m.message_type === 'order') return `[enviou o pedido ${ct.order_sn}]`;
  if (m.message_type === 'image') return '[imagem]';
  if (m.message_type === 'video') return '[vídeo]';
  if (ct.text) return ct.text;
  return `[${m.message_type}: ${JSON.stringify(ct).slice(0, 300)}]`;
}
const SISTEMICA = new Set(['notification', 'faq_liveagent', 'bundle_message', 'auto_reply']);

async function claude(sistema: string, usuario: string) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODELO, max_tokens: 600, system: sistema, messages: [{ role: 'user', content: usuario }] }),
  });
  const j = await r.json();
  const t = (j.content || []).map((x: any) => x.text || '').join('');
  const m = t.match(/\{[\s\S]*\}/);
  if (!m) throw new Error('IA sem JSON: ' + (j.error?.message || t.slice(0, 200)));
  return JSON.parse(m[0]);
}

Deno.serve(async (req) => {
  const u = new URL(req.url); const c = new Client(DB); await c.connect();
  try {
    const app1 = (await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if (!app1 || u.searchParams.get('secret') !== app1.state_secret) return J({ error: 'secret' }, 403);
    if (req.method !== 'POST') return J({ error: 'POST' }, 405);
    if (!KEY) return J({ error: 'sem chave da IA' }, 500);
    const b = await req.json().catch(() => ({}));
    const modo = b.modo === 'enviar' ? 'enviar' : 'rascunho';
    const teste = modo === 'rascunho' && b.teste === true;
    if (modo === 'enviar') {
      const conf = (await c.queryObject`SELECT senha_hash FROM comando_config WHERE id=1`).rows[0] as any;
      if (!conf?.senha_hash || await sha(String(b.senha || '')) !== conf.senha_hash) return J({ error: 'senha' }, 401);
    }
    const shops: string[] = (b.shops || Object.keys(LOJAS)).map(String);
    const tipo = b.tipo === 'all' ? 'all' : 'unread';
    const max = Math.min(Number(b.max) || 10, 30);
    const desde = Date.now() / 1000 - (Number(b.horas) || 24) * 3600;
    const diasEnvio = Number(b.dias_envio) || 1;
    const out: any[] = [];
    // diagnóstico: leitura crua de endpoints de chat (somente GET)
    if (b.raw && String(b.raw.path || '').startsWith('/api/v2/sellerchat/get_')) {
      const call = await shopeeCtx(c, String(b.raw.shop || '426417349'));
      return J(call ? await call(String(b.raw.path), String(b.raw.q || '')) : { error: 'sem token' });
    }

    for (const sid of shops) {
      const call = await shopeeCtx(c, sid); if (!call) { out.push({ shop: sid, erro: 'sem token' }); continue; }
      const lista = await call('/api/v2/sellerchat/get_conversation_list', `direction=older&type=${tipo}&page_size=${max}`);
      const convs = (lista.response?.conversations || []).filter((v: any) => { let t = Number(v.last_message_timestamp) || 0; if (t > 1e15) t /= 1e9; else if (t > 1e12) t /= 1e3; return t >= desde; });
      for (const cv of convs.slice(0, max)) {
        const cid = String(cv.conversation_id); const buyer = String(cv.to_id);
        // só responde se a última mensagem é do cliente
        if (!teste && String(cv.latest_message_from_id) !== buyer && !/^Prezado comprador/i.test(String(cv.latest_message_content?.text || ''))) continue;
        const msgs = await call('/api/v2/sellerchat/get_message', `conversation_id=${cid}&page_size=25`);
        let ms = (msgs.response?.messages || []).slice().sort((a: any, z: any) => Number(a.created_timestamp) - Number(z.created_timestamp));
        // tira a resposta automática de "fora do horário" da loja, para não contar como resposta da equipe
        ms = ms.filter((m: any) => !(String(m.from_id) !== buyer && /^Prezado comprador, a sua mensagem foi recebida/i.test(String(m.content?.text || ''))));
        // teste: corta a conversa na última pergunta do cliente e guarda o que a equipe respondeu, para comparar
        let equipe = '';
        if (teste) { let k = ms.length - 1; while (k >= 0 && String(ms[k].from_id) !== buyer) k--; equipe = ms.slice(k + 1).map(txt).join(' | '); ms = ms.slice(0, k + 1); }
        if (!ms.length) continue;
        const ult = ms[ms.length - 1];
        if (String(ult.from_id) !== buyer) continue;
        const ultId = String(ult.message_id);
        const ja = teste ? 0 : (await c.queryObject({ text: `SELECT 1 FROM shopee_chat_auto_log WHERE conversation_id=$1 AND ultima_msg_id=$2 AND (modo=$3 OR enviado)`, args: [cid, ultId, modo] })).rows.length;
        if (ja) continue;
        // pergunta = mensagens do cliente depois da última resposta da loja
        let i = ms.length - 1; while (i > 0 && String(ms[i - 1].from_id) === buyer) i--;
        const pendentes = ms.slice(i);
        const pergunta = pendentes.map(txt).join('\n');
        if (!pendentes.some((m: any) => !SISTEMICA.has(m.message_type))) { if (b.debug) out.push({ cliente: cv.to_name, pulado: 'só mensagem automática', bruto: pendentes.slice(-2) }); continue; }
        const historico = ms.slice(Math.max(0, ms.length - 12)).map((m: any) => `${String(m.from_id) === buyer ? 'Cliente' : 'Loja'}: ${txt(m)}`).join('\n');
        // contexto: anúncio e pedido citados na conversa
        const itemId = [...ms].reverse().map((m: any) => m.content?.item_id || m.source_content?.item_id).find(Boolean);
        const orderSn = [...ms].reverse().map((m: any) => m.content?.order_sn || m.source_content?.order_sn).find(Boolean);
        const ctx: any = {};
        if (itemId) {
          const ib = await call('/api/v2/product/get_item_base_info', `item_id_list=${itemId}`);
          const it = ib.response?.item_list?.[0];
          if (it) ctx.anuncio = {
            nome: it.item_name, status: it.item_status, peso_kg: it.weight, embalagem_cm: it.dimension,
            atributos: (it.attribute_list || []).map((a: any) => `${a.original_attribute_name}: ${(a.attribute_value_list || []).map((v: any) => v.original_value_name + (v.value_unit || '')).join(', ')}`),
            descricao: String(it.description || '').slice(0, 2500),
          };
          const mods = (await c.queryObject({ text: `SELECT m.model_sku, m.estoque FROM shopee_modelo m WHERE m.item_id=$1 UNION ALL SELECT p.item_sku, p.estoque FROM shopee_produto p WHERE p.item_id=$1 AND NOT COALESCE(p.tem_variacao,false)`, args: [itemId] })).rows;
          const ml = await call('/api/v2/product/get_model_list', `item_id=${itemId}`);
          const vars = (ml.response?.model || []).map((m: any) => ({ variacao: (m.tier_index || []).map((t: number, k: number) => ml.response?.tier_variation?.[k]?.option_list?.[t]?.option).join(' / '), estoque: m.stock_info_v2?.summary_info?.total_available_stock ?? null }));
          ctx.estoque = vars.length ? vars : mods;
        }
        if (orderSn) {
          const od = await call('/api/v2/order/get_order_detail', `order_sn_list=${orderSn}&response_optional_fields=item_list,shipping_carrier,ship_by_date,pay_time`);
          const o = od.response?.order_list?.[0];
          if (o) ctx.pedido = { status: o.order_status, transportadora: o.shipping_carrier, enviar_ate: o.ship_by_date ? new Date(o.ship_by_date * 1000).toISOString().slice(0, 10) : null, itens: (o.item_list || []).map((x: any) => `${x.model_quantity_purchased}x ${x.item_name} ${x.model_name || ''}`) };
        }
        let r: any = {}; let erro: string | null = null;
        try {
          r = await claude(SISTEMA.replace('{LOJA}', LOJAS[sid] || 'Nitron').replace('{DIAS_ENVIO}', String(diasEnvio)),
            `DADOS:\n${JSON.stringify(ctx, null, 1)}\n\nCONVERSA (mais recente por último):\n${historico}\n\nMENSAGENS A RESPONDER:\n${pergunta}`);
        } catch (e) { erro = String(e); }
        const simples = r.simples === true && !!String(r.resposta || '').trim();
        let enviado = false; let raw: any = null;
        if (modo === 'enviar' && simples && !erro) {
          raw = await call('/api/v2/sellerchat/send_message', '', { to_id: Number(buyer), message_type: 'text', content: { text: String(r.resposta).trim() } });
          enviado = !raw.error && !!raw.response; if (!enviado) erro = raw.message || raw.error || 'falha envio';
        }
        if (!teste) await c.queryObject({
          text: `INSERT INTO shopee_chat_auto_log(shop_id,conversation_id,buyer_id,buyer_nome,ultima_msg_id,pergunta,contexto,categoria,simples,resposta,modo,enviado,envio_raw,erro)
                 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (conversation_id, ultima_msg_id, modo) DO UPDATE SET categoria=EXCLUDED.categoria, simples=EXCLUDED.simples, resposta=EXCLUDED.resposta, enviado=EXCLUDED.enviado, envio_raw=EXCLUDED.envio_raw, erro=EXCLUDED.erro, criado_em=now()`,
          args: [sid, cid, buyer, cv.to_name || null, ultId, pergunta, ctx, r.categoria || null, simples, r.resposta || null, modo, enviado, raw, erro],
        });
        out.push({ loja: LOJAS[sid], cliente: cv.to_name, pergunta, ...(teste ? { resposta_equipe: equipe } : {}), categoria: r.categoria, simples, resposta: r.resposta || '', enviado, erro, ...(b.debug ? { ctx: Object.keys(ctx) } : {}) });
      }
    }
    return J({ modo, total: out.length, respondidas: out.filter(x => x.simples).length, itens: out });
  } finally { await c.end(); }
});
