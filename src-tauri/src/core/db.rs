//! Armazenamento local (SQLite com FTS5).
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};

use rusqlite::{params, params_from_iter, Connection, OptionalExtension};
use serde_json::Value;

use super::types::*;

#[derive(Clone)]
pub struct Db {
    conn: Arc<Mutex<Connection>>,
    pub path: Option<PathBuf>,
}

const SCHEMA: &str = r#"
PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, json TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS folders(
  account_id TEXT NOT NULL, path TEXT NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL,
  uidvalidity INTEGER, unread INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(account_id, path));
CREATE TABLE IF NOT EXISTS messages(
  id TEXT PRIMARY KEY, account_id TEXT NOT NULL, folder TEXT NOT NULL, uid INTEGER NOT NULL,
  message_id TEXT, thread_id TEXT NOT NULL, subject TEXT NOT NULL, from_name TEXT, from_email TEXT NOT NULL,
  to_json TEXT NOT NULL, cc_json TEXT NOT NULL, date TEXT NOT NULL, ts INTEGER NOT NULL, snippet TEXT NOT NULL,
  seen INTEGER NOT NULL, flagged INTEGER NOT NULL, answered INTEGER NOT NULL, has_attachments INTEGER NOT NULL,
  size INTEGER, category TEXT NOT NULL, tags_json TEXT NOT NULL DEFAULT '[]', snoozed_until TEXT,
  archived INTEGER NOT NULL DEFAULT 0, list_unsubscribe TEXT, in_reply_to TEXT, references_json TEXT NOT NULL DEFAULT '[]',
  pop_uidl TEXT);
CREATE INDEX IF NOT EXISTS idx_msg_folder ON messages(account_id, folder, uid);
CREATE INDEX IF NOT EXISTS idx_msg_ts ON messages(ts DESC);
CREATE INDEX IF NOT EXISTS idx_msg_thread ON messages(thread_id);
CREATE TABLE IF NOT EXISTS bodies(id TEXT PRIMARY KEY, raw BLOB NOT NULL);
CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(id UNINDEXED, subject, sender, recipients, snippet, body, tokenize='unicode61 remove_diacritics 2');
CREATE TABLE IF NOT EXISTS docs(collection TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(collection, id));
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS deleted_templates(id TEXT PRIMARY KEY, deleted_at INTEGER NOT NULL);
"#;

/// Adiado no Gmail (a data de volta não é exposta pelo IMAP).
pub const GMAIL_SNOOZE: &str = "9999-12-31T23:59:59+00:00";

fn now_ms() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

impl Db {
    pub fn open(path: &Path) -> Result<Self, String> {
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }
        let conn = Connection::open(path).map_err(|e| e.to_string())?;
        conn.execute_batch(SCHEMA).map_err(|e| e.to_string())?;
        Self::migrate(&conn);
        Ok(Self { conn: Arc::new(Mutex::new(conn)), path: Some(path.to_path_buf()) })
    }

    pub fn memory() -> Self {
        let conn = Connection::open_in_memory().unwrap();
        conn.execute_batch(SCHEMA).unwrap();
        Self::migrate(&conn);
        Self { conn: Arc::new(Mutex::new(conn)), path: None }
    }

    /// Migrações leves de esquema (colunas novas em bancos já existentes).
    fn migrate(conn: &Connection) {
        let has = |col: &str| conn.prepare(&format!("SELECT {col} FROM messages LIMIT 0")).is_ok();
        if !has("attachment_names") {
            let _ = conn.execute_batch("ALTER TABLE messages ADD COLUMN attachment_names TEXT NOT NULL DEFAULT '[]'");
        }
        // Adiados que voltaram: sobem para o topo da caixa (como no Gmail) sem perder a data original.
        if !has("resurfaced_at") {
            let _ = conn.execute_batch("ALTER TABLE messages ADD COLUMN resurfaced_at TEXT; ALTER TABLE messages ADD COLUMN bump_ts INTEGER;");
        }
        // Desempenho: índices para as consultas da barra lateral e das caixas "todas as pastas",
        // e WAL para leituras não esperarem gravações da sincronização.
        let _ = conn.execute_batch(
            "CREATE VIRTUAL TABLE IF NOT EXISTS attachments_fts USING fts5(id UNINDEXED, filename, content, tokenize='unicode61 remove_diacritics 2');
             CREATE TABLE IF NOT EXISTS attachment_indexed(message_id TEXT PRIMARY KEY, indexed_at INTEGER NOT NULL);
             CREATE INDEX IF NOT EXISTS idx_msg_seen ON messages(seen, account_id);
             CREATE INDEX IF NOT EXISTS idx_msg_mid ON messages(account_id, message_id);
             CREATE INDEX IF NOT EXISTS idx_msg_acc_folder_ts ON messages(account_id, folder, ts DESC);
             CREATE INDEX IF NOT EXISTS idx_msg_snooze ON messages(snoozed_until) WHERE snoozed_until IS NOT NULL;
             CREATE INDEX IF NOT EXISTS idx_msg_flagged ON messages(flagged) WHERE flagged = 1;
             CREATE INDEX IF NOT EXISTS idx_msg_att ON messages(has_attachments) WHERE has_attachments = 1;
             CREATE INDEX IF NOT EXISTS idx_folders_role ON folders(account_id, role);",
        );
        let _ = conn.pragma_update(None, "journal_mode", "WAL");
        let _ = conn.pragma_update(None, "synchronous", "NORMAL");
        let _ = conn.pragma_update(None, "temp_store", "MEMORY");
        let _ = conn.pragma_update(None, "cache_size", -32000i64);
        let _ = conn.execute_batch("PRAGMA optimize");
    }

    /// Mensagens com anexo ainda sem nomes conhecidos: (pasta, uid).
    pub fn missing_attachment_names(&self, account_id: &str, limit: u32) -> Vec<(String, u32)> {
        self.with(|c| {
            let mut st = c.prepare("SELECT folder, uid FROM messages WHERE account_id=? AND has_attachments=1 AND attachment_names='[]' AND pop_uidl IS NULL ORDER BY ts DESC LIMIT ?")?;
            let rows = st.query_map(params![account_id, limit], |r| Ok((r.get::<_, String>(0)?, r.get::<_, u32>(1)?)))?;
            Ok(rows.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
    }

    pub fn set_attachment_names(&self, id: &str, names: &[String]) -> Result<(), String> {
        if names.is_empty() {
            return Ok(());
        }
        let j = serde_json::to_string(names).unwrap();
        self.with(|c| c.execute("UPDATE messages SET attachment_names=?, has_attachments=1 WHERE id=?", params![j, id]).map(|_| ()))
    }

    /// Marca como lidas todas as mensagens que combinam com a consulta. Retorna os ids alterados.
    pub fn mark_all_read(&self, q: &MessageQuery) -> Result<Vec<String>, String> {
        let mut q2 = q.clone();
        q2.unread = Some(true);
        q2.limit = Some(100_000);
        q2.offset = None;
        let ids: Vec<String> = self.query(&q2)?.into_iter().map(|m| m.id).collect();
        self.update_flags_local(&ids, Some(true), None)?;
        Ok(ids)
    }

    pub fn with<T>(&self, f: impl FnOnce(&Connection) -> rusqlite::Result<T>) -> Result<T, String> {
        let c = self.conn.lock().map_err(|_| "db lock".to_string())?;
        f(&c).map_err(|e| e.to_string())
    }

    // ---------- meta ----------
    pub fn meta_get(&self, key: &str) -> Option<String> {
        self.with(|c| c.query_row("SELECT value FROM meta WHERE key=?", [key], |r| r.get(0)).optional()).ok().flatten()
    }
    pub fn meta_set(&self, key: &str, value: Option<&str>) -> Result<(), String> {
        self.with(|c| match value {
            Some(v) => c.execute("INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [key, v]).map(|_| ()),
            None => c.execute("DELETE FROM meta WHERE key=?", [key]).map(|_| ()),
        })
    }

    // ---------- documentos ----------
    pub fn doc_list(&self, collection: &str) -> Result<Vec<Value>, String> {
        self.with(|c| {
            let mut st = c.prepare("SELECT json FROM docs WHERE collection=? ORDER BY updated_at ASC")?;
            let rows = st.query_map([collection], |r| r.get::<_, String>(0))?;
            Ok(rows.filter_map(|r| r.ok()).filter_map(|s| serde_json::from_str(&s).ok()).collect())
        })
    }
    pub fn doc_get(&self, collection: &str, id: &str) -> Result<Option<Value>, String> {
        let s: Option<String> = self.with(|c| c.query_row("SELECT json FROM docs WHERE collection=? AND id=?", [collection, id], |r| r.get(0)).optional())?;
        Ok(s.and_then(|s| serde_json::from_str(&s).ok()))
    }
    pub fn doc_put(&self, collection: &str, doc: &Value) -> Result<Value, String> {
        let id = doc.get("id").and_then(|v| v.as_str()).ok_or("documento sem id")?.to_string();
        let json = serde_json::to_string(doc).map_err(|e| e.to_string())?;
        self.with(|c| {
            c.execute(
                "INSERT INTO docs(collection,id,json,updated_at) VALUES(?,?,?,?) ON CONFLICT(collection,id) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at",
                params![collection, id, json, now_ms()],
            )
        })?;
        Ok(doc.clone())
    }
    pub fn doc_delete(&self, collection: &str, id: &str) -> Result<(), String> {
        self.with(|c| {
            let tx = c.unchecked_transaction()?;
            let removed = tx.execute("DELETE FROM docs WHERE collection=? AND id=?", [collection, id])?;
            if removed > 0 && collection == "templates" {
                tx.execute(
                    "INSERT INTO deleted_templates(id,deleted_at) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET deleted_at=excluded.deleted_at",
                    params![id, now_ms()],
                )?;
            }
            tx.commit()
        })
    }
    pub fn all_docs(&self) -> Result<Vec<(String, Value)>, String> {
        self.with(|c| {
            let mut st = c.prepare("SELECT collection, json FROM docs ORDER BY collection, updated_at")?;
            let rows = st.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
            Ok(rows.filter_map(|r| r.ok()).filter_map(|(c, s)| serde_json::from_str(&s).ok().map(|v| (c, v))).collect())
        })
    }

    // ---------- contas ----------
    pub fn accounts(&self) -> Result<Vec<Account>, String> {
        self.with(|c| {
            let mut st = c.prepare("SELECT json FROM accounts ORDER BY sort, rowid")?;
            let rows = st.query_map([], |r| r.get::<_, String>(0))?;
            Ok(rows.filter_map(|r| r.ok()).filter_map(|s| serde_json::from_str(&s).ok()).collect())
        })
    }
    pub fn account(&self, id: &str) -> Result<Account, String> {
        let s: Option<String> = self.with(|c| c.query_row("SELECT json FROM accounts WHERE id=?", [id], |r| r.get(0)).optional())?;
        s.and_then(|s| serde_json::from_str(&s).ok()).ok_or_else(|| "Conta não encontrada".to_string())
    }
    /// Ordem personalizada das contas (barra lateral, seletor e atalhos Alt+1…9).
    pub fn reorder_accounts(&self, ids: &[String]) -> Result<(), String> {
        self.with(|c| {
            for (i, id) in ids.iter().enumerate() {
                c.execute("UPDATE accounts SET sort=? WHERE id=?", params![i as i64 + 1, id])?;
            }
            Ok(())
        })
    }

    pub fn save_account(&self, a: &Account) -> Result<(), String> {
        let json = serde_json::to_string(a).map_err(|e| e.to_string())?;
        self.with(|c| {
            c.execute(
                "INSERT INTO accounts(id,json,sort) VALUES(?,?,(SELECT COALESCE(MAX(sort),0)+1 FROM accounts)) ON CONFLICT(id) DO UPDATE SET json=excluded.json",
                params![a.id, json],
            )
            .map(|_| ())
        })
    }
    pub fn delete_account(&self, id: &str) -> Result<(), String> {
        self.with(|c| {
            c.execute("DELETE FROM messages_fts WHERE id IN (SELECT id FROM messages WHERE account_id=?)", [id])?;
            c.execute("DELETE FROM attachments_fts WHERE id IN (SELECT id FROM messages WHERE account_id=?)", [id])?;
            c.execute("DELETE FROM attachment_indexed WHERE message_id IN (SELECT id FROM messages WHERE account_id=?)", [id])?;
            c.execute("DELETE FROM bodies WHERE id IN (SELECT id FROM messages WHERE account_id=?)", [id])?;
            c.execute("DELETE FROM messages WHERE account_id=?", [id])?;
            c.execute("DELETE FROM folders WHERE account_id=?", [id])?;
            c.execute("DELETE FROM accounts WHERE id=?", [id])?;
            Ok(())
        })
    }

    // ---------- pastas ----------
    pub fn save_folder(&self, f: &Folder) -> Result<(), String> {
        self.with(|c| {
            c.execute(
                "INSERT INTO folders(account_id,path,name,role,unread,total) VALUES(?,?,?,?,?,?) ON CONFLICT(account_id,path) DO UPDATE SET name=excluded.name, role=excluded.role, unread=excluded.unread, total=excluded.total",
                params![f.account_id, f.path, f.name, f.role, f.unread, f.total],
            )
            .map(|_| ())
        })
    }
    pub fn folders(&self, account_id: &str) -> Result<Vec<Folder>, String> {
        self.with(|c| {
            let mut st = c.prepare(
                "SELECT f.account_id, f.path, f.name, f.role, f.total,
                   (SELECT COUNT(*) FROM messages m WHERE m.account_id=f.account_id AND m.folder=f.path AND m.seen=0) AS unread_local,
                   f.unread
                 FROM folders f WHERE f.account_id=? ORDER BY CASE f.role WHEN 'inbox' THEN 0 WHEN 'flagged' THEN 1 WHEN 'drafts' THEN 2 WHEN 'sent' THEN 3 WHEN 'archive' THEN 4 WHEN 'all' THEN 5 WHEN 'spam' THEN 6 WHEN 'trash' THEN 7 ELSE 8 END, f.path",
            )?;
            let rows = st.query_map([account_id], |r| {
                let unread_local: u32 = r.get(5)?;
                let unread_srv: u32 = r.get(6)?;
                Ok(Folder { account_id: r.get(0)?, path: r.get(1)?, name: r.get(2)?, role: r.get(3)?, total: r.get(4)?, unread: unread_srv.max(unread_local) })
            })?;
            Ok(rows.filter_map(|r| r.ok()).collect())
        })
    }
    pub fn folder_by_role(&self, account_id: &str, role: &str) -> Option<String> {
        self.with(|c| c.query_row("SELECT path FROM folders WHERE account_id=? AND role=? ORDER BY path='local/Enviados', length(path) LIMIT 1", [account_id, role], |r| r.get(0)).optional()).ok().flatten()
    }
    pub fn folder_uidvalidity(&self, account_id: &str, path: &str) -> Option<u32> {
        self.with(|c| c.query_row("SELECT uidvalidity FROM folders WHERE account_id=? AND path=?", [account_id, path], |r| r.get::<_, Option<u32>>(0)).optional())
            .ok()
            .flatten()
            .flatten()
    }
    pub fn set_folder_uidvalidity(&self, account_id: &str, path: &str, v: u32) -> Result<(), String> {
        self.with(|c| c.execute("UPDATE folders SET uidvalidity=? WHERE account_id=? AND path=?", params![v, account_id, path]).map(|_| ()))
    }
    pub fn clear_folder(&self, account_id: &str, path: &str) -> Result<(), String> {
        self.with(|c| {
            c.execute("DELETE FROM messages_fts WHERE id IN (SELECT id FROM messages WHERE account_id=? AND folder=?)", [account_id, path])?;
            c.execute("DELETE FROM attachments_fts WHERE id IN (SELECT id FROM messages WHERE account_id=? AND folder=?)", [account_id, path])?;
            c.execute("DELETE FROM attachment_indexed WHERE message_id IN (SELECT id FROM messages WHERE account_id=? AND folder=?)", [account_id, path])?;
            c.execute("DELETE FROM bodies WHERE id IN (SELECT id FROM messages WHERE account_id=? AND folder=?)", [account_id, path])?;
            c.execute("DELETE FROM messages WHERE account_id=? AND folder=?", [account_id, path]).map(|_| ())
        })
    }
    pub fn max_uid(&self, account_id: &str, path: &str) -> u32 {
        self.with(|c| c.query_row("SELECT COALESCE(MAX(uid),0) FROM messages WHERE account_id=? AND folder=?", [account_id, path], |r| r.get(0))).unwrap_or(0)
    }
    pub fn recent_uids(&self, account_id: &str, path: &str, n: u32) -> Vec<u32> {
        self.with(|c| {
            let mut st = c.prepare("SELECT uid FROM messages WHERE account_id=? AND folder=? ORDER BY uid DESC LIMIT ?")?;
            let rows = st.query_map(params![account_id, path, n], |r| r.get(0))?;
            Ok(rows.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
    }
    pub fn pop_uidls(&self, account_id: &str) -> std::collections::HashSet<String> {
        self.with(|c| {
            let mut st = c.prepare("SELECT pop_uidl FROM messages WHERE account_id=? AND pop_uidl IS NOT NULL")?;
            let rows = st.query_map([account_id], |r| r.get::<_, String>(0))?;
            Ok(rows.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
    }

    // ---------- mensagens ----------
    pub fn insert_message(&self, m: &MessageSummary, body_text: &str, pop_uidl: Option<&str>) -> Result<bool, String> {
        let to = serde_json::to_string(&m.to).unwrap();
        let cc = serde_json::to_string(&m.cc).unwrap();
        let tags = serde_json::to_string(&m.tags).unwrap();
        let refs = serde_json::to_string(&m.references).unwrap();
        let ts = chrono::DateTime::parse_from_rfc3339(&m.date).map(|d| d.timestamp()).unwrap_or(0);
        self.with(|c| {
            let exists: bool = c.query_row("SELECT 1 FROM messages WHERE id=?", [&m.id], |_| Ok(true)).optional()?.unwrap_or(false);
            if exists {
                c.execute(
                    "UPDATE messages SET seen=?, flagged=?, answered=? WHERE id=?",
                    params![m.seen, m.flagged, m.answered, m.id],
                )?;
                return Ok(false);
            }
            c.execute(
                "INSERT INTO messages(id,account_id,folder,uid,message_id,thread_id,subject,from_name,from_email,to_json,cc_json,date,ts,snippet,seen,flagged,answered,has_attachments,size,category,tags_json,snoozed_until,archived,list_unsubscribe,in_reply_to,references_json,pop_uidl)
                 VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                params![
                    m.id, m.account_id, m.folder, m.uid, m.message_id, m.thread_id, m.subject, m.from.name, m.from.email, to, cc, m.date, ts, m.snippet,
                    m.seen, m.flagged, m.answered, m.has_attachments, m.size, m.category, tags, m.snoozed_until, m.archived, m.list_unsubscribe,
                    m.in_reply_to, refs, pop_uidl
                ],
            )?;
            let sender = format!("{} {}", m.from.name.clone().unwrap_or_default(), m.from.email);
            let recipients = m.to.iter().chain(m.cc.iter()).map(|a| format!("{} {}", a.name.clone().unwrap_or_default(), a.email)).collect::<Vec<_>>().join(" ");
            c.execute(
                "INSERT INTO messages_fts(id,subject,sender,recipients,snippet,body) VALUES(?,?,?,?,?,?)",
                params![m.id, m.subject, sender, recipients, m.snippet, body_text],
            )?;
            Ok(true)
        })
    }

    pub fn update_flags_local(&self, ids: &[String], seen: Option<bool>, flagged: Option<bool>) -> Result<(), String> {
        self.with(|c| {
            for id in ids {
                if let Some(s) = seen {
                    c.execute("UPDATE messages SET seen=? WHERE id=?", params![s, id])?;
                }
                if let Some(f) = flagged {
                    c.execute("UPDATE messages SET flagged=? WHERE id=?", params![f, id])?;
                }
            }
            Ok(())
        })
    }

    pub fn set_flags_by_uid(&self, account_id: &str, folder: &str, uid: u32, seen: bool, flagged: bool, answered: bool) -> Result<(), String> {
        self.with(|c| {
            c.prepare_cached(
                "UPDATE messages SET seen=?1, flagged=?2, answered=?3
                 WHERE account_id=?4 AND folder=?5 AND uid=?6
                   AND (seen<>?1 OR flagged<>?2 OR answered<>?3)",
            )?
            .execute(params![seen, flagged, answered, account_id, folder, uid])
            .map(|_| ())
        })
    }

    /// Atualiza flags de um lote de UIDs numa única transação SQLite (muito mais rápido na sincronização).
    pub fn batch_set_flags_by_uid(&self, account_id: &str, folder: &str, items: &[(u32, bool, bool, bool)]) -> Result<(), String> {
        if items.is_empty() {
            return Ok(());
        }
        self.with(|c| {
            let tx = c.unchecked_transaction()?;
            {
                let mut st = tx.prepare_cached(
                    "UPDATE messages SET seen=?1, flagged=?2, answered=?3
                     WHERE account_id=?4 AND folder=?5 AND uid=?6
                       AND (seen<>?1 OR flagged<>?2 OR answered<>?3)",
                )?;
                for &(uid, seen, flagged, answered) in items {
                    st.execute(params![seen, flagged, answered, account_id, folder, uid])?;
                }
            }
            tx.commit()
        })
    }

    pub fn reconcile_sent(&self, account: &str, path: &str) -> Result<(), String> {
        if path == "local/Enviados" { return Ok(()); }
        let ids: Vec<String> = self.with(|c| {
            let mut stmt = c.prepare("SELECT l.id FROM messages l WHERE l.account_id=? AND l.folder='local/Enviados'
                AND l.pop_uidl LIKE 'sent-%' AND l.message_id<>'' AND EXISTS
                (SELECT 1 FROM messages r WHERE r.account_id=l.account_id AND r.folder=? AND r.message_id=l.message_id)")?;
            let rows = stmt.query_map([account, path], |r| r.get(0))?;
            rows.collect()
        })?;
        if ids.is_empty() { return Ok(()); }
        self.delete_messages(&ids)
    }

    pub fn delete_messages(&self, ids: &[String]) -> Result<(), String> {
        self.with(|c| {
            let tx = c.unchecked_transaction()?;
            for id in ids {
                tx.execute("DELETE FROM messages_fts WHERE id=?", [id])?;
                tx.execute("DELETE FROM attachments_fts WHERE id=?", [id])?;
                tx.execute("DELETE FROM attachment_indexed WHERE message_id=?", [id])?;
                tx.execute("DELETE FROM bodies WHERE id=?", [id])?;
                tx.execute("DELETE FROM messages WHERE id=?", [id])?;
            }
            tx.commit()
        })
    }

    pub fn update_local(&self, ids: &[String], patch: &LocalPatch) -> Result<(), String> {
        let msgs = self.summaries_by_ids(ids)?;
        self.with(|c| {
            for m in msgs {
                let mut tags = m.tags.clone();
                if let Some(t) = &patch.tags {
                    tags = t.clone();
                }
                if let Some(add) = &patch.add_tags {
                    for t in add {
                        if !tags.contains(t) {
                            tags.push(t.clone());
                        }
                    }
                }
                if let Some(rm) = &patch.remove_tags {
                    tags.retain(|t| !rm.contains(t));
                }
                c.execute("UPDATE messages SET tags_json=? WHERE id=?", params![serde_json::to_string(&tags).unwrap(), m.id])?;
                if let Some(cat) = &patch.category {
                    c.execute("UPDATE messages SET category=? WHERE id=?", params![cat, m.id])?;
                }
                if let Some(s) = &patch.snoozed_until {
                    c.execute("UPDATE messages SET snoozed_until=? WHERE id=?", params![s, m.id])?;
                    if s.is_some() {
                        c.execute("UPDATE messages SET resurfaced_at=NULL, bump_ts=NULL WHERE id=?", params![m.id])?;
                    }
                }
                if patch.resurface == Some(true) {
                    let now = chrono::Utc::now();
                    c.execute("UPDATE messages SET snoozed_until=NULL, resurfaced_at=?, bump_ts=? WHERE id=?", params![now.to_rfc3339(), now.timestamp(), m.id])?;
                }
                if let Some(a) = patch.archived {
                    c.execute("UPDATE messages SET archived=? WHERE id=?", params![a, m.id])?;
                }
            }
            Ok(())
        })
    }

    pub fn save_body(&self, id: &str, raw: &[u8], text: &str) -> Result<(), String> {
        let att_texts = super::att_text::extract_attachments_text(raw);
        self.with(|c| {
            let tx = c.unchecked_transaction()?;
            tx.execute("INSERT OR REPLACE INTO bodies(id,raw) VALUES(?,?)", params![id, raw])?;
            tx.execute("UPDATE messages_fts SET body=? WHERE id=?", params![text, id])?;
            tx.execute("DELETE FROM attachments_fts WHERE id=?", [id])?;
            for (filename, content) in &att_texts {
                tx.execute(
                    "INSERT INTO attachments_fts(id,filename,content) VALUES(?,?,?)",
                    params![id, filename, content],
                )?;
            }
            tx.execute(
                "INSERT OR REPLACE INTO attachment_indexed(message_id, indexed_at) VALUES(?, ?)",
                params![id, now_ms()],
            )?;
            tx.commit()
        })
    }

    /// Indexa o texto dos anexos de uma mensagem já baixada (ou marca como indexada mesmo sem texto).
    pub fn save_attachment_text(&self, id: &str, entries: &[(String, String)]) -> Result<(), String> {
        self.with(|c| {
            let tx = c.unchecked_transaction()?;
            tx.execute("DELETE FROM attachments_fts WHERE id=?", [id])?;
            for (filename, content) in entries {
                tx.execute(
                    "INSERT INTO attachments_fts(id,filename,content) VALUES(?,?,?)",
                    params![id, filename, content],
                )?;
            }
            tx.execute(
                "INSERT OR REPLACE INTO attachment_indexed(message_id, indexed_at) VALUES(?, ?)",
                params![id, now_ms()],
            )?;
            tx.commit()
        })
    }

    /// IDs das mensagens com anexos da conta que ainda não tiveram o conteúdo dos anexos indexado.
    pub fn unindexed_attachment_messages(&self, account_id: &str, limit: u32) -> Vec<String> {
        self.with(|c| {
            let mut st = c.prepare(
                "SELECT m.id FROM messages m
                 LEFT JOIN attachment_indexed ai ON ai.message_id = m.id
                 WHERE m.account_id=? AND m.has_attachments=1 AND ai.message_id IS NULL
                 ORDER BY m.ts DESC LIMIT ?",
            )?;
            let rows = st.query_map(params![account_id, limit], |r| r.get::<_, String>(0))?;
            Ok(rows.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
    }

    pub fn body(&self, id: &str) -> Option<Vec<u8>> {
        self.with(|c| c.query_row("SELECT raw FROM bodies WHERE id=?", [id], |r| r.get(0)).optional()).ok().flatten()
    }

    fn row_to_summary(r: &rusqlite::Row) -> rusqlite::Result<MessageSummary> {
        let to: String = r.get("to_json")?;
        let cc: String = r.get("cc_json")?;
        let tags: String = r.get("tags_json")?;
        let refs: String = r.get("references_json")?;
        Ok(MessageSummary {
            id: r.get("id")?,
            account_id: r.get("account_id")?,
            folder: r.get("folder")?,
            uid: r.get("uid")?,
            message_id: r.get("message_id")?,
            thread_id: r.get("thread_id")?,
            subject: r.get("subject")?,
            from: Address { name: r.get("from_name")?, email: r.get("from_email")? },
            to: serde_json::from_str(&to).unwrap_or_default(),
            cc: serde_json::from_str(&cc).unwrap_or_default(),
            date: r.get("date")?,
            snippet: r.get("snippet")?,
            seen: r.get("seen")?,
            flagged: r.get("flagged")?,
            answered: r.get("answered")?,
            has_attachments: r.get("has_attachments")?,
            size: r.get("size")?,
            category: r.get("category")?,
            tags: serde_json::from_str(&tags).unwrap_or_default(),
            snoozed_until: r.get("snoozed_until")?,
            archived: r.get("archived")?,
            list_unsubscribe: r.get("list_unsubscribe")?,
            in_reply_to: r.get("in_reply_to")?,
            references: serde_json::from_str(&refs).unwrap_or_default(),
            resurfaced_at: r.get::<_, Option<String>>("resurfaced_at").ok().flatten(),
            attachment_names: r.get::<_, Option<String>>("attachment_names").ok().flatten().and_then(|j| serde_json::from_str(&j).ok()).unwrap_or_default(),
        })
    }

    pub fn summary(&self, id: &str) -> Result<MessageSummary, String> {
        self.with(|c| c.query_row("SELECT * FROM messages WHERE id=?", [id], Self::row_to_summary).optional())?
            .ok_or_else(|| "Mensagem não encontrada".to_string())
    }

    pub fn summaries_by_ids(&self, ids: &[String]) -> Result<Vec<MessageSummary>, String> {
        let mut out = vec![];
        for id in ids {
            if let Ok(m) = self.summary(id) {
                out.push(m);
            }
        }
        Ok(out)
    }

    /// Monta a cláusula WHERE para uma consulta.
    fn build_where(&self, q: &MessageQuery) -> (String, Vec<rusqlite::types::Value>) {
        use rusqlite::types::Value as V;
        let mut w: Vec<String> = vec![];
        let mut p: Vec<V> = vec![];
        if let Some(ids) = &q.account_ids {
            if !ids.is_empty() {
                w.push(format!("m.account_id IN ({})", vec!["?"; ids.len()].join(",")));
                p.extend(ids.iter().map(|s| V::Text(s.clone())));
            }
        }
        if let Some(t) = &q.thread_id {
            // Conversa completa: todas as pastas, sem filtros de adiamento/arquivo.
            w.push("(m.account_id, m.thread_id) IN (
                WITH RECURSIVE related(account_id, thread_id) AS (
                    SELECT account_id, thread_id FROM messages WHERE thread_id=?
                    UNION
                    SELECT copy.account_id, copy.thread_id FROM related r
                      JOIN messages seed ON seed.account_id=r.account_id AND seed.thread_id=r.thread_id
                      JOIN messages copy ON copy.account_id=seed.account_id AND copy.message_id=seed.message_id
                    WHERE seed.message_id<>'' AND copy.thread_id<>seed.thread_id
                )
                SELECT account_id,thread_id FROM related
            )".into());
            p.push(V::Text(t.clone()));
            return (w.join(" AND "), p);
        }
        let mut text_terms: Vec<String> = vec![];
        let mut explicit_scope = false;
        if let Some(t) = &q.text {
            for tok in tokenize(t) {
                let (k, v) = match tok.split_once(':') {
                    Some((k, v)) if !v.is_empty() && ["from", "to", "subject", "tag", "has", "is", "category", "in", "de", "para", "assunto", "filename", "anexo", "attachment"].contains(&k.to_lowercase().as_str()) => (k.to_lowercase(), v.to_string()),
                    _ => {
                        text_terms.push(tok);
                        continue;
                    }
                };
                let like = format!("%{}%", v.to_lowercase());
                match k.as_str() {
                    "from" | "de" => {
                        w.push("(lower(m.from_email) LIKE ? OR lower(COALESCE(m.from_name,'')) LIKE ?)".into());
                        p.push(V::Text(like.clone()));
                        p.push(V::Text(like));
                    }
                    "to" | "para" => {
                        w.push("lower(m.to_json || m.cc_json) LIKE ?".into());
                        p.push(V::Text(like));
                    }
                    "subject" | "assunto" => {
                        w.push("lower(m.subject) LIKE ?".into());
                        p.push(V::Text(like));
                    }
                    "filename" | "anexo" | "attachment" => {
                        let clean: String = v.chars().filter(|c| c.is_alphanumeric() || *c == '@' || *c == '.' || *c == '-' || *c == '_').collect();
                        if !clean.is_empty() {
                            w.push("(lower(m.attachment_names) LIKE ? OR m.id IN (SELECT id FROM attachments_fts WHERE attachments_fts MATCH ?))".into());
                            p.push(V::Text(like));
                            p.push(V::Text(format!("\"{}\"*", clean.replace('"', ""))));
                        } else {
                            w.push("lower(m.attachment_names) LIKE ?".into());
                            p.push(V::Text(like));
                        }
                    }
                    "tag" => {
                        let id = self.tag_id_by_name(&v).unwrap_or(v.clone());
                        w.push("m.tags_json LIKE ?".into());
                        p.push(V::Text(format!("%\"{}\"%", id.replace('"', ""))));
                    }
                    "category" => {
                        w.push("m.category = ?".into());
                        p.push(V::Text(v.to_lowercase()));
                    }
                    "has" => {
                        if v.starts_with("attach") || v.starts_with("anexo") {
                            w.push("m.has_attachments = 1".into());
                        }
                    }
                    "in" => {
                        explicit_scope = true;
                        if v == "all" || v == "anywhere" {
                            // sem filtro de pasta
                        } else {
                            w.push("m.folder IN (SELECT path FROM folders f WHERE f.account_id=m.account_id AND f.role=?)".into());
                            p.push(V::Text(v.to_lowercase()));
                        }
                    }
                    "is" => match v.to_lowercase().as_str() {
                        "unread" | "naolida" | "não-lida" => w.push("m.seen = 0".into()),
                        "read" | "lida" => w.push("m.seen = 1".into()),
                        "starred" | "favorito" | "flagged" => w.push("m.flagged = 1".into()),
                        _ => {}
                    },
                    _ => {}
                }
            }
        }
        let has_text = q.text.as_ref().map(|t| !t.trim().is_empty()).unwrap_or(false);
        // Escopo de pasta
        if let Some(folder) = &q.folder {
            w.push("m.folder = ?".into());
            p.push(V::Text(folder.clone()));
        } else if let Some(role) = &q.folder_role {
            if role == "flagged" || role == "all" {
                // "Todas as pastas": tudo menos lixeira e spam. No Gmail, a mesma mensagem existe na Caixa de entrada
                // e em "Todos os e-mails" — a cópia de "Todos os e-mails" é ignorada quando há outra.
                if role == "flagged" {
                    w.push("m.flagged = 1".into());
                }
                w.push("m.folder NOT IN (SELECT path FROM folders f WHERE f.account_id=m.account_id AND f.role IN ('trash','spam'))".into());
                w.push("NOT (m.folder IN (SELECT path FROM folders f WHERE f.account_id=m.account_id AND f.role='all') AND m.message_id IS NOT NULL AND EXISTS (SELECT 1 FROM messages d WHERE d.account_id=m.account_id AND d.message_id=m.message_id AND d.id<>m.id AND d.folder NOT IN (SELECT path FROM folders f2 WHERE f2.account_id=m.account_id AND f2.role='all')))".into());
            } else if role == "archive" {
                // Arquivados: pasta "Arquivo" do servidor, arquivados localmente e — em contas sem pasta de arquivo
                // (Gmail) — o que está em "Todos os e-mails" sem cópia na entrada, enviados, rascunhos, lixeira ou spam.
                w.push("(m.folder IN (SELECT path FROM folders f WHERE f.account_id=m.account_id AND f.role='archive') OR m.archived = 1 OR (NOT EXISTS (SELECT 1 FROM folders fa WHERE fa.account_id=m.account_id AND fa.role='archive') AND m.folder IN (SELECT path FROM folders f WHERE f.account_id=m.account_id AND f.role='all') AND NOT (m.message_id IS NOT NULL AND EXISTS (SELECT 1 FROM messages d WHERE d.account_id=m.account_id AND d.message_id=m.message_id AND d.id<>m.id AND d.folder IN (SELECT path FROM folders f2 WHERE f2.account_id=m.account_id AND f2.role IN ('inbox','sent','drafts','trash','spam'))))))".into());
            } else {
                w.push("m.folder IN (SELECT path FROM folders f WHERE f.account_id=m.account_id AND f.role=?)".into());
                p.push(V::Text(role.clone()));
            }
        } else if has_text && !explicit_scope {
            w.push("m.folder NOT IN (SELECT path FROM folders f WHERE f.account_id=m.account_id AND f.role IN ('trash','spam'))".into());
        } else if !explicit_scope && q.snoozed != Some(true) && q.starred != Some(true) {
            w.push("m.folder IN (SELECT path FROM folders f WHERE f.account_id=m.account_id AND f.role='inbox')".into());
        }
        if !text_terms.is_empty() {
            let fts: Vec<String> = text_terms
                .iter()
                .map(|t| t.chars().filter(|c| c.is_alphanumeric() || *c == '@' || *c == '.' || *c == '-' || *c == '_').collect::<String>())
                .filter(|t| !t.is_empty())
                .map(|t| format!("\"{}\"*", t.replace('"', "")))
                .collect();
            for fts_q in fts {
                w.push("(m.id IN (SELECT id FROM messages_fts WHERE messages_fts MATCH ?) OR m.id IN (SELECT id FROM attachments_fts WHERE attachments_fts MATCH ?))".into());
                p.push(V::Text(fts_q.clone()));
                p.push(V::Text(fts_q));
            }
        }
        if let Some(c) = &q.category {
            w.push("m.category = ?".into());
            p.push(V::Text(c.clone()));
        }
        if let Some(t) = &q.tag {
            w.push("m.tags_json LIKE ?".into());
            p.push(V::Text(format!("%\"{}\"%", t.replace('"', ""))));
        }
        if let Some(s) = q.starred {
            w.push(if s { "m.flagged = 1".into() } else { "m.flagged = 0".into() });
        }
        if q.has_attachments == Some(true) || q.attachment_exts.as_ref().map(|e| !e.is_empty()).unwrap_or(false) || q.attachment_name.is_some() {
            w.push("m.has_attachments = 1".into());
        }
        if let Some(exts) = q.attachment_exts.as_ref().filter(|e| !e.is_empty()) {
            let ors: Vec<String> = exts.iter().map(|_| "lower(m.attachment_names) LIKE ?".to_string()).collect();
            w.push(format!("({})", ors.join(" OR ")));
            for e in exts {
                p.push(V::Text(format!("%.{}\"%", e.trim_start_matches('.').to_lowercase().replace('"', ""))));
            }
        }
        if let Some(n) = q.attachment_name.as_ref().filter(|n| !n.trim().is_empty()) {
            let fts_terms: Vec<String> = n
                .split_whitespace()
                .map(|t| t.chars().filter(|c| c.is_alphanumeric() || *c == '@' || *c == '.' || *c == '-' || *c == '_').collect::<String>())
                .filter(|t| !t.is_empty())
                .map(|t| format!("\"{}\"*", t.replace('"', "")))
                .collect();
            if !fts_terms.is_empty() {
                w.push("(lower(m.attachment_names) LIKE ? OR m.id IN (SELECT id FROM attachments_fts WHERE attachments_fts MATCH ?))".into());
                p.push(V::Text(format!("%{}%", n.trim().to_lowercase())));
                p.push(V::Text(fts_terms.join(" ")));
            } else {
                w.push("lower(m.attachment_names) LIKE ?".into());
                p.push(V::Text(format!("%{}%", n.trim().to_lowercase())));
            }
        }
        if let Some(b) = q.larger_than {
            w.push("COALESCE(m.size,0) > ?".into());
            p.push(V::Integer(b as i64));
        }
        if let Some(b) = q.smaller_than {
            w.push("COALESCE(m.size,0) < ?".into());
            p.push(V::Integer(b as i64));
        }
        if let Some(d) = q.after.as_ref().and_then(|d| chrono::DateTime::parse_from_rfc3339(d).ok()) {
            w.push("m.ts >= ?".into());
            p.push(V::Integer(d.timestamp()));
        }
        if let Some(d) = q.before.as_ref().and_then(|d| chrono::DateTime::parse_from_rfc3339(d).ok()) {
            w.push("m.ts <= ?".into());
            p.push(V::Integer(d.timestamp()));
        }
        if let Some(x) = q.exclude.as_ref() {
            for word in x.split_whitespace().filter(|w| !w.is_empty()) {
                w.push("lower(m.subject || ' ' || m.snippet || ' ' || m.from_email || ' ' || COALESCE(m.from_name,'')) NOT LIKE ?".into());
                p.push(V::Text(format!("%{}%", word.to_lowercase())));
            }
        }
        if let Some(u) = q.unread {
            w.push(if u { "m.seen = 0".into() } else { "m.seen = 1".into() });
        }
        let now = chrono::Utc::now().to_rfc3339();
        match q.snoozed {
            Some(true) => {
                w.push("m.snoozed_until IS NOT NULL AND m.snoozed_until > ?".into());
                p.push(V::Text(now));
            }
            Some(false) | None => {
                // Em marcadores (estilo Gmail) os adiados continuam visíveis.
                if !has_text && q.tag.is_none() {
                    w.push("(m.snoozed_until IS NULL OR m.snoozed_until <= ?)".into());
                    p.push(V::Text(now));
                }
            }
        }
        let archive_box = q.folder.is_none() && q.folder_role.as_deref() == Some("archive");
        match q.archived {
            Some(true) => w.push("m.archived = 1".into()),
            _ => {
                if !has_text && !archive_box {
                    w.push("m.archived = 0".into())
                }
            }
        }
        let clause = if w.is_empty() { "1=1".to_string() } else { w.join(" AND ") };
        (clause, p)
    }

    fn tag_id_by_name(&self, name: &str) -> Option<String> {
        let tags = self.doc_list("tags").ok()?;
        tags.iter()
            .find(|t| t.get("name").and_then(|n| n.as_str()).map(|n| n.eq_ignore_ascii_case(name)).unwrap_or(false))
            .and_then(|t| t.get("id").and_then(|i| i.as_str()).map(|s| s.to_string()))
    }

    pub fn query(&self, q: &MessageQuery) -> Result<Vec<MessageSummary>, String> {
        let (clause, mut p) = self.build_where(q);
        let limit = q.limit.unwrap_or(100).min(5000);
        let offset = q.offset.unwrap_or(0);
        p.push(rusqlite::types::Value::Integer(limit as i64));
        p.push(rusqlite::types::Value::Integer(offset as i64));
        let order = if q.thread_id.is_some() {
            "m.ts ASC, m.uid ASC"
        } else {
            match q.sort.as_deref() {
                Some("oldest") => "COALESCE(m.bump_ts, m.ts) ASC, m.uid ASC",
                Some("sender") => "lower(COALESCE(NULLIF(m.from_name,''), m.from_email)) ASC, m.ts DESC",
                Some("subject") => "lower(m.subject) ASC, m.ts DESC",
                Some("size") => "COALESCE(m.size,0) DESC, m.ts DESC",
                _ => "COALESCE(m.bump_ts, m.ts) DESC, m.uid DESC",
            }
        };
        let sql = format!("SELECT m.* FROM messages m WHERE {clause} ORDER BY {order} LIMIT ? OFFSET ?");
        self.with(|c| {
            let mut st = c.prepare(&sql)?;
            let rows = st.query_map(params_from_iter(p.iter()), Self::row_to_summary)?;
            Ok(rows.filter_map(|r| r.ok()).collect())
        })
    }

    pub fn count(&self, q: &MessageQuery) -> Result<u32, String> {
        let (clause, p) = self.build_where(q);
        let sql = format!("SELECT COUNT(*) FROM messages m WHERE {clause}");
        self.with(|c| c.query_row(&sql, params_from_iter(p.iter()), |r| r.get(0)))
    }

    /// Gmail: espelha os adiados de lá. `snoozed` são os UIDs de "Todos os e-mails" adiados agora no Gmail.
    /// Marca esses como adiados (sem data conhecida) e devolve os Message-IDs dos que deixaram de estar adiados.
    pub fn mirror_gmail_snoozed(&self, account_id: &str, all_path: &str, snoozed: &[u32]) -> Vec<String> {
        let set: std::collections::HashSet<u32> = snoozed.iter().copied().collect();
        self.with(|c| {
            let mut st = c.prepare("SELECT uid, message_id FROM messages WHERE account_id=? AND folder=? AND snoozed_until=?")?;
            let prev: Vec<(u32, Option<String>)> = st.query_map(params![account_id, all_path, GMAIL_SNOOZE], |r| Ok((r.get(0)?, r.get(1)?)))?.filter_map(|r| r.ok()).collect();
            let mut woke = vec![];
            for (uid, mid) in prev {
                if !set.contains(&uid) {
                    c.execute("UPDATE messages SET snoozed_until=NULL WHERE account_id=? AND folder=? AND uid=?", params![account_id, all_path, uid])?;
                    if let Some(mid) = mid {
                        woke.push(mid);
                    }
                }
            }
            for uid in snoozed {
                c.execute("UPDATE messages SET snoozed_until=?, resurfaced_at=NULL, bump_ts=NULL WHERE account_id=? AND folder=? AND uid=? AND archived=0", params![GMAIL_SNOOZE, account_id, all_path, uid])?;
            }
            Ok(woke)
        })
        .unwrap_or_default()
    }

    /// Acrescenta marcadores a uma mensagem (sem tirar os que ela já tem).
    pub fn add_tags_if_missing(&self, id: &str, tags: &[String]) -> Result<(), String> {
        let m = self.summary(id)?;
        let missing: Vec<String> = tags.iter().filter(|t| !m.tags.contains(t)).cloned().collect();
        if missing.is_empty() {
            return Ok(());
        }
        self.update_local(&[id.to_string()], &LocalPatch { add_tags: Some(missing), ..Default::default() })
    }

    /// Message-IDs das mensagens já baixadas de uma pasta, pelos UIDs.
    pub fn message_ids_for_uids(&self, account_id: &str, folder: &str, uids: &[u32]) -> Vec<String> {
        let set: std::collections::HashSet<u32> = uids.iter().copied().collect();
        self.with(|c| {
            let mut st = c.prepare("SELECT uid, message_id FROM messages WHERE account_id=? AND folder=? AND message_id IS NOT NULL")?;
            let rows = st.query_map(params![account_id, folder], |r| Ok((r.get::<_, u32>(0)?, r.get::<_, String>(1)?)))?;
            Ok(rows.filter_map(|r| r.ok()).filter(|(u, _)| set.contains(u)).map(|(_, m)| m).collect())
        })
        .unwrap_or_default()
    }

    /// Acrescenta um marcador em todas as cópias (caixa, "Todos os e-mails"…) das mensagens indicadas.
    pub fn add_tag_by_message_ids(&self, account_id: &str, message_ids: &[String], tag: &str) {
        let ids: Vec<String> = self
            .with(|c| {
                let mut out = vec![];
                let mut st = c.prepare("SELECT id, tags_json FROM messages WHERE account_id=? AND message_id=?")?;
                for mid in message_ids {
                    let rows = st.query_map(params![account_id, mid], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
                    for (id, tj) in rows.filter_map(|r| r.ok()) {
                        let tags: Vec<String> = serde_json::from_str(&tj).unwrap_or_default();
                        if !tags.iter().any(|t| t == tag) {
                            out.push(id);
                        }
                    }
                }
                Ok(out)
            })
            .unwrap_or_default();
        if !ids.is_empty() {
            let _ = self.update_local(&ids, &LocalPatch { add_tags: Some(vec![tag.to_string()]), ..Default::default() });
        }
    }

    /// Faz as cópias de uma mensagem (por Message-ID) voltarem ao topo, como não lidas na caixa.
    pub fn resurface_by_message_id(&self, account_id: &str, message_ids: &[String]) {
        let now = chrono::Utc::now();
        let _ = self.with(|c| {
            for mid in message_ids {
                c.execute("UPDATE messages SET resurfaced_at=?, bump_ts=? WHERE account_id=? AND message_id=? AND (snoozed_until IS NULL OR snoozed_until<>?)", params![now.to_rfc3339(), now.timestamp(), account_id, mid, GMAIL_SNOOZE])?;
            }
            Ok(())
        });
    }

    /// Mensagens com adiamento vencido (para notificar e limpar).
    pub fn due_snoozed(&self) -> Vec<MessageSummary> {
        let now = chrono::Utc::now().to_rfc3339();
        self.with(|c| {
            let mut st = c.prepare("SELECT * FROM messages WHERE snoozed_until IS NOT NULL AND snoozed_until <= ?")?;
            let rows = st.query_map([now], Self::row_to_summary)?;
            Ok(rows.filter_map(|r| r.ok()).collect())
        })
        .unwrap_or_default()
    }
}

/// Divide a busca em termos, preservando trechos entre aspas.
pub fn tokenize(s: &str) -> Vec<String> {
    let mut out = vec![];
    let mut cur = String::new();
    let mut quoted = false;
    for ch in s.chars() {
        match ch {
            '"' => quoted = !quoted,
            c if c.is_whitespace() && !quoted => {
                if !cur.is_empty() {
                    out.push(std::mem::take(&mut cur));
                }
            }
            c => cur.push(c),
        }
    }
    if !cur.is_empty() {
        out.push(cur);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn msg(id: &str, folder: &str, subject: &str, from: &str, ts: &str) -> MessageSummary {
        MessageSummary {
            id: id.into(),
            account_id: "a1".into(),
            folder: folder.into(),
            uid: 1,
            thread_id: "t".into(),
            subject: subject.into(),
            from: Address { name: Some("Maria".into()), email: from.into() },
            date: ts.into(),
            snippet: "orçamento do projeto".into(),
            category: "principal".into(),
            ..Default::default()
        }
    }

    /// Desempenho com caixa grande (Gmail: mesma mensagem na entrada e em "Todos os e-mails").
    #[test]
    fn large_mailbox_is_fast() {
        let db = Db::memory();
        for (p, r) in [("INBOX", "inbox"), ("[Gmail]/Todos", "all"), ("Sent", "sent")] {
            db.save_folder(&Folder { account_id: "a1".into(), path: p.into(), name: p.into(), role: r.into(), unread: 0, total: 0 }).unwrap();
        }
        for i in 0..6000u32 {
            for f in ["INBOX", "[Gmail]/Todos"] {
                let mut m = msg(&format!("{f}:{i}"), f, "Assunto", "x@ex.com", "2025-01-02T10:00:00+00:00");
                m.uid = i;
                m.message_id = Some(format!("<{i}@ex>"));
                if i % 10 == 0 { m.tags = vec!["t1".into()]; }
                db.insert_message(&m, "", None).unwrap();
            }
        }
        let t = std::time::Instant::now();
        let n = db.count(&MessageQuery { folder_role: Some("all".into()), tag: Some("t1".into()), ..Default::default() }).unwrap();
        let q = db.query(&MessageQuery { folder_role: Some("all".into()), limit: Some(150), ..Default::default() }).unwrap();
        let s = db.count(&MessageQuery { folder_role: Some("all".into()), snoozed: Some(true), ..Default::default() }).unwrap();
        let ms = t.elapsed().as_millis();
        assert_eq!(n, 600, "sem duplicar a cópia de Todos os e-mails");
        assert_eq!(q.len(), 150);
        assert_eq!(s, 0);
        assert!(ms < 1500, "consultas levaram {ms} ms");
        eprintln!("consultas em caixa grande: {ms} ms");
    }

    #[test]
    fn query_and_search() {
        let db = Db::memory();
        for (p, r) in [("INBOX", "inbox"), ("Sent", "sent"), ("Trash", "trash")] {
            db.save_folder(&Folder { account_id: "a1".into(), path: p.into(), name: p.into(), role: r.into(), unread: 0, total: 0 }).unwrap();
        }
        db.insert_message(&msg("1", "INBOX", "Edital de cultura", "maria@ex.com", "2025-01-02T10:00:00+00:00"), "corpo sobre teatro", None).unwrap();
        db.insert_message(&msg("2", "Sent", "Resposta", "eu@ex.com", "2025-01-03T10:00:00+00:00"), "", None).unwrap();
        db.insert_message(&msg("3", "Trash", "Edital velho", "x@ex.com", "2025-01-01T10:00:00+00:00"), "", None).unwrap();
        assert_eq!(db.query(&MessageQuery::default()).unwrap().len(), 1);
        let r = db.query(&MessageQuery { text: Some("edital".into()), ..Default::default() }).unwrap();
        assert_eq!(r.len(), 1, "lixeira fica fora da busca");
        let r = db.query(&MessageQuery { text: Some("teatro".into()), ..Default::default() }).unwrap();
        assert_eq!(r.len(), 1, "busca no corpo");
        let r = db.query(&MessageQuery { text: Some("orcamento".into()), ..Default::default() }).unwrap();
        assert_eq!(r.len(), 2, "sem acentos");
        let r = db.query(&MessageQuery { text: Some("from:maria subject:edital".into()), ..Default::default() }).unwrap();
        assert_eq!(r.len(), 1);
        db.update_local(&["1".into()], &LocalPatch { add_tags: Some(vec!["t1".into()]), snoozed_until: Some(Some("2999-01-01T00:00:00Z".into())), ..Default::default() }).unwrap();
        assert_eq!(db.query(&MessageQuery::default()).unwrap().len(), 0, "adiada some da entrada");
        assert_eq!(db.query(&MessageQuery { snoozed: Some(true), ..Default::default() }).unwrap().len(), 1);
        assert_eq!(db.query(&MessageQuery { text: Some("tag:t1".into()), ..Default::default() }).unwrap().len(), 1);
        // Caixas "todas as pastas" (Adiados, Marcadores) incluem a caixa de entrada
        assert_eq!(db.query(&MessageQuery { folder_role: Some("all".into()), snoozed: Some(true), ..Default::default() }).unwrap().len(), 1);
        assert_eq!(db.query(&MessageQuery { folder_role: Some("all".into()), tag: Some("t1".into()), ..Default::default() }).unwrap().len(), 1);
        assert_eq!(db.count(&MessageQuery { folder_role: Some("sent".into()), ..Default::default() }).unwrap(), 1);
        let th = db.query(&MessageQuery { thread_id: Some("t".into()), ..Default::default() }).unwrap();
        assert_eq!(th.len(), 3, "conversa ignora pasta/adiamento");
        assert_eq!(th[0].id, "3", "ordem cronológica");
    }

    #[test]
    fn thread_query_follows_folder_copies_without_crossing_accounts() {
        let db = Db::memory();
        for (id, account, thread, mid) in [
            ("incoming", "a1", "root", "first@example.invalid"),
            ("incoming-copy", "a1", "second-root", "first@example.invalid"),
            ("sent", "a1", "second-root", "reply@example.invalid"),
            ("sent-copy", "a1", "third-root", "reply@example.invalid"),
            ("follow-up", "a1", "third-root", "follow-up@example.invalid"),
            ("other-account", "a2", "foreign-root", "first@example.invalid"),
        ] {
            let mut message = msg(id, "INBOX", "Mesmo assunto", "x@example.invalid", "2026-11-23T18:17:00Z");
            message.account_id = account.into();
            message.thread_id = thread.into();
            message.message_id = Some(mid.into());
            db.insert_message(&message, "", None).unwrap();
        }
        let related = db.query(&MessageQuery { thread_id: Some("root".into()), ..Default::default() }).unwrap();
        assert_eq!(related.len(), 5, "as cópias continuam nas pastas para as ações da conversa");
        assert!(related.iter().any(|message| message.id == "follow-up"));
        assert!(related.iter().all(|message| message.account_id == "a1"));
    }

    #[test]
    fn gmail_archive_box() {
        let db = Db::memory();
        for (p, r) in [("INBOX", "inbox"), ("[Gmail]/Todos os e-mails", "all"), ("[Gmail]/Enviados", "sent")] {
            db.save_folder(&Folder { account_id: "a1".into(), path: p.into(), name: p.into(), role: r.into(), unread: 0, total: 0 }).unwrap();
        }
        let mut a = msg("in", "INBOX", "Na entrada", "x@ex.com", "2025-01-02T10:00:00+00:00");
        a.message_id = Some("<a@x>".into());
        let mut a2 = msg("in-all", "[Gmail]/Todos os e-mails", "Na entrada", "x@ex.com", "2025-01-02T10:00:00+00:00");
        a2.message_id = Some("<a@x>".into());
        let mut b = msg("arq", "[Gmail]/Todos os e-mails", "Arquivada", "y@ex.com", "2025-01-03T10:00:00+00:00");
        b.message_id = Some("<b@x>".into());
        let mut c = msg("env-all", "[Gmail]/Todos os e-mails", "Enviada", "eu@ex.com", "2025-01-04T10:00:00+00:00");
        c.message_id = Some("<c@x>".into());
        let mut c2 = msg("env", "[Gmail]/Enviados", "Enviada", "eu@ex.com", "2025-01-04T10:00:00+00:00");
        c2.message_id = Some("<c@x>".into());
        for m in [&a, &a2, &b, &c, &c2] {
            db.insert_message(m, "", None).unwrap();
        }
        let q = MessageQuery { folder_role: Some("archive".into()), ..Default::default() };
        let r = db.query(&q).unwrap();
        assert_eq!(r.iter().map(|m| m.id.as_str()).collect::<Vec<_>>(), vec!["arq"], "só o que saiu da entrada");
        db.update_local(&["in".into()], &LocalPatch { archived: Some(true), ..Default::default() }).unwrap();
        assert_eq!(db.count(&q).unwrap(), 2, "arquivada localmente também aparece");
    }

    #[test]
    fn docs_roundtrip() {
        let db = Db::memory();
        db.doc_put("tags", &serde_json::json!({"id":"t1","name":"Edital","color":"#f00"})).unwrap();
        assert_eq!(db.doc_list("tags").unwrap().len(), 1);
        assert_eq!(db.tag_id_by_name("edital").as_deref(), Some("t1"));
        db.doc_delete("tags", "t1").unwrap();
        assert!(db.doc_get("tags", "t1").unwrap().is_none());
    }

    #[test]
    fn sent_copy_waits_for_matching_remote_message() {
        let db = Db::memory();
        let mut local = msg("a1:local/Enviados:1", "local/Enviados", "Olá", "a@example.org", "2026-12-10T10:00:00Z");
        local.message_id = Some("abc@example.org".into());
        db.insert_message(&local, "", Some("sent-abc@example.org")).unwrap();
        db.reconcile_sent("a1", "Sent").unwrap();
        assert!(db.summary(&local.id).is_ok());
        let mut remote = local.clone();
        remote.id = "a1:Sent:1".into();
        remote.folder = "Sent".into();
        db.insert_message(&remote, "", None).unwrap();
        db.reconcile_sent("a1", "Sent").unwrap();
        assert!(db.summary(&local.id).is_err());
        assert!(db.summary(&remote.id).is_ok());
    }

    #[test]
    fn attachment_content_search_and_batch_flags() {
        let db = Db::memory();
        db.save_folder(&Folder { account_id: "a1".into(), path: "INBOX".into(), name: "INBOX".into(), role: "inbox".into(), unread: 0, total: 0 }).unwrap();
        let mut m = msg("a1:INBOX:10", "INBOX", "Documentos do mês", "marcela@ex.com", "2026-12-10T10:00:00Z");
        m.uid = 10;
        m.has_attachments = true;
        db.insert_message(&m, "Segue em anexo.", None).unwrap();
        db.set_attachment_names(&m.id, &["Conta_LUZ_Nivan-253,19.pdf".into()]).unwrap();
        assert_eq!(db.unindexed_attachment_messages("a1", 10), vec!["a1:INBOX:10"]);

        db.save_attachment_text(&m.id, &[("Conta_LUZ_Nivan-253,19.pdf".into(), "Locação carro 2604,11 Pagamento Cemig energia elétrica".into())]).unwrap();
        assert!(db.unindexed_attachment_messages("a1", 10).is_empty());

        // Busca normal encontra termo que só existe dentro do anexo (com ou sem acento)
        let r = db.query(&MessageQuery { text: Some("Cemig".into()), ..Default::default() }).unwrap();
        assert_eq!(r.len(), 1);
        let r2 = db.query(&MessageQuery { text: Some("locacao eletrica".into()), ..Default::default() }).unwrap();
        assert_eq!(r2.len(), 1);
        let mixed = db.query(&MessageQuery { text: Some("documentos cemig".into()), ..Default::default() }).unwrap();
        assert_eq!(mixed.len(), 1);
        // Operador anexo: encontra conteúdo interno do anexo
        let r3 = db.query(&MessageQuery { text: Some("anexo:energia".into()), ..Default::default() }).unwrap();
        assert_eq!(r3.len(), 1);
        // Filtro da aba Anexos também busca dentro do conteúdo
        let r4 = db.query(&MessageQuery { folder_role: Some("all".into()), has_attachments: Some(true), attachment_name: Some("Cemig".into()), ..Default::default() }).unwrap();
        assert_eq!(r4.len(), 1);

        // Atualização de flags em lote
        db.batch_set_flags_by_uid("a1", "INBOX", &[(10, true, true, false)]).unwrap();
        let updated = db.summary(&m.id).unwrap();
        assert!(updated.seen && updated.flagged);
    }
}
