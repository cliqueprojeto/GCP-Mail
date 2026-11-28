// GCP-Mail · endpoint de rastreamento (Cloudflare Workers + KV)
// Rotas: /health · /o/<token>.gif (abertura) · /c/<token>?u=<url> (clique)
//        /u/<token> (descadastro, GET mostra página, POST = um clique) · /stats/<campanha>
// O token tem o formato "<campanhaId>~<aleatório>". Nenhum dado pessoal é guardado: só tokens e contadores.

const GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), (c) => c.charCodeAt(0));
const cors = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };

function campaignOf(token) {
  const i = token.indexOf('~');
  return i > 0 ? token.slice(0, i) : null;
}

async function bump(env, key, field, token) {
  const raw = await env.GCP_TRACK.get(key);
  const s = raw ? JSON.parse(raw) : { opens: 0, clicks: 0, openTokens: [], clickTokens: [], unsubscribed: [] };
  if (field === 'open') { s.opens++; if (!s.openTokens.includes(token)) s.openTokens.push(token); }
  if (field === 'click') { s.clicks++; if (!s.clickTokens.includes(token)) s.clickTokens.push(token); }
  if (field === 'unsub' && !s.unsubscribed.includes(token)) s.unsubscribed.push(token);
  await env.GCP_TRACK.put(key, JSON.stringify(s));
}

const page = (title, body) => new Response(
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>` +
  `<body style="font-family:system-ui,sans-serif;background:#f6f4fe;color:#1d1838;display:grid;place-items:center;min-height:100vh;margin:0">` +
  `<main style="background:#fff;padding:32px;border-radius:16px;max-width:420px;text-align:center;box-shadow:0 8px 30px rgba(28,22,60,.1)">${body}</main></body></html>`,
  { headers: { 'Content-Type': 'text/html; charset=utf-8', ...cors } });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const [, kind, rawToken = ''] = url.pathname.split('/');
    const token = decodeURIComponent(rawToken.replace(/\.gif$/, ''));
    const cid = campaignOf(token);

    if (kind === 'health') return Response.json({ ok: true, service: 'gcp-mail-tracking' }, { headers: cors });

    if (kind === 'o' && cid) {
      ctx.waitUntil(bump(env, `c:${cid}`, 'open', token));
      return new Response(GIF, { headers: { 'Content-Type': 'image/gif', ...cors } });
    }

    if (kind === 'c' && cid) {
      const target = url.searchParams.get('u') || '';
      if (!/^https?:\/\//i.test(target)) return new Response('Link inválido', { status: 400 });
      ctx.waitUntil(bump(env, `c:${cid}`, 'click', token));
      return Response.redirect(target, 302);
    }

    if (kind === 'u' && cid) {
      if (request.method === 'POST' || url.searchParams.get('confirm') === '1') {
        await bump(env, `c:${cid}`, 'unsub', token);
        return page('Descadastro confirmado', '<h1 style="margin:0 0 8px">Pronto!</h1><p>Você não receberá mais e-mails desta lista.</p>');
      }
      return page('Descadastrar', `<h1 style="margin:0 0 8px">Descadastrar</h1><p>Deseja parar de receber estes e-mails?</p>` +
        `<form method="post"><button style="background:#5e3feb;color:#fff;border:0;border-radius:10px;padding:12px 20px;font-weight:700;font-size:15px;cursor:pointer">Confirmar descadastro</button></form>`);
    }

    if (kind === 'stats' && rawToken) {
      if (env.STATS_KEY && request.headers.get('Authorization') !== `Bearer ${env.STATS_KEY}` && url.searchParams.get('key') !== env.STATS_KEY) {
        return new Response('Não autorizado', { status: 401, headers: cors });
      }
      const raw = await env.GCP_TRACK.get(`c:${decodeURIComponent(rawToken)}`);
      const s = raw ? JSON.parse(raw) : { opens: 0, clicks: 0, openTokens: [], clickTokens: [], unsubscribed: [] };
      return Response.json({ opens: s.opens, uniqueOpens: s.openTokens.length, clicks: s.clicks, uniqueClicks: s.clickTokens.length, unsubscribed: s.unsubscribed }, { headers: cors });
    }

    return new Response('GCP-Mail tracking', { status: 404, headers: cors });
  },
};
