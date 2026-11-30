//! Sincronização entre aparelhos do que só existe no GCP-Mail (adiados feitos no app, marcadores e
//! categorias manuais). O resto (lidos, favoritos, pastas, enviados) já vem do próprio servidor de e-mail.
//!
//! Privacidade: o servidor do GCP-Mail (Cloud Run + Firestore) não recebe e-mails, assuntos nem
//! Message-IDs. Cada mensagem é identificada por SHA-256("conta|Message-ID"); só os aparelhos da pessoa,
//! que têm as mensagens, sabem a qual e-mail cada código corresponde. A identidade é provada com o
//! ID token do Google (não dá acesso a nada da conta).
use std::collections::{HashMap, HashSet};

use rusqlite::params;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

use super::db::{Db, GMAIL_SNOOZE};

pub const SYNC_URL: &str = "https://gcp-mail-tracking-230618927284.us-central1.run.app/v2/sync";

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Default)]
pub struct CloudItem {
    /// SHA-256 de "conta|Message-ID"
    pub k: String,
    /// adiado até (RFC 3339) ou nulo
    #[serde(default)]
    pub s: Option<String>,
    /// quando voltou do adiamento (RFC 3339) ou nulo
    #[serde(default)]
    pub r: Option<String>,
    /// marcadores (ids locais, sincronizados junto com as definições)
    #[serde(default)]
    pub t: Vec<String>,
    /// categoria
    #[serde(default)]
    pub c: Option<String>,
    /// momento da alteração (ms)
    #[serde(default)]
    pub at: i64,
}

pub fn key(account_email: &str, message_id: &str) -> String {
    let mut h = Sha256::new();
    h.update(account_email.trim().to_lowercase().as_bytes());
    h.update(b"|");
    h.update(message_id.trim().trim_matches(['<', '>']).as_bytes());
    h.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

fn account_emails(db: &Db) -> HashMap<String, String> {
    db.accounts().unwrap_or_default().into_iter().map(|a| (a.id.clone(), a.config.email.to_lowercase())).collect()
}

/// Estado atual (para enviar) das mensagens indicadas. Mensagens sem Message-ID não sincronizam.
pub fn items_for(db: &Db, ids: &[String], at: i64) -> Vec<CloudItem> {
    let emails = account_emails(db);
    let mut seen = HashSet::new();
    let mut out = vec![];
    for m in db.summaries_by_ids(ids).unwrap_or_default() {
        let (Some(mid), Some(email)) = (m.message_id.as_deref(), emails.get(&m.account_id)) else { continue };
        if mid.trim().is_empty() {
            continue;
        }
        let k = key(email, mid);
        if !seen.insert(k.clone()) {
            continue;
        }
        let s = m.snoozed_until.filter(|s| s != GMAIL_SNOOZE);
        out.push(CloudItem { k, s, r: m.resurfaced_at, t: m.tags, c: Some(m.category), at });
    }
    out
}

/// Aplica o que veio de outro aparelho em todas as cópias locais da mensagem (caixa, "Todos os e-mails"…).
/// Devolve quantas mensagens mudaram.
pub fn apply(db: &Db, items: &[CloudItem]) -> u32 {
    if items.is_empty() {
        return 0;
    }
    let by_key: HashMap<&str, &CloudItem> = items.iter().map(|i| (i.k.as_str(), i)).collect();
    let emails = account_emails(db);
    db.with(|c| {
        let mut st = c.prepare("SELECT id, account_id, message_id, snoozed_until, resurfaced_at, tags_json, category FROM messages WHERE message_id IS NOT NULL AND message_id <> ''")?;
        type Row = (String, String, String, Option<String>, Option<String>, String, String);
        let rows: Vec<Row> = st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get::<_, Option<String>>(4).ok().flatten(), r.get(5)?, r.get(6)?)))?.filter_map(|r| r.ok()).collect();
        let mut changed = 0u32;
        for (id, acc, mid, snooze, back, tags_json, cat) in rows {
            let Some(email) = emails.get(&acc) else { continue };
            let Some(it) = by_key.get(key(email, &mid).as_str()) else { continue };
            // adiado no próprio Gmail: quem manda é o Gmail
            let snooze_new = if snooze.as_deref() == Some(GMAIL_SNOOZE) { snooze.clone() } else { it.s.clone() };
            let tags_new = serde_json::to_string(&it.t).unwrap_or_else(|_| "[]".into());
            let cat_new = it.c.clone().filter(|x| !x.is_empty()).unwrap_or(cat.clone());
            let same = snooze_new == snooze && it.r == back && tags_new == tags_json && cat_new == cat;
            if same {
                continue;
            }
            let bump = it.r.as_deref().and_then(|r| chrono::DateTime::parse_from_rfc3339(r).ok()).map(|d| d.timestamp());
            c.execute(
                "UPDATE messages SET snoozed_until=?, resurfaced_at=?, bump_ts=?, tags_json=?, category=? WHERE id=?",
                params![snooze_new, it.r, bump, tags_new, cat_new, id],
            )?;
            changed += 1;
        }
        Ok(changed)
    })
    .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::types::*;

    #[test]
    fn key_ignores_case_and_brackets() {
        assert_eq!(key("Ana@Ex.com", "<abc@x>"), key("ana@ex.com", "abc@x"));
        assert_ne!(key("ana@ex.com", "abc@x"), key("bia@ex.com", "abc@x"));
        assert_eq!(key("a@b", "c").len(), 64);
    }

    #[test]
    fn items_roundtrip_to_another_device() {
        let make = || {
            let db = Db::memory();
            let acc = Account {
                id: "a1".into(),
                config: AccountConfig { name: "A".into(), email: "Ana@Ex.com".into(), username: "a".into(), provider: "custom-imap".into(), incoming_protocol: IncomingProtocol::Imap, incoming: ServerConfig { host: "i".into(), port: 993, security: Security::Tls }, smtp: ServerConfig { host: "s".into(), port: 465, security: Security::Tls }, auth: AuthKind::Password, color: None },
                created_at: "now".into(),
                last_sync: None,
                status: None,
                last_error: None,
            };
            db.save_account(&acc).unwrap();
            for (id, folder) in [("a1:INBOX:1", "INBOX"), ("a1:All:9", "All")] {
                let m = MessageSummary { id: id.into(), account_id: "a1".into(), folder: folder.into(), uid: 1, thread_id: "t".into(), subject: "s".into(), from: Address { name: None, email: "x@y.z".into() }, date: "2026-01-01T00:00:00+00:00".into(), message_id: Some("m1@ex".into()), category: "principal".into(), ..Default::default() };
                db.insert_message(&m, "", None).unwrap();
            }
            db
        };
        let pc = make();
        pc.update_local(&["a1:INBOX:1".into()], &LocalPatch { add_tags: Some(vec!["t1".into()]), snoozed_until: Some(Some("2999-01-01T00:00:00+00:00".into())), category: Some("social".into()), ..Default::default() }).unwrap();
        let items = items_for(&pc, &["a1:INBOX:1".into()], 5);
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].t, vec!["t1".to_string()]);

        let phone = make();
        assert_eq!(apply(&phone, &items), 2); // as duas cópias da mensagem
        let m = phone.summary("a1:All:9").unwrap();
        assert_eq!(m.snoozed_until.as_deref(), Some("2999-01-01T00:00:00+00:00"));
        assert_eq!(m.category, "social");
        assert_eq!(apply(&phone, &items), 0); // nada muda na segunda vez
    }
}
