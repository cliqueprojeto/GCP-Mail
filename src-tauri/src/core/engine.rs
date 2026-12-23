//! Núcleo de e-mail: contas, sessões, sincronização, envio.
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use serde_json::{json, Value};
use tokio::sync::Mutex as AsyncMutex;

use super::db::Db;
use super::imap::{self, Session};
use super::net::{MResult, MailError};
use super::parse::{self, ClassifyInput};
use super::pop3::Pop3;
use super::secrets::Secrets;
use super::smtp;
use super::types::*;

pub type EventSink = Arc<dyn Fn(&str, Value) + Send + Sync>;

pub struct Core {
    pub db: Db,
    pub secrets: Arc<Secrets>,
    sessions: Mutex<HashMap<String, Arc<AsyncMutex<Option<Session>>>>>,
    events: EventSink,
}

fn secret_key(id: &str) -> String {
    format!("account:{id}")
}
fn oauth_key(id: &str) -> String {
    format!("oauth:{id}")
}

/// Separa `conta:pasta:uid` (a pasta pode conter ':').
/// Resultado de uma regra aplicada a uma mensagem já baixada.
struct RuleChange {
    id: String,
    added_tags: Vec<String>,
    star: bool,
    read: bool,
    archive: bool,
}

fn is_gmail(acc: &Account) -> bool {
    acc.config.provider == "gmail" || acc.config.incoming.host.to_ascii_lowercase().contains("gmail")
}

pub fn split_id(id: &str) -> Option<(String, String, u32)> {
    let (acc, rest) = id.split_once(':')?;
    let (folder, uid) = rest.rsplit_once(':')?;
    Some((acc.to_string(), folder.to_string(), uid.parse().ok()?))
}

fn report_err(steps: Vec<ConnectionStep>, e: MailError) -> ConnectionReport {
    ConnectionReport { ok: false, steps, error_code: Some(e.code), error_detail: Some(e.detail), folders: None }
}

const SIDE_FOLDERS: &[&str] = &["sent", "drafts", "archive", "spam", "trash"];

impl Core {
    pub fn new(db: Db, secrets: Secrets, events: EventSink) -> Self {
        Self { db, secrets: Arc::new(secrets), sessions: Mutex::new(HashMap::new()), events }
    }

    fn emit(&self, name: &str, v: Value) {
        (self.events)(name, v)
    }

    fn password(&self, id: &str) -> String {
        self.secrets.get(&secret_key(id)).unwrap_or_default()
    }
    /// Access token para contas OAuth. A "senha" dessas contas guarda a identidade (`microsoft:email`);
    /// o token é renovado automaticamente pelo refresh token do cofre. Token antigo em `oauth:<id>` ainda é aceito.
    async fn oauth(&self, acc: &Account) -> Option<String> {
        if acc.config.auth != AuthKind::Oauth2 {
            return None;
        }
        if let Some((p, email)) = super::oauth::parse_identity_ref(&self.password(&acc.id)) {
            return super::oauth::access_token(&self.secrets, p, &email, super::oauth::Purpose::Mail).await.ok();
        }
        self.secrets.get(&oauth_key(&acc.id))
    }

    /// Para testes de conexão: resolve a identidade OAuth informada no lugar da senha.
    async fn oauth_for_test(&self, cfg: &AccountConfig, password: &str) -> Result<Option<String>, MailError> {
        if cfg.auth != AuthKind::Oauth2 {
            return Ok(None);
        }
        match super::oauth::parse_identity_ref(password) {
            Some((p, email)) => super::oauth::access_token(&self.secrets, p, &email, super::oauth::Purpose::Mail).await
                .map(Some)
                .map_err(|e| MailError::new(if e == "oauth-required" { "oauth-required" } else { "auth-failed" }, e)),
            None => Ok(None),
        }
    }

    fn slot(&self, id: &str) -> Arc<AsyncMutex<Option<Session>>> {
        self.sessions.lock().unwrap().entry(id.to_string()).or_insert_with(|| Arc::new(AsyncMutex::new(None))).clone()
    }

    async fn session(&self, acc: &Account) -> MResult<tokio::sync::OwnedMutexGuard<Option<Session>>> {
        let mut g = self.slot(&acc.id).lock_owned().await;
        let alive = match g.as_mut() {
            Some(s) => imap::noop(s).await,
            None => false,
        };
        if !alive {
            *g = None;
            let mut steps = vec![];
            let token = self.oauth(acc).await;
            let s = imap::connect(&acc.config, &self.password(&acc.id), token.as_deref(), &mut steps).await?;
            *g = Some(s);
        }
        Ok(g)
    }

    // ---------------- contas ----------------
    pub async fn test_account(&self, cfg: &AccountConfig, password: &str) -> ConnectionReport {
        let mut steps = vec![];
        let folders;
        let token = match self.oauth_for_test(cfg, password).await {
            Ok(t) => t,
            Err(e) => return report_err(steps, e),
        };
        match cfg.incoming_protocol {
            IncomingProtocol::Imap => match imap::connect(cfg, password, token.as_deref(), &mut steps).await {
                Ok(mut s) => match imap::list_folders(&mut s, "test").await {
                    Ok(f) => {
                        folders = f.len() as u32;
                        steps.push(ConnectionStep { step: "list".into(), ok: true, detail: Some(format!("{folders} pastas")) });
                        let _ = s.logout().await;
                    }
                    Err(e) => {
                        steps.push(ConnectionStep { step: "list".into(), ok: false, detail: Some(e.detail.clone()) });
                        return report_err(steps, e);
                    }
                },
                Err(e) => return report_err(steps, e),
            },
            IncomingProtocol::Pop3 => match Pop3::connect(cfg, password, &mut steps).await {
                Ok(mut p) => {
                    let n = p.uidl().await.map(|u| u.len()).unwrap_or(0);
                    steps.push(ConnectionStep { step: "list".into(), ok: true, detail: Some(format!("{n} mensagens")) });
                    folders = 1;
                    p.quit().await;
                }
                Err(e) => return report_err(steps, e),
            },
        }
        match smtp::test(cfg, password, token.as_deref()).await {
            Ok(()) => steps.push(ConnectionStep { step: "smtp".into(), ok: true, detail: Some(format!("{}:{}", cfg.smtp.host, cfg.smtp.port)) }),
            Err(e) => {
                steps.push(ConnectionStep { step: "smtp".into(), ok: false, detail: Some(e.detail.clone()) });
                return report_err(steps, e);
            }
        }
        ConnectionReport { ok: true, steps, error_code: None, error_detail: None, folders: Some(folders) }
    }

    pub fn add_account(&self, cfg: AccountConfig, password: &str) -> Result<Account, String> {
        let existing = self.db.accounts()?;
        if let Some(a) = existing.iter().find(|a| a.config.email.eq_ignore_ascii_case(&cfg.email) && a.config.incoming.host == cfg.incoming.host && a.config.incoming.port == cfg.incoming.port && a.config.incoming_protocol == cfg.incoming_protocol) {
            // Reconexão da mesma conta: atualiza configuração e senha.
            let mut a = a.clone();
            a.config = cfg;
            a.status = Some("ok".into());
            a.last_error = None;
            self.secrets.set(&secret_key(&a.id), password)?;
            self.db.save_account(&a)?;
            return Ok(a);
        }
        let acc = Account { id: uuid::Uuid::new_v4().simple().to_string()[..12].to_string(), config: cfg, created_at: chrono::Utc::now().to_rfc3339(), last_sync: None, status: Some("ok".into()), last_error: None };
        self.secrets.set(&secret_key(&acc.id), password)?;
        self.db.save_account(&acc)?;
        Ok(acc)
    }

    pub async fn update_account(&self, acc: Account, password: Option<String>) -> Result<Account, String> {
        self.db.account(&acc.id)?;
        if let Some(p) = password.filter(|p| !p.is_empty()) {
            self.secrets.set(&secret_key(&acc.id), &p)?;
        }
        self.db.save_account(&acc)?;
        *self.slot(&acc.id).lock().await = None;
        Ok(acc)
    }

    pub async fn remove_account(&self, id: &str) -> Result<(), String> {
        let slot = self.sessions.lock().unwrap().remove(id);
        if let Some(slot) = slot {
            if let Ok(mut g) = slot.try_lock() {
                if let Some(mut s) = g.take() {
                    let _ = tokio::time::timeout(std::time::Duration::from_secs(3), s.logout()).await;
                }
            }
        }
        let _ = self.secrets.delete(&secret_key(id));
        let _ = self.secrets.delete(&oauth_key(id));
        self.db.delete_account(id)
    }

    /// Descobre os nomes dos anexos de mensagens antigas (somente a estrutura, sem baixar arquivos).
    pub async fn backfill_attachment_names(&self, acc: &Account) -> Result<(), String> {
        let missing = self.db.missing_attachment_names(&acc.id, 400);
        if missing.is_empty() {
            return Ok(());
        }
        let mut by_folder: std::collections::BTreeMap<String, Vec<u32>> = Default::default();
        for (f, u) in missing {
            by_folder.entry(f).or_default().push(u);
        }
        let mut g = self.session(acc).await.map_err(|e| e.detail)?;
        let s = g.as_mut().ok_or("sem sessão")?;
        for (folder, uids) in by_folder {
            if imap::examine(s, &folder).await.is_err() {
                continue;
            }
            for chunk in uids.chunks(100) {
                if let Ok(list) = imap::fetch_structure(s, chunk).await {
                    for (uid, names) in list {
                        let names = if names.is_empty() { vec!["anexo".to_string()] } else { names };
                        let _ = self.db.set_attachment_names(&format!("{}:{}:{}", acc.id, folder, uid), &names);
                    }
                }
            }
        }
        Ok(())
    }

    /// Reaplica categorias e regras do usuário aos e-mails já baixados (marcadores, categoria, favorito, lido).
    /// Só altera a cópia local; não mexe no servidor. Retorna quantas mensagens mudaram.
    pub fn reapply_rules(&self) -> Result<u32, String> {
        Ok(self.reapply_rules_changes()?.len() as u32)
    }

    fn reapply_rules_changes(&self) -> Result<Vec<RuleChange>, String> {
        let ctx = self.classify_ctx();
        let all = self.db.query(&MessageQuery { folder_role: Some("all".into()), limit: Some(5000), ..Default::default() })?;
        let inbox = self.db.query(&MessageQuery { limit: Some(5000), ..Default::default() })?;
        let mut seen = std::collections::HashSet::new();
        let mut changed: Vec<RuleChange> = vec![];
        for m in all.into_iter().chain(inbox) {
            if !seen.insert(m.id.clone()) {
                continue;
            }
            let to_text = m.to.iter().map(|a| a.email.clone()).collect::<Vec<_>>().join(" ");
            let from = format!("{} {}", m.from.name.clone().unwrap_or_default(), m.from.email);
            let ci = ClassifyInput { from: &from, to: &to_text, subject: &m.subject, body: &m.snippet, list_unsubscribe: m.list_unsubscribe.as_deref(), list_id: None, precedence: None };
            let o = parse::apply_user_rules(&ci, &ctx.0, &ctx.1);
            let new_tags: Vec<String> = o.tags.iter().filter(|t| !m.tags.contains(t)).cloned().collect();
            let new_cat = o.category.clone().filter(|c| *c != m.category);
            if new_tags.is_empty() && new_cat.is_none() && !(o.star && !m.flagged) && !(o.read && !m.seen) && !(o.archive && !m.archived) {
                continue;
            }
            changed.push(RuleChange { id: m.id.clone(), added_tags: new_tags.clone(), star: o.star && !m.flagged, read: o.read && !m.seen, archive: o.archive && !m.archived });
            let patch = LocalPatch {
                add_tags: if new_tags.is_empty() { None } else { Some(new_tags) },
                category: new_cat,
                archived: if o.archive && !m.archived { Some(true) } else { None },
                ..Default::default()
            };
            self.db.update_local(&[m.id.clone()], &patch)?;
            if (o.star && !m.flagged) || (o.read && !m.seen) {
                self.db.update_flags_local(&[m.id.clone()], if o.read { Some(true) } else { None }, if o.star { Some(true) } else { None })?;
            }
        }
        Ok(changed)
    }

    // ---------------- sincronização ----------------
    fn classify_ctx(&self) -> (Vec<Value>, Vec<Value>) {
        (self.db.doc_list("categories").unwrap_or_default(), self.db.doc_list("rules").unwrap_or_default())
    }

    /// Converte bytes parciais/completos em resumo e grava. Retorna (novo?, ações de servidor das regras).
    #[allow(clippy::too_many_arguments)]
    fn store_parsed(&self, acc: &Account, folder: &str, uid: u32, raw: &[u8], flags: (bool, bool, bool), size: Option<u32>, internal_date: Option<String>, bs_attachment: Option<bool>, ctx: &(Vec<Value>, Vec<Value>), pop_uidl: Option<&str>) -> Result<(bool, bool, bool, Option<String>), String> {
        let p = parse::parse_message(raw, false);
        let thread = parse::thread_id(&p, &acc.id);
        let to_text = p.to.iter().map(|a| a.email.clone()).collect::<Vec<_>>().join(" ");
        let ci = ClassifyInput { from: &p.from.email, to: &to_text, subject: &p.subject, body: &p.snippet, list_unsubscribe: p.list_unsubscribe.as_deref(), list_id: p.list_id.as_deref(), precedence: p.precedence.as_deref() };
        let outcome = parse::apply_user_rules(&ci, &ctx.0, &ctx.1);
        let category = outcome.category.clone().unwrap_or_else(|| parse::builtin_category(&ci).to_string());
        let date = p.date.clone().or(internal_date).unwrap_or_else(|| chrono::Utc::now().to_rfc3339());
        let m = MessageSummary {
            id: format!("{}:{}:{}", acc.id, folder, uid),
            account_id: acc.id.clone(),
            folder: folder.to_string(),
            uid,
            message_id: p.message_id.clone(),
            thread_id: thread,
            subject: if p.subject.is_empty() { "(sem assunto)".into() } else { p.subject.clone() },
            from: p.from.clone(),
            to: p.to.clone(),
            cc: p.cc.clone(),
            date,
            snippet: p.snippet.clone(),
            seen: flags.0 || outcome.read,
            flagged: flags.1 || outcome.star,
            answered: flags.2,
            has_attachments: bs_attachment.unwrap_or(p.has_attachments),
            size,
            category,
            tags: outcome.tags.clone(),
            snoozed_until: None,
            resurfaced_at: None,
            archived: outcome.archive,
            list_unsubscribe: p.list_unsubscribe.clone(),
            in_reply_to: p.in_reply_to.clone(),
            references: p.references.clone(),
            attachment_names: p.attachments.iter().filter(|a| !a.inline && !a.filename.starts_with("anexo-")).map(|a| a.filename.clone()).collect(),
        };
        let body_text = parse::make_snippet(&p.snippet, 2000);
        let new = self.db.insert_message(&m, &body_text, pop_uidl)?;
        if new {
            let _ = self.db.set_attachment_names(&m.id, &m.attachment_names);
        }
        let destination = if new {
            outcome.folders.into_iter().rev().find(|(account, _)| account == &acc.id).map(|(_, path)| path)
        } else { None };
        Ok((new, new && outcome.star && !flags.1, new && outcome.read && !flags.0, destination))
    }

    pub async fn sync_account(&self, account_id: &str, folder: Option<String>, limit: u32) -> SyncReport {
        let acc = match self.db.account(account_id) {
            Ok(a) => a,
            Err(e) => return SyncReport { account_id: account_id.into(), ok: false, error_code: Some("unknown".into()), error_detail: Some(e), ..Default::default() },
        };
        let limit = limit.clamp(1, 2000);
        let res = match acc.config.incoming_protocol {
            IncomingProtocol::Imap => self.sync_imap(&acc, folder, limit).await,
            IncomingProtocol::Pop3 => self.sync_pop(&acc, limit).await,
        };
        let mut acc2 = self.db.account(account_id).unwrap_or(acc);
        match res {
            Ok((new_msgs, folders, inbox_new)) => {
                acc2.last_sync = Some(chrono::Utc::now().to_rfc3339());
                acc2.status = Some("ok".into());
                acc2.last_error = None;
                let _ = self.db.save_account(&acc2);
                if inbox_new > 0 {
                    self.emit("mail-new", json!({"accountId": account_id, "count": inbox_new}));
                }
                if acc2.config.incoming_protocol == IncomingProtocol::Imap {
                    let _ = self.backfill_attachment_names(&acc2).await;
                }
                self.emit("sync-progress", json!({"accountId": account_id, "stage": "done", "done": 1, "total": 1}));
                SyncReport { account_id: account_id.into(), ok: true, new_messages: new_msgs, folders, error_code: None, error_detail: None }
            }
            Err(e) => {
                acc2.status = Some("error".into());
                acc2.last_error = Some(e.code.clone());
                let _ = self.db.save_account(&acc2);
                self.emit("sync-progress", json!({"accountId": account_id, "stage": "error", "done": 0, "total": 0}));
                SyncReport { account_id: account_id.into(), ok: false, new_messages: 0, folders: 0, error_code: Some(e.code), error_detail: Some(e.detail) }
            }
        }
    }

    /// Sincronização individual rápida (prioritária): começa pela Entrada e inclui Enviados e as demais pastas,
    /// sem aguardar fila de outras contas nem backfill de anexos.
    pub async fn sync_account_priority(&self, account_id: &str) -> SyncReport {
        let acc = match self.db.account(account_id) {
            Ok(a) => a,
            Err(e) => return SyncReport { account_id: account_id.into(), ok: false, error_code: Some("unknown".into()), error_detail: Some(e), ..Default::default() },
        };
        let res = match acc.config.incoming_protocol {
            IncomingProtocol::Imap => self.sync_imap(&acc, None, 60).await,
            IncomingProtocol::Pop3 => self.sync_pop(&acc, 60).await,
        };
        let mut acc2 = self.db.account(account_id).unwrap_or(acc);
        match res {
            Ok((new_msgs, folders, inbox_new)) => {
                acc2.last_sync = Some(chrono::Utc::now().to_rfc3339());
                acc2.status = Some("ok".into());
                acc2.last_error = None;
                let _ = self.db.save_account(&acc2);
                if inbox_new > 0 {
                    self.emit("mail-new", json!({"accountId": account_id, "count": inbox_new}));
                }
                self.emit("sync-progress", json!({"accountId": account_id, "stage": "done", "done": 1, "total": 1}));
                SyncReport { account_id: account_id.into(), ok: true, new_messages: new_msgs, folders, error_code: None, error_detail: None }
            }
            Err(e) => {
                acc2.status = Some("error".into());
                acc2.last_error = Some(e.code.clone());
                let _ = self.db.save_account(&acc2);
                self.emit("sync-progress", json!({"accountId": account_id, "stage": "error", "done": 0, "total": 0}));
                SyncReport { account_id: account_id.into(), ok: false, new_messages: 0, folders: 0, error_code: Some(e.code), error_detail: Some(e.detail) }
            }
        }
    }

    async fn sync_imap(&self, acc: &Account, only: Option<String>, limit: u32) -> MResult<(u32, u32, u32)> {
        self.emit("sync-progress", json!({"accountId": acc.id, "stage": "connect", "done": 0, "total": 1}));
        let mut g = self.session(acc).await?;
        let r = self.sync_imap_inner(acc, g.as_mut().unwrap(), only, limit, true).await;
        if r.is_err() {
            *g = None;
        }
        r
    }

    async fn sync_imap_inner(&self, acc: &Account, s: &mut Session, only: Option<String>, limit: u32, route: bool) -> MResult<(u32, u32, u32)> {
        let folders = imap::list_folders(s, &acc.id).await?;
        for f in &folders {
            let _ = self.db.save_folder(f);
        }
        let ctx = self.classify_ctx();
        let names = self.tag_names();
        let by_kw: HashMap<String, String> = if is_gmail(acc) { HashMap::new() } else {
            names.iter().map(|(id, n)| (imap::keyword_for(n).to_lowercase(), id.clone())).collect()
        };
        let mut targets: Vec<(Folder, u32)> = vec![];
        match &only {
            Some(path) => {
                if let Some(f) = folders.iter().find(|f| &f.path == path) {
                    targets.push((f.clone(), limit));
                }
            }
            None => {
                if let Some(f) = folders.iter().find(|f| f.role == "inbox") {
                    targets.push((f.clone(), limit));
                }
                for role in SIDE_FOLDERS {
                    for f in folders.iter().filter(|f| f.role == *role) {
                        targets.push((f.clone(), if *role == "sent" { limit } else { limit.min(50) }));
                    }
                }
                for f in folders.iter().filter(|f| f.role == "other") {
                    targets.push((f.clone(), limit.min(25)));
                }
                // Gmail não tem pasta "Arquivo": os arquivados ficam em "Todos os e-mails".
                if !folders.iter().any(|f| f.role == "archive") {
                    if let Some(f) = folders.iter().find(|f| f.role == "all") {
                        targets.push((f.clone(), limit.min(50)));
                    }
                }
            }
        }
        let total = targets.len() as u32;
        let mut new_total = 0;
        let mut routed = std::collections::BTreeMap::<String, u32>::new();
        let mut inbox_new = 0;
        for (i, (f, lim)) in targets.iter().enumerate() {
            self.emit("sync-progress", json!({"accountId": acc.id, "stage": f.role, "done": i, "total": total}));
            let state = match imap::examine(s, &f.path).await {
                Ok(st) => st,
                Err(e) if e.code == "unknown" => continue, // pasta inacessível
                Err(e) => return Err(e),
            };
            if let Some(v) = state.uid_validity {
                match self.db.folder_uidvalidity(&acc.id, &f.path) {
                    Some(old) if old != v => {
                        let _ = self.db.clear_folder(&acc.id, &f.path);
                        let _ = self.db.set_folder_uidvalidity(&acc.id, &f.path, v);
                    }
                    None => {
                        let _ = self.db.set_folder_uidvalidity(&acc.id, &f.path, v);
                    }
                    _ => {}
                }
            }
            let max_uid = self.db.max_uid(&acc.id, &f.path);
            // Atualiza flags e remoções das mensagens recentes já conhecidas (em lote numa única transação).
            let recent = self.db.recent_uids(&acc.id, &f.path, 300);
            if !recent.is_empty() {
                if let Ok(flags) = imap::fetch_flags_kw(s, &recent).await {
                    let present: std::collections::HashSet<u32> = flags.iter().map(|f| f.0).collect();
                    let batch: Vec<(u32, bool, bool, bool)> = flags.iter().map(|(u, s, fl, a, _)| (*u, *s, *fl, *a)).collect();
                    let _ = self.db.batch_set_flags_by_uid(&acc.id, &f.path, &batch);
                    // palavras-chave do servidor (outros clientes) viram os marcadores de mesmo nome aqui
                    if !by_kw.is_empty() {
                        for (uid, _, _, _, kws) in &flags {
                            let ids: Vec<String> = kws.iter().filter_map(|k| by_kw.get(&k.to_lowercase()).cloned()).collect();
                            if !ids.is_empty() {
                                let _ = self.db.add_tags_if_missing(&format!("{}:{}:{}", acc.id, f.path, uid), &ids);
                            }
                        }
                    }
                    let gone: Vec<String> = recent.iter().filter(|u| !present.contains(u)).map(|u| format!("{}:{}:{}", acc.id, f.path, u)).collect();
                    if !gone.is_empty() && (state.exists == 0 || gone.len() < recent.len()) {
                        let _ = self.db.delete_messages(&gone);
                    }
                }
            }
            let fetched = imap::fetch_new(s, &state, max_uid, *lim).await?;
            let mut star_uids = vec![];
            let mut read_uids = vec![];
            let mut moves = std::collections::BTreeMap::<String, Vec<u32>>::new();
            for fx in &fetched {
                let (new, star, read, destination) = self
                    .store_parsed(acc, &f.path, fx.uid, &fx.partial, (fx.seen, fx.flagged, fx.answered), fx.size, fx.internal_date.clone(), fx.bs_attachment, &ctx, None)
                    .map_err(|e| MailError::new("unknown", e))?;
                let _ = self.db.set_attachment_names(&format!("{}:{}:{}", acc.id, f.path, fx.uid), &fx.attachment_names);
                if new {
                    new_total += 1;
                    if f.role == "inbox" && max_uid > 0 && !fx.seen {
                        inbox_new += 1;
                    }
                }
                if route && f.role == "inbox" {
                    if let Some(dest) = destination.filter(|path| folders.iter().any(|folder|
                        folder.path == *path && matches!(folder.role.as_str(), "other" | "archive"))) {
                        moves.entry(dest).or_default().push(fx.uid);
                    }
                }
                if star {
                    star_uids.push(fx.uid);
                }
                if read {
                    read_uids.push(fx.uid);
                }
            }
            if f.role == "sent" {
                let _ = self.db.reconcile_sent(&acc.id, &f.path);
            }
            // Ações explícitas das regras do usuário (favoritar/marcar como lida).
            if !star_uids.is_empty() {
                let _ = imap::store_flags(s, &f.path, &star_uids, None, Some(true)).await;
            }
            if !read_uids.is_empty() {
                let _ = imap::store_flags(s, &f.path, &read_uids, Some(true), None).await;
            }
            // Marcadores e "arquivar" das regras também no servidor de origem (Gmail: marcador do Gmail;
            // outros: palavra-chave IMAP), para valer no webmail, no celular e em outros clientes.
            let gmail = is_gmail(acc);
            let mut label_groups = std::collections::BTreeMap::<Vec<String>, Vec<u32>>::new();
            let mut archive_uids = vec![];
            for fx in &fetched {
                let id = format!("{}:{}:{}", acc.id, f.path, fx.uid);
                let incoming: Vec<_> = fx.keywords.iter().filter_map(|k| by_kw.get(&k.to_lowercase()).cloned()).collect();
                if !incoming.is_empty() { let _ = self.db.add_tags_if_missing(&id, &incoming); }
                let Ok(m) = self.db.summary(&id) else { continue };
                let mut lbls: Vec<String> = m.tags.iter().filter_map(|t| names.get(t).cloned()).collect();
                lbls.sort();
                // só o que a regra pôs e o servidor ainda não tem
                lbls.retain(|n| !fx.keywords.iter().any(|k| k.eq_ignore_ascii_case(&imap::keyword_for(n))));
                if !lbls.is_empty() && max_uid > 0 {
                    label_groups.entry(lbls).or_default().push(fx.uid);
                }
                if route && f.role == "inbox" && m.archived && max_uid > 0 && !moves.values().any(|v| v.contains(&fx.uid)) {
                    archive_uids.push(fx.uid);
                }
            }
            for (lbls, uids) in label_groups {
                let _ = imap::store_labels(s, &f.path, &uids, &lbls, &[], gmail).await;
            }
            if !archive_uids.is_empty() {
                let dest = folders.iter().find(|x| x.role == "archive").or_else(|| folders.iter().find(|x| x.role == "all")).map(|x| x.path.clone());
                if let Some(dest) = dest {
                    if imap::move_uids(s, &f.path, &archive_uids, &dest).await.is_ok() {
                        let ids = archive_uids.iter().map(|uid| format!("{}:{}:{uid}", acc.id, f.path)).collect::<Vec<_>>();
                        let _ = self.db.delete_messages(&ids);
                    }
                }
            }
            for (dest, uids) in moves {
                // Em caso de recusa do servidor, mantém a mensagem original disponível.
                if imap::move_uids(s, &f.path, &uids, &dest).await.is_ok() {
                    let ids = uids.iter().map(|uid| format!("{}:{}:{uid}", acc.id, f.path)).collect::<Vec<_>>();
                    self.db.delete_messages(&ids).map_err(|e| MailError::new("unknown", e))?;
                    *routed.entry(dest).or_default() += uids.len() as u32;
                }
            }
            let mut ff = f.clone();
            ff.total = state.exists;
            let _ = self.db.save_folder(&ff);
        }
        // Gmail: as 50 mais novas de "Todos os e-mails" quase sempre são as da Caixa de entrada/Enviados.
        // Para a pasta Arquivados mostrar algo, busca no Gmail os arquivados de verdade e baixa os mais recentes.
        if only.is_none() && !folders.iter().any(|f| f.role == "archive") {
            if let Some(all) = folders.iter().find(|f| f.role == "all") {
                // Marcadores do Gmail com o mesmo nome dos marcadores do app (aplicados no Gmail web ou no celular).
                for (tag_id, name) in names {
                    let Ok(uids) = imap::gmail_label_uids(s, &all.path, &name).await else { continue };
                    let uids: Vec<u32> = uids.into_iter().rev().take(500).collect();
                    let mids = self.db.message_ids_for_uids(&acc.id, &all.path, &uids);
                    if !mids.is_empty() {
                        self.db.add_tag_by_message_ids(&acc.id, &mids, &tag_id);
                    }
                }
                // Adiados no Gmail: aparecem em "Adiados" aqui; quando voltam lá, sobem ao topo da caixa aqui.
                if let Ok(snoozed) = imap::gmail_snoozed_uids(s, &all.path).await {
                    let known: std::collections::HashSet<u32> = self.db.recent_uids(&acc.id, &all.path, 100_000).into_iter().collect();
                    let missing: Vec<u32> = snoozed.iter().copied().filter(|u| !known.contains(u)).take(200).collect();
                    for chunk in missing.chunks(50) {
                        let Ok(fetched) = imap::fetch_uids(s, chunk).await else { break };
                        for fx in &fetched {
                            if let Ok((new, _, _, _)) = self.store_parsed(acc, &all.path, fx.uid, &fx.partial, (fx.seen, fx.flagged, fx.answered), fx.size, fx.internal_date.clone(), fx.bs_attachment, &ctx, None) {
                                let _ = self.db.set_attachment_names(&format!("{}:{}:{}", acc.id, all.path, fx.uid), &fx.attachment_names);
                                if new {
                                    new_total += 1;
                                }
                            }
                        }
                    }
                    let woke = self.db.mirror_gmail_snoozed(&acc.id, &all.path, &snoozed);
                    if !woke.is_empty() {
                        self.db.resurface_by_message_id(&acc.id, &woke);
                        inbox_new += woke.len() as u32;
                    }
                }
                if let Ok(uids) = imap::gmail_archived_uids(s, &all.path).await {
                    let known: std::collections::HashSet<u32> = self.db.recent_uids(&acc.id, &all.path, 100_000).into_iter().collect();
                    let first = !uids.iter().any(|u| known.contains(u));
                    let cap = if first { 300 } else { 150 };
                    let mut missing: Vec<u32> = uids.into_iter().rev().filter(|u| !known.contains(u)).take(cap).collect();
                    missing.sort_unstable();
                    for chunk in missing.chunks(50) {
                        let Ok(fetched) = imap::fetch_uids(s, chunk).await else { break };
                        for fx in &fetched {
                            if let Ok((new, _, _, _)) = self.store_parsed(acc, &all.path, fx.uid, &fx.partial, (fx.seen, fx.flagged, fx.answered), fx.size, fx.internal_date.clone(), fx.bs_attachment, &ctx, None) {
                                let _ = self.db.set_attachment_names(&format!("{}:{}:{}", acc.id, all.path, fx.uid), &fx.attachment_names);
                                if new {
                                    new_total += 1;
                                }
                            }
                        }
                    }
                }
            }
        }
        for (dest, count) in routed {
            // O destino tem novos UIDs atribuídos pelo servidor.
            let _ = Box::pin(self.sync_imap_inner(acc, s, Some(dest), count + 50, false)).await;
        }
        Ok((new_total, folders.len() as u32, inbox_new))
    }

    async fn sync_pop(&self, acc: &Account, limit: u32) -> MResult<(u32, u32, u32)> {
        for (path, name, role) in [("INBOX", "INBOX", "inbox"), ("local/Arquivo", "Arquivo", "archive"), ("local/Lixeira", "Lixeira", "trash"), ("local/Enviados", "Enviados", "sent")] {
            let _ = self.db.save_folder(&Folder { account_id: acc.id.clone(), path: path.into(), name: name.into(), role: role.into(), unread: 0, total: 0 });
        }
        let mut steps = vec![];
        let mut p = Pop3::connect(&acc.config, &self.password(&acc.id), &mut steps).await?;
        let list = p.uidl().await?;
        let known = self.db.pop_uidls(&acc.id);
        let first = known.is_empty();
        let ctx = self.classify_ctx();
        let mut fresh: Vec<&(u32, String)> = list.iter().filter(|(_, u)| !known.contains(u)).collect();
        if fresh.len() > limit as usize {
            fresh.drain(0..fresh.len() - limit as usize);
        }
        let mut new_total = 0;
        for (n, uidl) in fresh {
            let raw = p.top(*n, 40).await?;
            // UID local estável derivado do número de mensagem visto pela primeira vez.
            let uid = self.db.max_uid(&acc.id, "INBOX").max(self.db.max_uid(&acc.id, "local/Arquivo")).max(self.db.max_uid(&acc.id, "local/Lixeira")) + 1;
            let (new, _, _, _) = self.store_parsed(acc, "INBOX", uid, &raw, (false, false, false), None, None, None, &ctx, Some(uidl)).map_err(|e| MailError::new("unknown", e))?;
            if new {
                new_total += 1;
            }
        }
        p.quit().await;
        Ok((new_total, 1, if first { 0 } else { new_total }))
    }

    // ---------------- leitura ----------------
    async fn raw_body(&self, id: &str) -> MResult<Vec<u8>> {
        if let Some(b) = self.db.body(id) {
            return Ok(b);
        }
        let m = self.db.summary(id).map_err(|e| MailError::new("unknown", e))?;
        let acc = self.db.account(&m.account_id).map_err(|e| MailError::new("unknown", e))?;
        let raw = match acc.config.incoming_protocol {
            IncomingProtocol::Imap => {
                let mut g = self.session(&acc).await?;
                let r = imap::fetch_full(g.as_mut().unwrap(), &m.folder, m.uid).await;
                if r.is_err() {
                    *g = None;
                }
                r?
            }
            IncomingProtocol::Pop3 => {
                let uidl: Option<String> = self.db.with(|c| c.query_row("SELECT pop_uidl FROM messages WHERE id=?", [id], |r| r.get(0))).ok().flatten();
                let uidl = uidl.ok_or_else(|| MailError::new("unknown", "Mensagem sem UIDL"))?;
                let mut steps = vec![];
                let mut p = Pop3::connect(&acc.config, &self.password(&acc.id), &mut steps).await?;
                let n = p.uidl().await?.into_iter().find(|(_, u)| *u == uidl).map(|(n, _)| n).ok_or_else(|| MailError::new("unknown", "Mensagem removida do servidor"))?;
                let raw = p.retr(n).await?;
                p.quit().await;
                raw
            }
        };
        let parsed = parse::parse_message(&raw, true);
        let _ = self.db.save_body(id, &raw, &parsed.text.clone().unwrap_or_default());
        Ok(raw)
    }

    pub async fn get_message(&self, id: &str) -> Result<MessageFull, String> {
        let summary = self.db.summary(id)?;
        let raw = self.raw_body(id).await.map_err(|e| e.detail)?;
        let p = parse::parse_message(&raw, true);
        let keep = ["Reply-To", "List-Unsubscribe", "List-Id", "Return-Path", "Authentication-Results", "X-Mailer", "Delivered-To", "Message-ID", "Date"];
        let headers: HashMap<String, String> = p.headers.iter().filter(|(k, _)| keep.iter().any(|x| x.eq_ignore_ascii_case(k))).map(|(k, v)| (k.clone(), v.clone())).collect();
        Ok(MessageFull { summary, html: p.html, text: p.text, attachments: p.attachments, headers: Some(headers), bcc: p.bcc, reply_to: p.reply_to })
    }

    /// Mensagem original (RFC 822) — usada em "Baixar mensagem (.eml)".
    pub async fn raw_message(&self, id: &str) -> Result<Vec<u8>, String> {
        self.raw_body(id).await.map_err(|e| e.detail)
    }

    pub async fn attachment(&self, id: &str, index: u32) -> Result<(Vec<u8>, String), String> {
        let raw = self.raw_body(id).await.map_err(|e| e.detail)?;
        let p = parse::parse_message(&raw, false);
        let name = p.attachments.get(index as usize).map(|a| a.filename.clone()).unwrap_or_else(|| "anexo".into());
        let data = parse::attachment_bytes(&raw, index).ok_or("Anexo não encontrado")?;
        Ok((data, name))
    }

    /// Nomes dos marcadores do usuário (id -> nome).
    pub fn tag_names(&self) -> HashMap<String, String> {
        self.db
            .doc_list("tags")
            .unwrap_or_default()
            .into_iter()
            .filter_map(|v| Some((v.get("id")?.as_str()?.to_string(), v.get("name")?.as_str()?.trim().to_string())))
            .filter(|(_, n)| !n.is_empty())
            .collect()
    }

    /// Aplica a alteração local (marcadores, categoria, adiamento…) e espelha os marcadores no servidor de origem.
    /// Aplica a alteração local agora e devolve o que mudou nos marcadores (nomes a pôr/retirar, por grupo de mensagens).
    pub fn update_local_tag_diff(&self, ids: &[String], patch: &LocalPatch) -> Result<Vec<(Vec<String>, Vec<String>, Vec<String>)>, String> {
        let touches_tags = patch.tags.is_some() || patch.add_tags.is_some() || patch.remove_tags.is_some();
        let before: HashMap<String, Vec<String>> = if touches_tags { self.db.summaries_by_ids(ids)?.into_iter().map(|m| (m.id, m.tags)).collect() } else { HashMap::new() };
        self.db.update_local(ids, patch)?;
        if !touches_tags {
            return Ok(vec![]);
        }
        let after: HashMap<String, Vec<String>> = self.db.summaries_by_ids(ids)?.into_iter().map(|m| (m.id, m.tags)).collect();
        let names = self.tag_names();
        // agrupa mensagens com a mesma diferença (para poucos comandos no servidor)
        let mut groups: HashMap<(Vec<String>, Vec<String>), Vec<String>> = HashMap::new();
        for (id, now) in &after {
            let old = before.get(id).cloned().unwrap_or_default();
            let mut add: Vec<String> = now.iter().filter(|t| !old.contains(t)).filter_map(|t| names.get(t).cloned()).collect();
            let mut rem: Vec<String> = old.iter().filter(|t| !now.contains(t)).filter_map(|t| names.get(t).cloned()).collect();
            if add.is_empty() && rem.is_empty() {
                continue;
            }
            add.sort();
            rem.sort();
            groups.entry((add, rem)).or_default().push(id.clone());
        }
        Ok(groups.into_iter().map(|((a, r), ids)| (a, r, ids)).collect())
    }

    /// Envia marcadores ao servidor IMAP (falhas não bloqueiam: a cópia local já foi alterada).
    pub async fn push_labels_server(&self, ids: &[String], add: &[String], remove: &[String]) {
        for ((acc_id, folder), items) in self.group(ids) {
            let Ok(acc) = self.db.account(&acc_id) else { continue };
            if acc.config.incoming_protocol != IncomingProtocol::Imap {
                continue;
            }
            let uids: Vec<u32> = items.iter().map(|i| i.1).collect();
            let Ok(mut g) = self.session(&acc).await else { continue };
            if imap::store_labels(g.as_mut().unwrap(), &folder, &uids, add, remove, is_gmail(&acc)).await.is_err() {
                *g = None;
            }
        }
    }

    /// Reaplica as regras aos e-mails já baixados e leva o resultado ao servidor de origem
    /// (marcadores, favoritos, lidos e arquivamento).
    pub async fn reapply_rules_mirrored(&self) -> Result<u32, String> {
        let changes = self.reapply_rules_changes()?;
        let names = self.tag_names();
        let mut label_groups: HashMap<Vec<String>, Vec<String>> = HashMap::new();
        let (mut star, mut read, mut archive) = (vec![], vec![], vec![]);
        for c in &changes {
            let mut l: Vec<String> = c.added_tags.iter().filter_map(|t| names.get(t).cloned()).collect();
            l.sort();
            if !l.is_empty() {
                label_groups.entry(l).or_default().push(c.id.clone());
            }
            if c.star { star.push(c.id.clone()); }
            if c.read { read.push(c.id.clone()); }
            if c.archive { archive.push(c.id.clone()); }
        }
        for (l, ids) in label_groups {
            self.push_labels_server(&ids, &l, &[]).await;
        }
        if !star.is_empty() { let _ = self.push_flags_server(&star, None, Some(true)).await; }
        if !read.is_empty() { let _ = self.push_flags_server(&read, Some(true), None).await; }
        // arquivar no servidor: só cópias que estão na caixa de entrada
        let inbox_archive: Vec<String> = archive.into_iter().filter(|id| self.db.summary(id).map(|m| self.db.folder_by_role(&m.account_id, "inbox").as_deref() == Some(m.folder.as_str())).unwrap_or(false)).collect();
        if !inbox_archive.is_empty() {
            let _ = self.move_messages(&inbox_archive, "archive").await;
        }
        Ok(changes.len() as u32)
    }

    fn group(&self, ids: &[String]) -> HashMap<(String, String), Vec<(String, u32)>> {
        let mut g: HashMap<(String, String), Vec<(String, u32)>> = HashMap::new();
        for id in ids {
            if let Some((a, f, u)) = split_id(id) {
                if f == "local/Enviados" && self.db.account(&a).is_ok_and(|acc| acc.config.incoming_protocol == IncomingProtocol::Imap) { continue; }
                g.entry((a, f)).or_default().push((id.clone(), u));
            }
        }
        g
    }

    pub async fn set_flags(&self, ids: &[String], seen: Option<bool>, flagged: Option<bool>) -> Result<(), String> {
        self.db.update_flags_local(ids, seen, flagged)?;
        self.push_flags_server(ids, seen, flagged).await
    }

    /// Envia as marcações ao servidor IMAP (a cópia local já foi atualizada).
    pub async fn push_flags_server(&self, ids: &[String], seen: Option<bool>, flagged: Option<bool>) -> Result<(), String> {
        let mut errors = vec![];
        for ((acc_id, folder), items) in self.group(ids) {
            let Ok(acc) = self.db.account(&acc_id) else { continue };
            if acc.config.incoming_protocol != IncomingProtocol::Imap {
                continue;
            }
            let uids: Vec<u32> = items.iter().map(|i| i.1).collect();
            match self.session(&acc).await {
                Ok(mut g) => {
                    if let Err(e) = imap::store_flags(g.as_mut().unwrap(), &folder, &uids, seen, flagged).await {
                        *g = None;
                        errors.push(e.detail);
                    }
                }
                Err(e) => errors.push(e.detail),
            }
        }
        if errors.is_empty() {
            Ok(())
        } else {
            Err(format!("Alteração salva localmente; o servidor não confirmou: {}", errors.join("; ")))
        }
    }

    pub async fn move_messages(&self, ids: &[String], target: &str) -> Result<(), String> {
        let roles = ["archive", "trash", "spam", "inbox", "sent", "drafts", "all"];
        let mut resync: Vec<(String, String)> = vec![];
        for ((acc_id, folder), items) in self.group(ids) {
            let acc = self.db.account(&acc_id)?;
            let msg_ids: Vec<String> = items.iter().map(|i| i.0.clone()).collect();
            let dest = if roles.contains(&target) {
                let mut d = self.db.folder_by_role(&acc_id, target);
                if d.is_none() && target == "archive" {
                    d = self.db.folder_by_role(&acc_id, "all");
                }
                d
            } else {
                Some(target.to_string())
            };
            let Some(dest) = dest else {
                if target == "archive" {
                    // Sem pasta de arquivo no servidor: arquiva localmente.
                    self.db.update_local(&msg_ids, &LocalPatch { archived: Some(true), snoozed_until: Some(None), ..Default::default() })?;
                    continue;
                }
                return Err(format!("A conta {} não tem pasta para '{target}'", acc.config.email));
            };
            if dest == folder {
                if target == "inbox" {
                    self.db.update_local(&msg_ids, &LocalPatch { archived: Some(false), ..Default::default() })?;
                } else if target == "archive" {
                    self.db.update_local(&msg_ids, &LocalPatch { archived: Some(true), snoozed_until: Some(None), ..Default::default() })?;
                }
                continue;
            }
            match acc.config.incoming_protocol {
                IncomingProtocol::Pop3 => {
                    // Somente local: mantém o UIDL para não baixar de novo.
                    self.db.with(|c| {
                        for (id, uid) in &items {
                            let new_id = format!("{}:{}:{}", acc_id, dest, uid);
                            c.execute(
                                "UPDATE messages SET folder=?, id=?, snoozed_until=CASE WHEN ? THEN NULL ELSE snoozed_until END WHERE id=?",
                                rusqlite::params![dest, new_id, target == "archive", id],
                            )?;
                            c.execute("UPDATE messages_fts SET id=? WHERE id=?", rusqlite::params![new_id, id])?;
                            c.execute("UPDATE bodies SET id=? WHERE id=?", rusqlite::params![new_id, id])?;
                        }
                        Ok(())
                    })?;
                }
                IncomingProtocol::Imap => {
                    let uids: Vec<u32> = items.iter().map(|i| i.1).collect();
                    let mut g = self.session(&acc).await.map_err(|e| e.detail)?;
                    let r = imap::move_uids(g.as_mut().unwrap(), &folder, &uids, &dest).await;
                    if let Err(e) = r {
                        *g = None;
                        return Err(e.detail);
                    }
                    self.db.delete_messages(&msg_ids)?;
                    drop(g);
                    if !resync.contains(&(acc_id.clone(), dest.clone())) {
                        resync.push((acc_id.clone(), dest.clone()));
                    }
                }
            }
        }
        // Traz as mensagens movidas no destino já com o novo UID (ex.: Arquivados aparece na hora).
        for (acc_id, dest) in resync {
            let _ = self.sync_account(&acc_id, Some(dest), 30).await;
        }
        Ok(())
    }

    pub async fn server_search(&self, account_id: &str, text: &str) -> Result<u32, String> {
        let acc = self.db.account(account_id)?;
        let q = text.trim();
        if q.is_empty() {
            return Ok(0);
        }
        let mut new_att_ids: Vec<String> = vec![];
        let mut total = 0u32;

        if acc.config.incoming_protocol == IncomingProtocol::Imap {
            let gmail = is_gmail(&acc);
            let mut folders: Vec<String> = vec![];
            if let Some(a) = self.db.folder_by_role(account_id, "all") {
                // No Gmail, "Todos os e-mails" já cobre todas as pastas (exceto spam/lixeira) numa busca só.
                folders.push(a);
            } else {
                if let Some(i) = self.db.folder_by_role(account_id, "inbox") {
                    folders.push(i);
                }
                for r in ["archive", "sent"] {
                    if let Some(f) = self.db.folder_by_role(account_id, r) {
                        folders.push(f);
                    }
                }
            }
            if !gmail {
                for folder in self.db.folders(account_id)? {
                    if folder.role == "other" && !folders.contains(&folder.path) {
                        folders.push(folder.path);
                    }
                }
            }
            folders.retain(|f| f != "local/Enviados");
            if folders.is_empty() {
                folders.push("INBOX".into());
            }
            let ctx = self.classify_ctx();
            let mut g = self.session(&acc).await.map_err(|e| e.detail)?;
            let s = g.as_mut().unwrap();
            for f in &folders {
                let uids = match imap::search(s, f, q, gmail).await {
                    Ok(u) => u,
                    Err(e) => {
                        *g = None;
                        return Err(e.detail);
                    }
                };
                total += uids.len() as u32;
                let mut list: Vec<u32> = uids.into_iter().collect();
                list.sort_unstable_by(|a, b| b.cmp(a));
                list.truncate(500);
                let missing: Vec<u32> = list.iter().copied().filter(|u| self.db.summary(&format!("{}:{}:{}", acc.id, f, u)).is_err()).collect();
                for chunk in missing.chunks(50) {
                    let fetched = imap::fetch_uids(s, chunk).await.map_err(|e| e.detail)?;
                    for fx in fetched {
                        let id = format!("{}:{}:{}", acc.id, f, fx.uid);
                        let _ = self.store_parsed(&acc, f, fx.uid, &fx.partial, (fx.seen, fx.flagged, fx.answered), fx.size, fx.internal_date.clone(), fx.bs_attachment, &ctx, None);
                        let _ = self.db.set_attachment_names(&id, &fx.attachment_names);
                        if fx.bs_attachment.unwrap_or(false) || !fx.attachment_names.is_empty() {
                            new_att_ids.push(id);
                        }
                    }
                }
                // Também inclui na indexação de anexos mensagens já baixadas que o servidor (ex.: Gmail X-GM-RAW) encontrou
                for u in list.into_iter().take(40) {
                    let id = format!("{}:{}:{}", acc.id, f, u);
                    if !new_att_ids.contains(&id) {
                        if let Ok(m) = self.db.summary(&id) {
                            if m.has_attachments && self.db.body(&id).is_none() {
                                new_att_ids.push(id);
                            }
                        }
                    }
                }
            }
            drop(g);
        }

        // Indexa o conteúdo dos anexos encontrados pelo servidor para a busca local (FTS5) exibir imediatamente
        for id in new_att_ids.into_iter().take(30) {
            let _ = self.raw_body(&id).await;
        }

        // Verifica quantos resultados já aparecem localmente
        let local_query = MessageQuery {
            account_ids: Some(vec![account_id.to_string()]),
            folder_role: Some("all".into()),
            text: Some(q.to_string()),
            limit: Some(50),
            ..Default::default()
        };
        let mut matched = self.db.count(&local_query).unwrap_or(0);

        // Se ainda não encontrou (ex.: servidor IMAP comum não indexa PDF/DOCX), indexa anexos locais ainda não lidos
        if matched == 0 {
            let unindexed = self.db.unindexed_attachment_messages(account_id, 30);
            for id in unindexed {
                let _ = self.raw_body(&id).await;
            }
            matched = self.db.count(&local_query).unwrap_or(0);
        }

        // Se ainda não encontrou nem no servidor nem nos locais, busca e baixa e-mails mais antigos e indexa seus anexos
        if matched < 5 && acc.config.incoming_protocol == IncomingProtocol::Imap {
            let target_role = if self.db.folder_by_role(account_id, "all").is_some() { "all" } else { "inbox" };
            let fetched_older = self.fetch_older(account_id, None, Some(target_role.into()), 250).await.unwrap_or(0);
            if fetched_older > 0 {
                let unindexed = self.db.unindexed_attachment_messages(account_id, 25);
                for id in unindexed {
                    let _ = self.raw_body(&id).await;
                }
                matched = self.db.count(&local_query).unwrap_or(0);
            }
        }

        Ok(matched.max(total))
    }

    /// Baixa do servidor até `count` mensagens mais antigas que a mais antiga já sincronizada na pasta
    /// (caminho exato ou papel: inbox, sent, archive…). Devolve quantas mensagens novas entraram.
    pub async fn fetch_older(&self, account_id: &str, folder: Option<String>, role: Option<String>, count: u32) -> Result<u32, String> {
        let acc = self.db.account(account_id)?;
        if acc.config.incoming_protocol != IncomingProtocol::Imap {
            return Ok(0);
        }
        let path = match folder {
            Some(f) => f,
            None => {
                let r = role.unwrap_or_else(|| "inbox".into());
                // Gmail não tem pasta de arquivo: usa "Todos os e-mails"
                let found = self.db.folder_by_role(account_id, &r).or_else(|| if r == "archive" { self.db.folder_by_role(account_id, "all") } else { None });
                match found {
                    Some(p) => p,
                    None if r == "inbox" => "INBOX".into(),
                    None => return Ok(0),
                }
            }
        };
        // Uma pesquisa pode ter trazido um UID muito antigo isolado.
        let known: std::collections::HashSet<_> = self.db.recent_uids(account_id, &path, u32::MAX).into_iter().collect();
        let upper = known.iter().copied().max().unwrap_or(u32::MAX);
        let ctx = self.classify_ctx();
        let mut g = self.session(&acc).await.map_err(|e| e.detail)?;
        let s = g.as_mut().unwrap();
        let older = match imap::uids_below(s, &path, upper).await {
            Ok(v) => v,
            Err(e) => {
                *g = None;
                return Err(e.detail);
            }
        };
        let take: Vec<u32> = older.iter().rev().filter(|u| !known.contains(*u)).take(count.clamp(1, 1000) as usize).copied().collect();
        let mut new_total = 0u32;
        let mut sorted = take;
        sorted.sort_unstable();
        for chunk in sorted.chunks(50) {
            let fetched = imap::fetch_uids(s, chunk).await.map_err(|e| e.detail)?;
            for fx in fetched {
                if let Ok((new, _, _, _)) = self.store_parsed(&acc, &path, fx.uid, &fx.partial, (fx.seen, fx.flagged, fx.answered), fx.size, fx.internal_date.clone(), fx.bs_attachment, &ctx, None) {
                    let _ = self.db.set_attachment_names(&format!("{}:{}:{}", acc.id, path, fx.uid), &fx.attachment_names);
                    if new {
                        new_total += 1;
                    }
                }
            }
        }
        Ok(new_total)
    }

    // ---------------- envio ----------------
    pub async fn send(&self, mail: &OutgoingMail) -> SendResult {
        let acc = match self.db.account(&mail.account_id) {
            Ok(a) => a,
            Err(e) => return SendResult { ok: false, error_code: Some("unknown".into()), error_detail: Some(e), message_id: None },
        };
        let (msg, mid) = match smtp::build(&acc.config, mail) {
            Ok(x) => x,
            Err(e) => return SendResult { ok: false, error_code: Some(e.code), error_detail: Some(e.detail), message_id: None },
        };
        let raw = msg.formatted();
        let token = self.oauth(&acc).await;
        if let Err(e) = smtp::send(&acc.config, &self.password(&acc.id), token.as_deref(), msg).await {
            return SendResult { ok: false, error_code: Some(e.code), error_detail: Some(e.detail), message_id: None };
        }
        if mail.save_to_sent != Some(false) {
            // SMTP já aceitou. A cópia local fica até a confirmação pelo Message-ID.
            let path = "local/Enviados";
            let _ = self.db.save_folder(&Folder { account_id: acc.id.clone(), path: path.into(), name: "Enviados (local)".into(), role: "sent".into(), unread: 0, total: 0 });
            let uid = self.db.max_uid(&acc.id, path) + 1;
            let ctx = (vec![], vec![]);
            if let Ok((true, _, _, _)) = self.store_parsed(&acc, path, uid, &raw, (true, false, false), Some(raw.len() as u32), None, None, &ctx, Some(&format!("sent-{mid}"))) {
                let _ = self.db.save_body(&format!("{}:{path}:{uid}", acc.id), &raw, &mail.text);
            }
            if acc.config.incoming_protocol == IncomingProtocol::Imap && !is_gmail(&acc) && !acc.config.smtp.host.contains("gmail.com") {
                if let Ok(mut g) = self.session(&acc).await {
                    let s = g.as_mut().unwrap();
                    if let Ok(folders) = imap::list_folders(s, &acc.id).await {
                        if let Some(sent) = folders.iter().filter(|f| f.role == "sent").min_by_key(|f| f.path.len()) {
                            let _ = self.db.save_folder(sent);
                            if imap::append(s, &sent.path, &raw).await.is_err() {
                                *g = None;
                            }
                        }
                    }
                }
            }
        }
        // Grava a resposta antes de mover a original para o arquivo.
        if let Some(irt) = &mail.in_reply_to {
            let irt = irt.trim_matches(['<', '>']).to_string();
            let _ = self.db.with(|c| c.execute("UPDATE messages SET answered=1 WHERE message_id=? AND account_id=?", [irt.clone(), acc.id.clone()]));
            if acc.config.incoming_protocol == IncomingProtocol::Imap {
                let originals: Vec<(String, u32)> = self.db.with(|c| {
                    let mut stmt = c.prepare("SELECT folder, uid FROM messages WHERE account_id=? AND message_id=? AND pop_uidl IS NULL")?;
                    let rows = stmt.query_map([&acc.id, &irt], |r| Ok((r.get(0)?, r.get(1)?)))?;
                    rows.collect()
                }).unwrap_or_default();
                if !originals.is_empty() {
                    if let Ok(mut g) = self.session(&acc).await {
                        for (folder, uid) in originals {
                            let _ = imap::mark_answered(g.as_mut().unwrap(), &folder, uid).await;
                        }
                    }
                }
            }
        }
        SendResult { ok: true, message_id: Some(mid), error_code: None, error_detail: None }
    }

    pub fn account_ids(&self) -> Vec<String> {
        self.db.accounts().unwrap_or_default().into_iter().map(|a| a.id).collect()
    }
}
