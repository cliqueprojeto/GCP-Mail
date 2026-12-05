// GCP-Mail · sincronização entre aparelhos (só no Cloud Run + Firestore).
//
// Guarda o que existe apenas no app — adiados feitos no GCP-Mail, marcadores e categorias manuais — para
// o computador e o celular da mesma pessoa ficarem iguais. Nada de e-mail passa por aqui: cada mensagem
// chega como SHA-256("conta|Message-ID"), e a pessoa é identificada pelo ID token do Google (verificado
// no próprio Google; ele não dá acesso a nada da conta).
//
// POST /v2/sync  Authorization: Bearer <ID token>
//   corpo: { since: number, items?: [{k,s,r,t,c,at}], docs?: { tags, categories, rules, at } }
//   resposta: { now, items: [...alterados depois de since], docs: {tags, categories, at} | null }
//   { wipe: true } apaga todos os dados desta pessoa (ao desligar a sincronização)
//
// Firestore: syncUsers/{sha256(email)} { docs, docsAt, updatedAt } · syncUsers/{h}/items/{k} { s,r,t,c,at,srv }
import { Firestore } from '@google-cloud/firestore';

const CLIENT_IDS = (process.env.GOOGLE_CLIENT_IDS || '230618927284-9m8p2jtutsup99mrt6g573umrelv4ak9.apps.googleusercontent.com').split(',').map((s) => s.trim()).filter(Boolean);
const K_RE = /^[0-9a-f]{64}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;
const MAX_ITEMS = 500;

const db = new Firestore({ ignoreUndefinedProperties: true });
const tokenCache = new Map();

const json = (data, status = 200) => ({ status, body: JSON.stringify(data) });
const sha = async (t) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function verify(idToken) {
  const hit = tokenCache.get(idToken);
  if (hit && hit.exp > Date.now()) return hit.email;
  const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
  if (!r.ok) return null;
  const v = await r.json();
  const okIss = v.iss === 'accounts.google.com' || v.iss === 'https://accounts.google.com';
  const okAud = CLIENT_IDS.includes(v.aud) || CLIENT_IDS.includes(v.azp);
  const exp = Number(v.exp) * 1000;
  if (!okIss || !okAud || String(v.email_verified) !== 'true' || !v.email || !(exp > Date.now())) return null;
  const email = String(v.email).toLowerCase();
  if (tokenCache.size > 5000) tokenCache.clear();
  tokenCache.set(idToken, { email, exp: Math.min(exp, Date.now() + 10 * 60_000) });
  return email;
}

const str = (v, n) => (typeof v === 'string' && v.length <= n ? v : null);
function cleanItem(i) {
  if (!i || !K_RE.test(String(i.k))) return null;
  const tags = Array.isArray(i.t) ? i.t.filter((x) => typeof x === 'string' && ID_RE.test(x)).slice(0, 50) : [];
  const at = Number(i.at);
  return { k: i.k, s: str(i.s, 40), r: str(i.r, 40), t: tags, c: str(i.c, 80), at: Number.isFinite(at) && at > 0 ? Math.min(at, Date.now() + 60_000) : Date.now() };
}
function cleanDocs(d) {
  if (!d || typeof d !== 'object') return null;
  const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && ID_RE.test(String(x.id))).slice(0, 300) : []);
  const at = Number(d.at);
  return { tags: list(d.tags), categories: list(d.categories), rules: Array.isArray(d.rules) ? list(d.rules) : null, at: Number.isFinite(at) && at > 0 ? Math.min(at, Date.now() + 60_000) : Date.now() };
}

/** Trata /v2/sync. Recebe método, cabeçalho Authorization e o corpo (texto). */
export async function handleSync(method, auth, raw) {
  if (method === 'OPTIONS') return { status: 204, body: '' };
  if (method !== 'POST') return json({ error: 'method' }, 405);
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const email = token ? await verify(token).catch(() => null) : null;
  if (!email) return json({ error: 'auth' }, 401);
  let body;
  try { body = JSON.parse(raw || '{}'); } catch { return json({ error: 'json' }, 400); }
  const user = db.collection('syncUsers').doc(await sha(email));
  const items = user.collection('items');
  const now = Date.now();

  // Desligou a sincronização: apaga tudo desta pessoa na nuvem
  if (body.wipe === true) {
    for (;;) {
      const snap = await items.limit(400).get();
      if (snap.empty) break;
      const batch = db.batch();
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await user.delete();
    return json({ ok: true, wiped: true });
  }

  // 1. Grava o que este aparelho mudou (vale a alteração mais recente)
  const incoming = (Array.isArray(body.items) ? body.items : []).slice(0, MAX_ITEMS).map(cleanItem).filter(Boolean);
  if (incoming.length) {
    const refs = incoming.map((i) => items.doc(i.k));
    const cur = await db.getAll(...refs);
    const batch = db.batch();
    incoming.forEach((i, n) => {
      const prev = cur[n].exists ? cur[n].data() : null;
      if (prev && prev.at > i.at) return;
      batch.set(refs[n], { s: i.s, r: i.r, t: i.t, c: i.c, at: i.at, srv: now });
    });
    await batch.commit();
  }
  const userSnap = await user.get();
  const meta = userSnap.exists ? userSnap.data() : {};
  const docs = cleanDocs(body.docs);
  if (docs && !(meta.docsAt > docs.at)) {
    // regras só são gravadas quando o app as envia (versões antigas não enviam e não apagam as existentes)
    const next = { tags: docs.tags, categories: docs.categories, ...(docs.rules ? { rules: docs.rules } : meta.docs?.rules ? { rules: meta.docs.rules } : {}) };
    await user.set({ docs: next, docsAt: docs.at, updatedAt: now }, { merge: true });
    meta.docs = next;
    meta.docsAt = docs.at;
  } else if (incoming.length || !userSnap.exists) {
    await user.set({ updatedAt: now }, { merge: true });
  }

  // 2. Devolve o que mudou desde a última conversa deste aparelho
  const since = Number(body.since) || 0;
  const snap = await items.where('srv', '>', since).orderBy('srv').limit(2000).get();
  let last = since;
  const out = snap.docs.map((d) => { const v = d.data(); last = Math.max(last, v.srv); return { k: d.id, s: v.s ?? null, r: v.r ?? null, t: v.t ?? [], c: v.c ?? null, at: v.at }; });
  const more = snap.size >= 2000;
  return json({ now: more ? last : Math.max(now, last), more, items: out, docs: meta.docs ? { ...meta.docs, at: meta.docsAt ?? 0 } : null });
}
