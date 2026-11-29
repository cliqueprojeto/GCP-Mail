// GCP-Mail · servidor de rastreamento (Cloudflare Workers + D1, plano gratuito).
//
// Privacidade: o servidor nunca recebe e-mails nem nomes. Cada destinatário é identificado
// por um código aleatório gerado no app; somente o app sabe a quem cada código pertence.
//
// Isolamento: cada instalação do GCP-Mail cria um "espaço" (workspaceId + segredo). O segredo
// fica no computador do usuário; o servidor guarda apenas o hash SHA-256 dele.
//
// Código do destinatário (token): "<workspaceId>.<campaignId>.<aleatório>"
//   workspaceId: 16–64 caracteres base64url · campaignId: 1–64 de [A-Za-z0-9_-] · aleatório: 8–64 base64url
//
// Rotas públicas (vão nos e-mails): GET /o/<token>.gif · GET /c/<token>/<n> · GET|POST /u/<token>
// Rotas do app (exigem Authorization: Bearer <segredo>):
//   POST /v1/register · POST /v1/campaigns · GET /v1/stats · GET /v1/unsubscribes · DELETE /v1/campaigns/<id>
// Saúde: GET /v1/health

const VERSION = '1.0.0';
const GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), (c) => c.charCodeAt(0));
const WS_RE = /^[A-Za-z0-9_-]{16,64}$/;
const CID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const RAND_RE = /^[A-Za-z0-9_-]{8,64}$/;
const HEX64 = /^[0-9a-f]{64}$/;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS workspaces ( id TEXT PRIMARY KEY, secret_hash TEXT NOT NULL, created_at INTEGER NOT NULL, day TEXT NOT NULL DEFAULT '', day_events INTEGER NOT NULL DEFAULT 0, day_campaigns INTEGER NOT NULL DEFAULT 0 )`,
  `CREATE TABLE IF NOT EXISTS campaigns ( ws TEXT NOT NULL, id TEXT NOT NULL, links TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, PRIMARY KEY (ws, id) )`,
  `CREATE TABLE IF NOT EXISTS events ( ws TEXT NOT NULL, campaign TEXT NOT NULL, token TEXT NOT NULL, type TEXT NOT NULL, link INTEGER, at INTEGER NOT NULL )`,
  `CREATE INDEX IF NOT EXISTS events_campaign ON events (ws, campaign)`,
  `CREATE INDEX IF NOT EXISTS events_token ON events (token, type, at)`,
  `CREATE INDEX IF NOT EXISTS events_at ON events (at)`,
  `CREATE TABLE IF NOT EXISTS meta ( key TEXT PRIMARY KEY, value TEXT NOT NULL )`,
];

let schemaReady = false;
/** Cria as tabelas na primeira requisição (o botão de implantação não precisa aplicar migrações). */
async function ensureSchema(env) {
  if (schemaReady) return;
  for (const sql of SCHEMA) await env.DB.prepare(sql).run();
  schemaReady = true;
}

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
const today = () => new Date().toISOString().slice(0, 10);
const now = () => Date.now();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'access-control-allow-origin': '*' },
  });
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function parseToken(token) {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) return null;
  const [ws, campaign, rand] = parts;
  if (!WS_RE.test(ws) || !CID_RE.test(campaign) || !RAND_RE.test(rand)) return null;
  return { ws, campaign, rand, token: `${ws}.${campaign}.${rand}` };
}

async function authed(env, request, ws) {
  if (!ws || !WS_RE.test(ws)) return null;
  const auth = request.headers.get('authorization') || '';
  const secret = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (secret.length < 20) return null;
  const row = await env.DB.prepare('SELECT secret_hash FROM workspaces WHERE id = ?').bind(ws).first();
  if (!row) return null;
  return safeEqual(await sha256Hex(secret), row.secret_hash) ? ws : null;
}

/** Contador diário por espaço. Retorna false quando o limite do dia foi atingido. */
async function take(env, ws, kind) {
  const day = today();
  const max = kind === 'events' ? num(env.MAX_EVENTS_PER_DAY, 20000) : num(env.MAX_CAMPAIGNS_PER_DAY, 50);
  const col = kind === 'events' ? 'day_events' : 'day_campaigns';
  const row = await env.DB.prepare('SELECT day, day_events, day_campaigns FROM workspaces WHERE id = ?').bind(ws).first();
  if (!row) return false;
  if (row.day !== day) {
    await env.DB.prepare('UPDATE workspaces SET day = ?, day_events = 0, day_campaigns = 0 WHERE id = ?').bind(day, ws).run();
    row.day_events = 0;
    row.day_campaigns = 0;
  }
  if (row[col] >= max) return false;
  await env.DB.prepare(`UPDATE workspaces SET ${col} = ${col} + 1 WHERE id = ?`).bind(ws).run();
  return true;
}

async function campaignOf(env, t) {
  return env.DB.prepare('SELECT links FROM campaigns WHERE ws = ? AND id = ?').bind(t.ws, t.campaign).first();
}

async function record(env, t, type, link = null) {
  if (!(await take(env, t.ws, 'events'))) return false;
  await env.DB.prepare('INSERT INTO events (ws, campaign, token, type, link, at) VALUES (?, ?, ?, ?, ?, ?)').bind(t.ws, t.campaign, t.token, type, link, now()).run();
  return true;
}

// ---------------- Página de descadastro ----------------
const TEXT = {
  pt: { title: 'Cancelar inscrição', ask: 'Deseja deixar de receber estes e-mails?', btn: 'Sim, cancelar inscrição', done: 'Pronto! Você não receberá mais estes e-mails.', invalid: 'Link inválido ou expirado.', note: 'Nenhum dado pessoal é armazenado neste servidor.' },
  en: { title: 'Unsubscribe', ask: 'Do you want to stop receiving these emails?', btn: 'Yes, unsubscribe', done: 'Done! You will no longer receive these emails.', invalid: 'Invalid or expired link.', note: 'No personal data is stored on this server.' },
  es: { title: 'Darse de baja', ask: '¿Quieres dejar de recibir estos correos?', btn: 'Sí, darme de baja', done: '¡Listo! Ya no recibirás estos correos.', invalid: 'Enlace inválido o caducado.', note: 'Este servidor no almacena datos personales.' },
};

function lang(request) {
  const al = (request.headers.get('accept-language') || '').toLowerCase();
  const first = al.split(',').map((x) => x.trim().slice(0, 2)).find((x) => x === 'pt' || x === 'en' || x === 'es');
  return first || 'pt';
}

function page(l, body, status = 200) {
  const tx = TEXT[l];
  const html = `<!doctype html><html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${tx.title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f6f4fe;color:#1d1838;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;padding:16px}
.card{max-width:440px;width:100%;background:#fff;border:1px solid #e4e0f5;border-radius:18px;padding:32px 28px;box-shadow:0 8px 30px rgba(28,22,60,.1);text-align:center}
h1{font-size:22px;margin:0 0 10px}p{margin:0 0 18px;color:#4b4566}button{background:#5e3feb;color:#fff;border:0;border-radius:10px;padding:12px 22px;font:600 15px system-ui,sans-serif;cursor:pointer}
small{display:block;margin-top:22px;color:#625c7f;font-size:12.5px}a{color:#4c2fd9}</style></head>
<body><main class="card">${body}<small>${tx.note}<br>GCP-Mail · <a href="https://gestaoculturalpro.com.br" rel="noopener">Gestão Cultural Pro</a></small></main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

// ---------------- Rotas ----------------
async function handle(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const method = request.method.toUpperCase();

  if (method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET,POST,DELETE', 'access-control-allow-headers': 'authorization,content-type' } });

  if (path === '/' || path === '/v1/health') return json({ ok: true, service: 'gcp-mail-tracking', version: VERSION });

  // Pixel de abertura
  let m = path.match(/^\/o\/([^/]+)\.gif$/);
  if (m && method === 'GET') {
    const t = parseToken(m[1]);
    if (t && (await campaignOf(env, t))) {
      const recent = await env.DB.prepare("SELECT 1 AS x FROM events WHERE token = ? AND type = 'open' AND at > ? LIMIT 1").bind(t.token, now() - 3600_000).first();
      if (!recent) await record(env, t, 'open');
    }
    return new Response(GIF, { headers: { 'content-type': 'image/gif', 'cache-control': 'no-store, no-cache, must-revalidate, max-age=0', pragma: 'no-cache' } });
  }

  // Clique: só redireciona para links registrados da campanha (evita "open redirect")
  m = path.match(/^\/c\/([^/]+)\/(\d{1,4})$/);
  if (m && method === 'GET') {
    const t = parseToken(m[1]);
    const c = t ? await campaignOf(env, t) : null;
    const links = c ? JSON.parse(c.links) : [];
    const target = links[Number(m[2])];
    if (!target) return new Response('Link inválido.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    await record(env, t, 'click', Number(m[2]));
    return new Response(null, { status: 302, headers: { location: target, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
  }

  // Descadastro (página + um clique RFC 8058)
  m = path.match(/^\/u\/([^/]+)$/);
  if (m) {
    const l = lang(request);
    const tx = TEXT[l];
    const t = parseToken(m[1]);
    const valid = t && (await campaignOf(env, t));
    if (method === 'GET') {
      if (!valid) return page(l, `<h1>${tx.title}</h1><p>${tx.invalid}</p>`, 404);
      return page(l, `<h1>${tx.title}</h1><p>${tx.ask}</p><form method="post"><button type="submit">${tx.btn}</button></form>`);
    }
    if (method === 'POST') {
      if (!valid) return page(l, `<h1>${tx.title}</h1><p>${tx.invalid}</p>`, 404);
      const already = await env.DB.prepare("SELECT 1 AS x FROM events WHERE token = ? AND type = 'unsub' LIMIT 1").bind(t.token).first();
      if (!already) {
        // descadastro sempre é gravado, mesmo acima do limite diário
        await env.DB.prepare('INSERT INTO events (ws, campaign, token, type, link, at) VALUES (?, ?, ?, ?, NULL, ?)').bind(t.ws, t.campaign, t.token, 'unsub', now()).run();
      }
      const body = await request.text().catch(() => '');
      if (/List-Unsubscribe=One-Click/i.test(body)) return new Response('OK', { headers: { 'content-type': 'text/plain' } });
      return page(l, `<h1>${tx.title}</h1><p>${tx.done}</p>`);
    }
  }

  // ---------------- API do app ----------------
  if (path === '/v1/register' && method === 'POST') {
    const b = await request.json().catch(() => ({}));
    const ws = String(b.workspaceId || '');
    const hash = String(b.secretHash || '').toLowerCase();
    if (!WS_RE.test(ws) || !HEX64.test(hash)) return json({ error: 'invalid' }, 400);
    const row = await env.DB.prepare('SELECT secret_hash FROM workspaces WHERE id = ?').bind(ws).first();
    if (row) return safeEqual(row.secret_hash, hash) ? json({ ok: true, existing: true }) : json({ error: 'conflict' }, 409);
    // limite global de novos espaços por dia (protege a cota gratuita do servidor comunitário)
    const key = `reg:${today()}`;
    const meta = await env.DB.prepare('SELECT value FROM meta WHERE key = ?').bind(key).first();
    const count = meta ? Number(meta.value) : 0;
    if (count >= num(env.MAX_REGISTRATIONS_PER_DAY, 2000)) return json({ error: 'busy' }, 429);
    await env.DB.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?').bind(key, String(count + 1), String(count + 1)).run();
    await env.DB.prepare('INSERT INTO workspaces (id, secret_hash, created_at, day) VALUES (?, ?, ?, ?)').bind(ws, hash, now(), today()).run();
    return json({ ok: true }, 201);
  }

  if (path === '/v1/campaigns' && method === 'POST') {
    const b = await request.json().catch(() => ({}));
    const ws = await authed(env, request, String(b.workspaceId || ''));
    if (!ws) return json({ error: 'unauthorized' }, 401);
    const cid = String(b.campaignId || '');
    if (!CID_RE.test(cid)) return json({ error: 'invalid campaign' }, 400);
    const links = Array.isArray(b.links) ? b.links.map(String).filter((u) => /^https?:\/\/[^\s]+$/i.test(u) && u.length <= 2048).slice(0, 200) : [];
    const exists = await env.DB.prepare('SELECT 1 AS x FROM campaigns WHERE ws = ? AND id = ?').bind(ws, cid).first();
    if (!exists && !(await take(env, ws, 'campaigns'))) return json({ error: 'limit' }, 429);
    await env.DB.prepare('INSERT INTO campaigns (ws, id, links, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(ws, id) DO UPDATE SET links = ?')
      .bind(ws, cid, JSON.stringify(links), now(), JSON.stringify(links)).run();
    return json({ ok: true, links: links.length });
  }

  m = path.match(/^\/v1\/campaigns\/([A-Za-z0-9_-]{1,64})$/);
  if (m && method === 'DELETE') {
    const ws = await authed(env, request, url.searchParams.get('workspaceId'));
    if (!ws) return json({ error: 'unauthorized' }, 401);
    await env.DB.prepare('DELETE FROM events WHERE ws = ? AND campaign = ?').bind(ws, m[1]).run();
    await env.DB.prepare('DELETE FROM campaigns WHERE ws = ? AND id = ?').bind(ws, m[1]).run();
    return json({ ok: true });
  }

  if (path === '/v1/stats' && method === 'GET') {
    const ws = await authed(env, request, url.searchParams.get('workspaceId'));
    if (!ws) return json({ error: 'unauthorized' }, 401);
    const cid = url.searchParams.get('campaignId') || '';
    const c = await env.DB.prepare('SELECT links FROM campaigns WHERE ws = ? AND id = ?').bind(ws, cid).first();
    if (!c) return json({ error: 'not found' }, 404);
    const rows = (await env.DB.prepare('SELECT token, type, link FROM events WHERE ws = ? AND campaign = ?').bind(ws, cid).all()).results || [];
    const per = new Map();
    const links = JSON.parse(c.links).map((u, i) => ({ i, url: u, clicks: 0 }));
    let opens = 0, clicks = 0;
    for (const r of rows) {
      const p = per.get(r.token) || { token: r.token, opens: 0, clicks: 0, unsubscribed: false };
      if (r.type === 'open') { p.opens++; opens++; }
      if (r.type === 'click') { p.clicks++; clicks++; if (links[r.link]) links[r.link].clicks++; }
      if (r.type === 'unsub') p.unsubscribed = true;
      per.set(r.token, p);
    }
    const perToken = [...per.values()];
    return json({
      opens, clicks,
      uniqueOpens: perToken.filter((p) => p.opens || p.clicks).length, // clique implica abertura
      uniqueClicks: perToken.filter((p) => p.clicks).length,
      unsubscribes: perToken.filter((p) => p.unsubscribed).length,
      perToken, links,
    });
  }

  if (path === '/v1/unsubscribes' && method === 'GET') {
    const ws = await authed(env, request, url.searchParams.get('workspaceId'));
    if (!ws) return json({ error: 'unauthorized' }, 401);
    const since = Number(url.searchParams.get('since') || 0) || 0;
    const rows = (await env.DB.prepare("SELECT token, campaign, at FROM events WHERE ws = ? AND type = 'unsub' AND at > ? ORDER BY at LIMIT 5000").bind(ws, since).all()).results || [];
    return json({ unsubscribes: rows, now: now() });
  }

  return json({ error: 'not found' }, 404);
}

export async function cleanup(env) {
  const days = num(env.RETENTION_DAYS, 180);
  const cutoff = now() - days * 86400_000;
  await env.DB.prepare('DELETE FROM events WHERE at < ?').bind(cutoff).run();
  await env.DB.prepare('DELETE FROM campaigns WHERE created_at < ? AND NOT EXISTS (SELECT 1 FROM events e WHERE e.ws = campaigns.ws AND e.campaign = campaigns.id)').bind(cutoff).run();
  await env.DB.prepare("DELETE FROM meta WHERE key LIKE 'reg:%' AND key < ?").bind(`reg:${new Date(now() - 7 * 86400_000).toISOString().slice(0, 10)}`).run();
}

export default {
  async fetch(request, env) {
    try { await ensureSchema(env); return await handle(request, env); }
    catch (e) { return json({ error: 'internal', detail: String(e && e.message || e) }, 500); }
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(ensureSchema(env).then(() => cleanup(env)));
  },
};
