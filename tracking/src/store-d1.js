// Armazenamento em Cloudflare D1 (SQLite) para o servidor de rastreamento.

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS workspaces ( id TEXT PRIMARY KEY, secret_hash TEXT NOT NULL, created_at INTEGER NOT NULL, day TEXT NOT NULL DEFAULT '', day_events INTEGER NOT NULL DEFAULT 0, day_campaigns INTEGER NOT NULL DEFAULT 0 )`,
  `CREATE TABLE IF NOT EXISTS campaigns ( ws TEXT NOT NULL, id TEXT NOT NULL, links TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, PRIMARY KEY (ws, id) )`,
  `CREATE TABLE IF NOT EXISTS events ( ws TEXT NOT NULL, campaign TEXT NOT NULL, token TEXT NOT NULL, type TEXT NOT NULL, link INTEGER, at INTEGER NOT NULL )`,
  `CREATE INDEX IF NOT EXISTS events_campaign ON events (ws, campaign)`,
  `CREATE INDEX IF NOT EXISTS events_token ON events (token, type, at)`,
  `CREATE INDEX IF NOT EXISTS events_at ON events (at)`,
  `CREATE TABLE IF NOT EXISTS meta ( key TEXT PRIMARY KEY, value TEXT NOT NULL )`,
];

const ready = new WeakSet();

export function d1Store(DB) {
  const q = (sql, ...a) => DB.prepare(sql).bind(...a);
  return {
    name: 'cloudflare-d1',
    /** Cria as tabelas na primeira requisição (o botão de implantação não precisa aplicar migrações). */
    async init() {
      if (ready.has(DB)) return;
      for (const sql of SCHEMA) await DB.prepare(sql).run();
      ready.add(DB);
    },
    getWorkspace: (ws) => q('SELECT secret_hash, day, day_events, day_campaigns FROM workspaces WHERE id = ?', ws).first(),
    resetDay: (ws, day) => q('UPDATE workspaces SET day = ?, day_events = 0, day_campaigns = 0 WHERE id = ?', day, ws).run(),
    increment: (ws, col) => q(`UPDATE workspaces SET ${col === 'day_events' ? 'day_events' : 'day_campaigns'} = ${col === 'day_events' ? 'day_events' : 'day_campaigns'} + 1 WHERE id = ?`, ws).run(),
    createWorkspace: (w) => q('INSERT INTO workspaces (id, secret_hash, created_at, day) VALUES (?, ?, ?, ?)', w.id, w.secret_hash, w.created_at, w.day).run(),
    getCampaign: (ws, cid) => q('SELECT links FROM campaigns WHERE ws = ? AND id = ?', ws, cid).first(),
    upsertCampaign: (ws, cid, links, at) => q('INSERT INTO campaigns (ws, id, links, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(ws, id) DO UPDATE SET links = ?', ws, cid, links, at, links).run(),
    async deleteCampaign(ws, cid) {
      await q('DELETE FROM events WHERE ws = ? AND campaign = ?', ws, cid).run();
      await q('DELETE FROM campaigns WHERE ws = ? AND id = ?', ws, cid).run();
    },
    insertEvent: (e) => q('INSERT INTO events (ws, campaign, token, type, link, at) VALUES (?, ?, ?, ?, ?, ?)', e.ws, e.campaign, e.token, e.type, e.link ?? null, e.at).run(),
    hasRecentOpen: async (token, since) => !!(await q("SELECT 1 AS x FROM events WHERE token = ? AND type = 'open' AND at > ? LIMIT 1", token, since).first()),
    hasUnsub: async (token) => !!(await q("SELECT 1 AS x FROM events WHERE token = ? AND type = 'unsub' LIMIT 1", token).first()),
    listEvents: async (ws, cid) => (await q('SELECT token, type, link FROM events WHERE ws = ? AND campaign = ?', ws, cid).all()).results || [],
    listUnsubs: async (ws, since) => (await q("SELECT token, campaign, at FROM events WHERE ws = ? AND type = 'unsub' AND at > ? ORDER BY at LIMIT 5000", ws, since).all()).results || [],
    getMeta: async (key) => (await q('SELECT value FROM meta WHERE key = ?', key).first())?.value ?? null,
    setMeta: (key, value) => q('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = ?', key, value, value).run(),
    async cleanup(cutoff, oldRegKey) {
      await q('DELETE FROM events WHERE at < ?', cutoff).run();
      await q('DELETE FROM campaigns WHERE created_at < ? AND NOT EXISTS (SELECT 1 FROM events e WHERE e.ws = campaigns.ws AND e.campaign = campaigns.id)', cutoff).run();
      await q("DELETE FROM meta WHERE key LIKE 'reg:%' AND key < ?", oldRegKey).run();
    },
  };
}
