-- GCP-Mail · servidor de rastreamento (Cloudflare D1)
CREATE TABLE IF NOT EXISTS workspaces (
  id TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  day TEXT NOT NULL DEFAULT '',
  day_events INTEGER NOT NULL DEFAULT 0,
  day_campaigns INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS campaigns (
  ws TEXT NOT NULL,
  id TEXT NOT NULL,
  links TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (ws, id)
);

CREATE TABLE IF NOT EXISTS events (
  ws TEXT NOT NULL,
  campaign TEXT NOT NULL,
  token TEXT NOT NULL,
  type TEXT NOT NULL, -- open | click | unsub
  link INTEGER,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS events_campaign ON events (ws, campaign);
CREATE INDEX IF NOT EXISTS events_token ON events (token, type, at);
CREATE INDEX IF NOT EXISTS events_at ON events (at);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
