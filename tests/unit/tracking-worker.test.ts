// Testa o servidor de rastreamento (tracking/src/index.js) com um D1 simulado em SQLite (node:sqlite).
import { describe, expect, it, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
// @ts-expect-error módulo JS sem tipos
import worker, { cleanup } from '../../tracking/src/index.js';

function d1(db: DatabaseSync) {
  return {
    prepare(sql: string) {
      let args: unknown[] = [];
      const st = {
        bind(...a: unknown[]) { args = a.map((x) => (x === undefined ? null : x)); return st; },
        async first() { return (db.prepare(sql).get(...(args as never[])) as Record<string, unknown> | undefined) ?? null; },
        async all() { return { results: db.prepare(sql).all(...(args as never[])) }; },
        async run() { db.prepare(sql).run(...(args as never[])); return { success: true }; },
      };
      return st;
    },
  };
}

let env: Record<string, unknown>;
const B = 'https://t.example';
const call = (path: string, init: RequestInit = {}) => worker.fetch(new Request(B + path, init), env) as Promise<Response>;
async function sha(s: string) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join(''); }
const WS_A = 'AAAAAAAAAAAAAAAAAAAAAA', SEC_A = 'secret-a-0123456789-abcdefghijklmnop';
const WS_B = 'BBBBBBBBBBBBBBBBBBBBBB', SEC_B = 'secret-b-0123456789-abcdefghijklmnop';
const auth = (s: string) => ({ authorization: `Bearer ${s}`, 'content-type': 'application/json' });

async function register(ws: string, sec: string) {
  return call('/v1/register', { method: 'POST', body: JSON.stringify({ workspaceId: ws, secretHash: await sha(sec) }), headers: { 'content-type': 'application/json' } });
}
async function campaign(ws: string, sec: string, id: string, links: string[]) {
  return call('/v1/campaigns', { method: 'POST', headers: auth(sec), body: JSON.stringify({ workspaceId: ws, campaignId: id, links }) });
}

beforeEach(() => {
  // esquema também é criado pelo próprio worker; aqui aplicamos a migração para testar os dois caminhos
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('tracking/migrations/0001_init.sql', 'utf8'));
  env = { DB: d1(db), MAX_EVENTS_PER_DAY: '5', MAX_CAMPAIGNS_PER_DAY: '2' };
});

describe('servidor de rastreamento', () => {
  it('saúde', async () => {
    const r = await call('/v1/health');
    expect((await r.json()).ok).toBe(true);
  });

  it('registro idempotente e conflito com outro segredo', async () => {
    expect((await register(WS_A, SEC_A)).status).toBe(201);
    expect((await register(WS_A, SEC_A)).status).toBe(200);
    expect((await register(WS_A, SEC_B)).status).toBe(409);
    expect((await call('/v1/register', { method: 'POST', body: '{"workspaceId":"x","secretHash":"y"}' })).status).toBe(400);
  });

  it('isolamento: um espaço não lê o outro', async () => {
    await register(WS_A, SEC_A); await register(WS_B, SEC_B);
    expect((await campaign(WS_A, SEC_A, 'cmp1', ['https://a.com'])).status).toBe(200);
    expect((await campaign(WS_A, SEC_B, 'cmp1', ['https://evil.com'])).status).toBe(401);
    expect((await call(`/v1/stats?workspaceId=${WS_A}&campaignId=cmp1`, { headers: auth(SEC_B) })).status).toBe(401);
    expect((await call(`/v1/stats?workspaceId=${WS_B}&campaignId=cmp1`, { headers: auth(SEC_B) })).status).toBe(404);
    expect((await call(`/v1/stats?workspaceId=${WS_A}&campaignId=cmp1`)).status).toBe(401);
  });

  it('pixel, clique só para links registrados e estatísticas', async () => {
    await register(WS_A, SEC_A);
    await campaign(WS_A, SEC_A, 'cmp1', ['https://site.com/a', 'javascript:alert(1)', 'https://site.com/b']);
    const tk = `${WS_A}.cmp1.rand0123456789`;
    const gif = await call(`/o/${tk}.gif`);
    expect(gif.headers.get('content-type')).toBe('image/gif');
    expect(gif.headers.get('cache-control')).toContain('no-store');
    await call(`/o/${tk}.gif`); // deduplicado na mesma hora
    const c = await call(`/c/${tk}/1`, { redirect: 'manual' });
    expect(c.status).toBe(302);
    expect(c.headers.get('location')).toBe('https://site.com/b'); // javascript: foi descartado no registro
    expect((await call(`/c/${tk}/9`)).status).toBe(404);
    expect((await call(`/c/${WS_A}.outra.rand0123456789/0`)).status).toBe(404);
    // token de espaço desconhecido: gif servido, nada gravado
    expect((await call(`/o/${WS_B}.cmp1.rand0123456789.gif`)).status).toBe(200);
    const s = await (await call(`/v1/stats?workspaceId=${WS_A}&campaignId=cmp1`, { headers: auth(SEC_A) })).json();
    expect(s.opens).toBe(1);
    expect(s.clicks).toBe(1);
    expect(s.uniqueOpens).toBe(1);
    expect(s.uniqueClicks).toBe(1);
    expect(s.links[1]).toMatchObject({ url: 'https://site.com/b', clicks: 1 });
  });

  it('descadastro: página, POST e um clique (RFC 8058)', async () => {
    await register(WS_A, SEC_A);
    await campaign(WS_A, SEC_A, 'cmp1', []);
    const tk = `${WS_A}.cmp1.rand0123456789`;
    const page = await call(`/u/${tk}`, { headers: { 'accept-language': 'es-ES,es;q=0.9' } });
    expect(await page.text()).toContain('Darse de baja');
    const done = await call(`/u/${tk}`, { method: 'POST' });
    expect(await done.text()).toContain('Pronto');
    const tk2 = `${WS_A}.cmp1.other0123456789`;
    const one = await call(`/u/${tk2}`, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    expect(await one.text()).toBe('OK');
    expect((await call(`/u/${WS_B}.cmp1.rand0123456789`)).status).toBe(404);
    const u = await (await call(`/v1/unsubscribes?workspaceId=${WS_A}&since=0`, { headers: auth(SEC_A) })).json();
    expect(u.unsubscribes.map((x: { token: string }) => x.token).sort()).toEqual([tk2, tk].sort());
    const s = await (await call(`/v1/stats?workspaceId=${WS_A}&campaignId=cmp1`, { headers: auth(SEC_A) })).json();
    expect(s.unsubscribes).toBe(2);
  });

  it('limites diários e exclusão', async () => {
    await register(WS_A, SEC_A);
    expect((await campaign(WS_A, SEC_A, 'c1', ['https://x.com'])).status).toBe(200);
    expect((await campaign(WS_A, SEC_A, 'c2', [])).status).toBe(200);
    expect((await campaign(WS_A, SEC_A, 'c3', [])).status).toBe(429);
    expect((await campaign(WS_A, SEC_A, 'c1', ['https://y.com'])).status).toBe(200); // atualizar não conta
    for (let i = 0; i < 8; i++) {
      const r = await call(`/c/${WS_A}.c1.tok${i}000000000/0`, { redirect: 'manual' });
      expect(r.status).toBe(302); // continua redirecionando mesmo acima do limite
    }
    const s = await (await call(`/v1/stats?workspaceId=${WS_A}&campaignId=c1`, { headers: auth(SEC_A) })).json();
    expect(s.clicks).toBe(5);
    expect((await call(`/v1/campaigns/c1?workspaceId=${WS_A}`, { method: 'DELETE', headers: auth(SEC_A) })).status).toBe(200);
    expect((await call(`/v1/stats?workspaceId=${WS_A}&campaignId=c1`, { headers: auth(SEC_A) })).status).toBe(404);
    await cleanup(env);
  });
});
