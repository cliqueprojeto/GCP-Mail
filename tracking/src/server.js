// GCP-Mail · servidor de rastreamento para Google Cloud Run + Firestore.
// Mesmas rotas do Worker da Cloudflare (core.js). Porta: $PORT (Cloud Run define 8080).
import http from 'node:http';
import { handle, cleanup, json } from './core.js';
import { firestoreStore } from './store-firestore.js';

const env = {
  RETENTION_DAYS: process.env.RETENTION_DAYS || '180',
  MAX_EVENTS_PER_DAY: process.env.MAX_EVENTS_PER_DAY || '20000',
  MAX_CAMPAIGNS_PER_DAY: process.env.MAX_CAMPAIGNS_PER_DAY || '50',
  MAX_REGISTRATIONS_PER_DAY: process.env.MAX_REGISTRATIONS_PER_DAY || '2000',
};
const store = firestoreStore();

// Limpeza diária sem agendador pago: roda no máximo uma vez por dia, depois de uma requisição.
let lastCleanupDay = '';
function maybeCleanup() {
  const day = new Date().toISOString().slice(0, 10);
  if (day === lastCleanupDay) return;
  lastCleanupDay = day;
  void (async () => {
    if ((await store.getMeta('cleanup')) === day) return;
    await store.setMeta('cleanup', day);
    await cleanup(env, store);
  })().catch((e) => console.error('cleanup', e));
}

async function toRequest(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0];
  const url = `${proto}://${req.headers.host || 'localhost'}${req.url}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  let body;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    const chunks = [];
    let size = 0;
    for await (const c of req) { size += c.length; if (size > 512 * 1024) throw new Error('payload too large'); chunks.push(c); }
    body = Buffer.concat(chunks);
  }
  return new Request(url, { method: req.method, headers, body });
}

const server = http.createServer(async (req, res) => {
  let response;
  try { response = await handle(await toRequest(req), env, store); }
  catch (e) { console.error(e); response = json({ error: 'internal' }, 500); }
  const headers = {};
  response.headers.forEach((v, k) => { headers[k] = v; });
  res.writeHead(response.status, headers);
  res.end(req.method === 'HEAD' || !response.body ? undefined : Buffer.from(await response.arrayBuffer()));
  maybeCleanup();
});

const port = Number(process.env.PORT || 8080);
server.listen(port, () => console.log(`gcp-mail-tracking (Cloud Run) na porta ${port}`));
