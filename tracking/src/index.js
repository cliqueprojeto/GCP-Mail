// GCP-Mail · servidor de rastreamento para Cloudflare Workers + D1 (plano gratuito).
// A lógica das rotas está em core.js; o mesmo servidor roda no Google Cloud Run (server.js + Firestore).
import { handle, cleanup as runCleanup, json, parseToken } from './core.js';
import { d1Store } from './store-d1.js';

export { parseToken };

export async function cleanup(env) {
  const store = d1Store(env.DB);
  await store.init();
  await runCleanup(env, store);
}

export default {
  async fetch(request, env) {
    try {
      const store = d1Store(env.DB);
      await store.init();
      return await handle(request, env, store);
    } catch (e) { return json({ error: 'internal', detail: String(e && e.message || e) }, 500); }
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(cleanup(env));
  },
};
