// shopee-item-editar: edita UM anúncio da Shopee — descrição, título e imagens. NÃO mexe em preço nem estoque.
// POST ?secret=…  body {senha, shop, item_id, confirmar?, item_name?, description?, imagem_b64?, imagem_posicao?(0-8, padrão 1)}
//  - imagem_b64 (jpg/png em base64) é enviada ao media_space e inserida na posição pedida (máx. 9 fotos; se lotar, sai a última).
//  - imagem_substituir (0-8): em vez de inserir, a imagem nova TROCA a foto dessa posição (ex.: foto com medida errada).
//  - description: respeita o tipo do anúncio (normal → description; extended → description_info com 1 bloco de texto).
//  - modelos_sku:[{model_id, model_sku}] corrige o SKU de variações (v2.product.update_model). Só o SKU.
//  - sem confirmar = prévia (atual x novo). Log em shopee_item_edit_log.
import { Client } from 'https://deno.land/x/postgres@v0.19.3/mod.ts';
const DB = Deno.env.get('SUPABASE_DB_URL')!;
const J = (o: any, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
async function hmac(key: string, msg: string) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']); const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg)); return Array.from(new Uint8Array(s)).map(b => b.toString(16).padStart(2, '0')).join(''); }
async function sha(s: string) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
Deno.serve(async (req) => {
  if (req.method !== 'POST') return J({ error: 'POST' }, 405);
  const u = new URL(req.url); const c = new Client(DB); await c.connect();
  try {
    const app1 = (await c.queryObject`SELECT state_secret FROM ml_oauth_app WHERE id=1`).rows[0] as any;
    if (!app1 || u.searchParams.get('secret') !== app1.state_secret) return J({ error: 'secret' }, 403);
    const b = await req.json().catch(() => ({}));
    const conf = (await c.queryObject`SELECT senha_hash FROM comando_config WHERE id=1`).rows[0] as any;
    if (conf?.senha_hash && await sha(String(b.senha || '')) !== conf.senha_hash) return J({ error: 'senha' }, 401);
    const sid = String(b.shop || ''); const itemId = Number(b.item_id);
    if (!sid || !itemId) return J({ error: 'shop e item_id obrigatórios' }, 400);
    const tok = (await c.queryObject({ text: `SELECT access_token, COALESCE((raw->>'app')::int, CASE WHEN shop_id='704493455' THEN 1 ELSE 2 END) app_id FROM shopee_conta_token WHERE shop_id=$1`, args: [sid] })).rows[0] as any;
    if (!tok?.access_token) return J({ error: 'sem token' }, 400);
    const app = (await c.queryObject({ text: `SELECT partner_id, partner_key, host FROM shopee_oauth_app WHERE id=$1`, args: [tok.app_id] })).rows[0] as any;
    const host = (app.host || 'https://partner.shopeemobile.com').replace(/\/$/, ''); const pid = String(app.partner_id); const at = tok.access_token; const pk = String(app.partner_key);
    async function call(path: string, q: string, body?: any) {
      const ts = Math.floor(Date.now() / 1000); const sign = await hmac(pk, pid + path + ts + at + sid);
      const r = await fetch(`${host}${path}?partner_id=${pid}&timestamp=${ts}&access_token=${at}&shop_id=${sid}&sign=${sign}${q ? '&' + q : ''}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
      return await r.json().catch(() => ({}));
    }
    const cur = await call('/api/v2/product/get_item_base_info', `item_id_list=${itemId}`);
    const it = cur.response?.item_list?.[0]; if (!it) return J({ error: 'anúncio não encontrado nesta loja', cur }, 404);
    const imgs: string[] = it.image?.image_id_list || [];
    const antes = { item_name: it.item_name, description_type: it.description_type, n_fotos: imgs.length, desc_ini: String(it.description || '').slice(0, 200) };
    const novo: any = { item_id: itemId };
    if (b.item_name) novo.item_name = String(b.item_name).slice(0, 120);
    if (b.description) {
      const txt = String(b.description).slice(0, 5000);
      if (it.description_type === 'extended') { novo.description_type = 'extended'; novo.description_info = { extended_description: { field_list: [{ field_type: 'text', text: txt }] } }; }
      else novo.description = txt;
    }
    if (Array.isArray(b.modelos_sku) && b.modelos_sku.length) {
      const ml = await call('/api/v2/product/get_model_list', `item_id=${itemId}`);
      const atuais = (ml.response?.model || []).map((m: any) => ({ model_id: m.model_id, model_sku: m.model_sku }));
      const pedidos = b.modelos_sku.map((m: any) => ({ model_id: Number(m.model_id), model_sku: String(m.model_sku) }));
      const invalid = pedidos.filter((m: any) => !atuais.find((a: any) => String(a.model_id) === String(m.model_id)));
      if (invalid.length) return J({ error: 'model_id não pertence ao anúncio', invalid, atuais }, 400);
      if (b.confirmar !== true) return J({ modo: 'previa', antes: atuais.filter((a: any) => pedidos.find((m: any) => String(m.model_id) === String(a.model_id))), novo: pedidos });
      const d = await call('/api/v2/product/update_model', '', { item_id: itemId, model: pedidos });
      await c.queryObject(`CREATE TABLE IF NOT EXISTS shopee_item_edit_log (id bigserial primary key, shop_id text, item_id text, campos text, ok boolean, resposta text, antes jsonb, em timestamptz default now())`);
      await c.queryObject({ text: `INSERT INTO shopee_item_edit_log (shop_id,item_id,campos,ok,resposta,antes) VALUES ($1,$2,$3,$4,$5,$6)`, args: [sid, String(itemId), 'model_sku', !d.error, JSON.stringify(d).slice(0, 600), JSON.stringify(atuais)] });
      return J({ ok: !d.error, erro: d.error ? { error: d.error, message: d.message } : undefined, resp: d.response, warning: d.warning });
    }
    if (b.confirmar !== true) return J({ modo: 'previa', antes, novo: { ...novo, imagem: b.imagem_b64 ? (b.imagem_substituir !== undefined ? `substituir a foto da posição ${b.imagem_substituir} (${imgs[Number(b.imagem_substituir)] || 'inexistente'})` : `inserir na posição ${b.imagem_posicao ?? 1}`) : undefined } });
    let imagemNova: string | null = null;
    if (b.imagem_b64) {
      const bin = Uint8Array.from(atob(String(b.imagem_b64)), ch => ch.charCodeAt(0));
      const path = '/api/v2/media_space/upload_image'; const ts = Math.floor(Date.now() / 1000); const sign = await hmac(pk, pid + path + ts);
      const fd = new FormData(); fd.append('image', new Blob([bin], { type: 'image/jpeg' }), 'medidas.jpg');
      const r = await fetch(`${host}${path}?partner_id=${pid}&timestamp=${ts}&sign=${sign}`, { method: 'POST', body: fd });
      const d: any = await r.json().catch(() => ({}));
      imagemNova = d.response?.image_info?.image_id || d.response?.image_info_list?.[0]?.image_info?.image_id || null;
      if (!imagemNova) return J({ error: 'upload da imagem falhou', resp: d }, 502);
      const pos = Math.max(0, Math.min(8, Number(b.imagem_posicao ?? 1)));
      const lista = imgs.slice();
      if (b.imagem_substituir !== undefined && Number(b.imagem_substituir) >= 0 && Number(b.imagem_substituir) < lista.length) lista[Number(b.imagem_substituir)] = imagemNova;
      else lista.splice(pos, 0, imagemNova);
      novo.image = { image_id_list: lista.slice(0, 9) };
    }
    const d = await call('/api/v2/product/update_item', '', novo);
    await c.queryObject(`CREATE TABLE IF NOT EXISTS shopee_item_edit_log (id bigserial primary key, shop_id text, item_id text, campos text, ok boolean, resposta text, antes jsonb, em timestamptz default now())`);
    await c.queryObject({ text: `INSERT INTO shopee_item_edit_log (shop_id,item_id,campos,ok,resposta,antes) VALUES ($1,$2,$3,$4,$5,$6)`, args: [sid, String(itemId), Object.keys(novo).join(','), !d.error, JSON.stringify(d).slice(0, 600), JSON.stringify({ ...antes, description: it.description || null, description_info: it.description_info || null, image_id_list: imgs })] });
    return J({ ok: !d.error, erro: d.error ? { error: d.error, message: d.message } : undefined, imagem_nova: imagemNova, warning: d.warning, antes });
  } catch (e) { return J({ error: String(e).slice(0, 300) }, 500); } finally { await c.end(); }
});
