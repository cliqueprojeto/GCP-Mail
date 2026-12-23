//! Cliente IMAP (async-imap sobre rustls).
use std::collections::HashSet;

use async_imap::types::{Fetch, Flag, NameAttribute};
use futures::TryStreamExt;
use imap_proto::types::BodyStructure;

use super::net::{auth_error, tcp_connect, tls_wrap, with_timeout, MResult, MailError, Stream};
use super::types::*;

pub type Session = async_imap::Session<Stream>;

struct XOAuth2 {
    user: String,
    token: String,
}

impl async_imap::Authenticator for &XOAuth2 {
    type Response = String;
    fn process(&mut self, _challenge: &[u8]) -> Self::Response {
        format!("user={}\x01auth=Bearer {}\x01\x01", self.user, self.token)
    }
}

fn imap_err(e: async_imap::error::Error, what: &str) -> MailError {
    use async_imap::error::Error as E;
    match e {
        E::Io(io) => super::net::io_error(&io, what),
        E::ConnectionLost => MailError::new("unknown", format!("{what}: conexão perdida")),
        other => MailError::new("unknown", format!("{what}: {other}")),
    }
}

/// Conecta e autentica, registrando etapas para o relatório de conexão.
pub async fn connect(cfg: &AccountConfig, secret: &str, oauth_token: Option<&str>, steps: &mut Vec<ConnectionStep>) -> MResult<Session> {
    let host = cfg.incoming.host.trim();
    if host.is_empty() {
        return Err(MailError::new("dns", "Servidor IMAP não informado"));
    }
    let tcp = match tcp_connect(host, cfg.incoming.port).await {
        Ok(t) => {
            steps.push(ConnectionStep { step: "dns".into(), ok: true, detail: None });
            steps.push(ConnectionStep { step: "connect".into(), ok: true, detail: Some(format!("{host}:{}", cfg.incoming.port)) });
            t
        }
        Err(e) => {
            let step = if e.code == "dns" { "dns" } else { "connect" };
            if step == "connect" {
                steps.push(ConnectionStep { step: "dns".into(), ok: true, detail: None });
            }
            steps.push(ConnectionStep { step: step.into(), ok: false, detail: Some(e.detail.clone()) });
            return Err(e);
        }
    };
    let stream = match cfg.incoming.security {
        Security::Tls => {
            let s = tls_wrap(host, tcp).await.inspect_err(|e| steps.push(ConnectionStep { step: "tls".into(), ok: false, detail: Some(e.detail.clone()) }))?;
            steps.push(ConnectionStep { step: "tls".into(), ok: true, detail: Some("TLS".into()) });
            s
        }
        Security::Starttls => {
            let mut client = async_imap::Client::new(Stream::Plain(tcp));
            with_timeout("greeting", client.read_response()).await?;
            with_timeout("starttls", client.run_command_and_check_ok("STARTTLS", None))
                .await?
                .map_err(|e| {
                    let err = MailError::new("tls", format!("STARTTLS: {e}"));
                    steps.push(ConnectionStep { step: "tls".into(), ok: false, detail: Some(err.detail.clone()) });
                    err
                })?;
            let Stream::Plain(tcp) = client.into_inner() else { unreachable!() };
            let s = tls_wrap(host, tcp).await.inspect_err(|e| steps.push(ConnectionStep { step: "tls".into(), ok: false, detail: Some(e.detail.clone()) }))?;
            steps.push(ConnectionStep { step: "tls".into(), ok: true, detail: Some("STARTTLS".into()) });
            s
        }
        Security::None => {
            steps.push(ConnectionStep { step: "tls".into(), ok: true, detail: Some("sem criptografia".into()) });
            Stream::Plain(tcp)
        }
    };
    let mut client = async_imap::Client::new(stream);
    if !matches!(cfg.incoming.security, Security::Starttls) {
        match with_timeout("greeting", client.read_response()).await? {
            Some(Ok(_)) => {}
            Some(Err(e)) => return Err(super::net::io_error(&e, "greeting")),
            None => return Err(MailError::new("unknown", "Servidor fechou a conexão")),
        }
    }
    let user = if cfg.username.trim().is_empty() { cfg.email.trim() } else { cfg.username.trim() };
    let result = if let Some(token) = oauth_token.filter(|t| !t.is_empty()) {
        let a = XOAuth2 { user: user.to_string(), token: token.to_string() };
        with_timeout("login", client.authenticate("XOAUTH2", &a)).await?
    } else {
        with_timeout("login", client.login(user, secret)).await?
    };
    match result {
        Ok(s) => {
            steps.push(ConnectionStep { step: "login".into(), ok: true, detail: Some(user.to_string()) });
            Ok(s)
        }
        Err((e, _)) => {
            let msg = match &e {
                async_imap::error::Error::No(m) | async_imap::error::Error::Bad(m) => m.clone(),
                other => other.to_string(),
            };
            let err = match e {
                async_imap::error::Error::No(_) | async_imap::error::Error::Bad(_) => auth_error(host, &msg),
                other => imap_err(other, "login"),
            };
            steps.push(ConnectionStep { step: "login".into(), ok: false, detail: Some(msg) });
            Err(err)
        }
    }
}

/// Identifica a função da pasta pelos atributos SPECIAL-USE e por nomes comuns.
pub fn folder_role(path: &str, attrs: &[NameAttribute]) -> &'static str {
    for a in attrs {
        match a {
            NameAttribute::Sent => return "sent",
            NameAttribute::Drafts => return "drafts",
            NameAttribute::Trash => return "trash",
            NameAttribute::Junk => return "spam",
            NameAttribute::Archive => return "archive",
            NameAttribute::All => return "all",
            NameAttribute::Flagged => return "flagged",
            _ => {}
        }
    }
    if path.eq_ignore_ascii_case("INBOX") {
        return "inbox";
    }
    let leaf = path.rsplit(['/', '.']).next().unwrap_or(path).to_lowercase();
    let n = leaf.as_str();
    match n {
        "sent" | "sent items" | "sent mail" | "sent messages" | "enviados" | "enviadas" | "itens enviados" | "e-mails enviados" | "mensagens enviadas" | "elementos enviados" | "correo enviado" | "enviado" => "sent",
        "drafts" | "draft" | "rascunhos" | "rascunho" | "borradores" | "borrador" => "drafts",
        "trash" | "deleted" | "deleted items" | "deleted messages" | "lixeira" | "lixo" | "itens excluídos" | "itens excluidos" | "papelera" | "elementos eliminados" | "bin" => "trash",
        "spam" | "junk" | "junk e-mail" | "junk email" | "lixo eletrônico" | "lixo eletronico" | "correo no deseado" | "bulk mail" => "spam",
        "archive" | "archives" | "arquivo" | "arquivados" | "arquivo morto" | "archivo" | "archivados" => "archive",
        "all mail" | "todos os e-mails" | "todo el correo" | "todos" => "all",
        "starred" | "com estrela" | "destacados" | "flagged" => "flagged",
        _ => "other",
    }
}

pub async fn list_folders(s: &mut Session, account_id: &str) -> MResult<Vec<Folder>> {
    let names: Vec<_> = with_timeout("list", async { s.list(Some(""), Some("*")).await?.try_collect::<Vec<_>>().await })
        .await?
        .map_err(|e| imap_err(e, "list"))?;
    let mut out = vec![];
    for n in names {
        if n.attributes().iter().any(|a| matches!(a, NameAttribute::NoSelect)) {
            continue;
        }
        let path = n.name().to_string();
        let role = folder_role(&path, n.attributes());
        let delim = n.delimiter().unwrap_or("/");
        let name = if role == "inbox" { "INBOX".to_string() } else { path.rsplit(delim).next().unwrap_or(&path).to_string() };
        out.push(Folder { account_id: account_id.to_string(), path, name, role: role.into(), unread: 0, total: 0 });
    }
    // Garante INBOX.
    if !out.iter().any(|f| f.role == "inbox") {
        out.insert(0, Folder { account_id: account_id.into(), path: "INBOX".into(), name: "INBOX".into(), role: "inbox".into(), unread: 0, total: 0 });
    }
    Ok(out)
}

fn bs_has_attachment(bs: &BodyStructure) -> bool {
    match bs {
        BodyStructure::Multipart { bodies, .. } => bodies.iter().any(bs_has_attachment),
        BodyStructure::Basic { common, .. } | BodyStructure::Text { common, .. } | BodyStructure::Message { common, .. } => {
            let disp_attach = common.disposition.as_ref().map(|d| d.ty.eq_ignore_ascii_case("attachment")).unwrap_or(false);
            let named = common.ty.params.as_ref().map(|ps| ps.iter().any(|(k, _)| k.eq_ignore_ascii_case("name"))).unwrap_or(false);
            let is_text = common.ty.ty.eq_ignore_ascii_case("text");
            disp_attach || (named && !is_text && !common.ty.ty.eq_ignore_ascii_case("image")) || (named && common.ty.ty.eq_ignore_ascii_case("image") && disp_attach)
        }
    }
}

/// Nomes dos arquivos anexados, a partir da BODYSTRUCTURE (sem baixar o conteúdo).
fn bs_names(bs: &BodyStructure, out: &mut Vec<String>) {
    match bs {
        BodyStructure::Multipart { bodies, .. } => bodies.iter().for_each(|b| bs_names(b, out)),
        BodyStructure::Basic { common, .. } | BodyStructure::Text { common, .. } | BodyStructure::Message { common, .. } => {
            let from_disp = common.disposition.as_ref().and_then(|d| d.params.as_ref()).and_then(|ps| ps.iter().find(|(k, _)| k.eq_ignore_ascii_case("filename")).map(|(_, v)| v.to_string()));
            let from_ty = common.ty.params.as_ref().and_then(|ps| ps.iter().find(|(k, _)| k.eq_ignore_ascii_case("name")).map(|(_, v)| v.to_string()));
            let inline_img = common.ty.ty.eq_ignore_ascii_case("image") && !common.disposition.as_ref().map(|d| d.ty.eq_ignore_ascii_case("attachment")).unwrap_or(false);
            if let Some(n) = from_disp.or(from_ty) {
                if !inline_img {
                    let n = decode_word(&n);
                    if !n.trim().is_empty() {
                        out.push(n);
                    }
                }
            }
        }
    }
}

/// Decodifica nomes no formato RFC 2047 (=?utf-8?B?...?=) usando o próprio mail-parser.
fn decode_word(n: &str) -> String {
    if !n.contains("=?") {
        return n.to_string();
    }
    let raw = format!("Subject: {n}\r\n\r\n");
    mail_parser::MessageParser::default().parse(raw.as_bytes()).and_then(|m| m.subject().map(|s| s.to_string())).unwrap_or_else(|| n.to_string())
}

/// Dados extraídos de um FETCH de cabeçalho/trecho.
pub struct Fetched {
    pub uid: u32,
    pub seen: bool,
    pub flagged: bool,
    pub answered: bool,
    pub size: Option<u32>,
    pub internal_date: Option<String>,
    pub partial: Vec<u8>,
    pub bs_attachment: Option<bool>,
    pub attachment_names: Vec<String>,
    /// palavras-chave IMAP do usuário (marcadores de outros clientes, como o Thunderbird)
    pub keywords: Vec<String>,
}

fn to_fetched(f: &Fetch) -> Option<Fetched> {
    let uid = f.uid?;
    let mut seen = false;
    let mut flagged = false;
    let mut answered = false;
    let mut keywords = vec![];
    for fl in f.flags() {
        match fl {
            Flag::Seen => seen = true,
            Flag::Flagged => flagged = true,
            Flag::Answered => answered = true,
            // palavras-chave de sistema começam com $ (ex.: $NotJunk); as do usuário são marcadores
            Flag::Custom(c) if !c.starts_with('$') && !c.starts_with('\\') => keywords.push(c.to_string()),
            _ => {}
        }
    }
    Some(Fetched {
        uid,
        seen,
        flagged,
        answered,
        size: f.size,
        internal_date: f.internal_date().map(|d| d.to_rfc3339()),
        partial: f.body().map(|b| b.to_vec()).unwrap_or_default(),
        bs_attachment: f.bodystructure().map(bs_has_attachment),
        attachment_names: f.bodystructure().map(|b| { let mut v = vec![]; bs_names(b, &mut v); v }).unwrap_or_default(),
        keywords,
    })
}

/// Nome de marcador como palavra-chave IMAP (átomo: sem espaços, parênteses, aspas…).
pub fn keyword_for(name: &str) -> String {
    let fold = |c: char| match c {
        'á' | 'à' | 'â' | 'ã' | 'ä' => 'a',
        'é' | 'è' | 'ê' | 'ë' => 'e',
        'í' | 'ì' | 'î' | 'ï' => 'i',
        'ó' | 'ò' | 'ô' | 'õ' | 'ö' => 'o',
        'ú' | 'ù' | 'û' | 'ü' => 'u',
        'ç' => 'c',
        'ñ' => 'n',
        c => c,
    };
    let k: String = name.trim().to_lowercase().chars().map(fold).map(|c| if c.is_ascii_alphanumeric() || "_-.".contains(c) { c } else { '_' }).collect();
    let k = k.trim_matches('_').to_string();
    let k: String = k.chars().take(60).collect();
    if k.is_empty() || k.starts_with('$') { format!("gcp_{k}") } else { k }
}

fn quote(s: &str) -> String {
    format!("\"{}\"", s.replace('\\', "\\\\").replace('"', "\\\""))
}

/// Aplica/retira marcadores no servidor: no Gmail como marcadores do Gmail (X-GM-LABELS); nos demais como
/// palavras-chave IMAP. Falhas individuais (servidor sem suporte a palavras-chave) são ignoradas.
pub async fn store_labels(s: &mut Session, folder: &str, uids: &[u32], add: &[String], remove: &[String], gmail: bool) -> MResult<()> {
    if uids.is_empty() || (add.is_empty() && remove.is_empty()) {
        return Ok(());
    }
    with_timeout("select", s.select(folder)).await?.map_err(|e| imap_err(e, "select"))?;
    let set = uids.iter().map(|u| u.to_string()).collect::<Vec<_>>().join(",");
    for (sign, names) in [("+", add), ("-", remove)] {
        if names.is_empty() {
            continue;
        }
        let q = if gmail {
            format!("{sign}X-GM-LABELS ({})", names.iter().map(|n| quote(n)).collect::<Vec<_>>().join(" "))
        } else {
            format!("{sign}FLAGS.SILENT ({})", names.iter().map(|n| keyword_for(n)).collect::<Vec<_>>().join(" "))
        };
        with_timeout("store", async { s.uid_store(&set, &q).await?.try_collect::<Vec<_>>().await }).await?.map_err(|e| imap_err(e, "store"))?;
    }
    Ok(())
}

/// Gmail: UIDs (em "Todos os e-mails") com o marcador do Gmail de mesmo nome.
pub async fn gmail_label_uids(s: &mut Session, all_mail: &str, label: &str) -> MResult<Vec<u32>> {
    examine(s, all_mail).await?;
    // sintaxe de busca do Gmail: espaços viram hífen
    let l = label.trim().replace(' ', "-").replace('"', "");
    let found = with_timeout("search", s.uid_search(format!("X-GM-RAW {}", quote(&format!("label:{l}"))))).await?.map_err(|e| imap_err(e, "search"))?;
    let mut v: Vec<u32> = found.into_iter().collect();
    v.sort_unstable();
    Ok(v)
}

const FETCH_ITEMS: &str = "(UID FLAGS INTERNALDATE RFC822.SIZE BODYSTRUCTURE BODY.PEEK[]<0.16384>)";

/// Resultado de um exame de pasta.
pub struct FolderState {
    pub exists: u32,
    pub uid_validity: Option<u32>,
}

pub async fn examine(s: &mut Session, path: &str) -> MResult<FolderState> {
    let mb = with_timeout("examine", s.examine(path)).await?.map_err(|e| imap_err(e, "examine"))?;
    Ok(FolderState { exists: mb.exists, uid_validity: mb.uid_validity })
}

/// Busca as mensagens mais novas que `after_uid` (ou as últimas `limit` se for a primeira vez).
pub async fn fetch_new(s: &mut Session, state: &FolderState, after_uid: u32, limit: u32) -> MResult<Vec<Fetched>> {
    if state.exists == 0 {
        return Ok(vec![]);
    }
    let fetches: Vec<Fetch> = if after_uid == 0 {
        let start = state.exists.saturating_sub(limit.max(1)) + 1;
        let range = format!("{start}:{}", state.exists);
        with_timeout("fetch", async { s.fetch(range, FETCH_ITEMS).await?.try_collect::<Vec<_>>().await }).await?.map_err(|e| imap_err(e, "fetch"))?
    } else {
        let range = format!("{}:*", after_uid + 1);
        with_timeout("fetch", async { s.uid_fetch(range, FETCH_ITEMS).await?.try_collect::<Vec<_>>().await }).await?.map_err(|e| imap_err(e, "fetch"))?
    };
    let mut out: Vec<Fetched> = fetches.iter().filter_map(to_fetched).filter(|f| f.uid > after_uid).collect();
    out.sort_by_key(|f| f.uid);
    if out.len() > limit as usize && after_uid > 0 {
        // Não pule UIDs intermediários em lotes grandes.
        out.truncate(limit as usize);
    }
    Ok(out)
}

pub async fn fetch_uids(s: &mut Session, uids: &[u32]) -> MResult<Vec<Fetched>> {
    if uids.is_empty() {
        return Ok(vec![]);
    }
    let set = uids.iter().map(|u| u.to_string()).collect::<Vec<_>>().join(",");
    let fetches: Vec<Fetch> = with_timeout("fetch", async { s.uid_fetch(set, FETCH_ITEMS).await?.try_collect::<Vec<_>>().await }).await?.map_err(|e| imap_err(e, "fetch"))?;
    Ok(fetches.iter().filter_map(to_fetched).collect())
}

/// Somente a estrutura (para descobrir nomes de anexos de mensagens já baixadas).
pub async fn fetch_structure(s: &mut Session, uids: &[u32]) -> MResult<Vec<(u32, Vec<String>)>> {
    if uids.is_empty() {
        return Ok(vec![]);
    }
    let set = uids.iter().map(|u| u.to_string()).collect::<Vec<_>>().join(",");
    let fetches: Vec<Fetch> = with_timeout("fetch", async { s.uid_fetch(set, "(UID BODYSTRUCTURE)").await?.try_collect::<Vec<_>>().await }).await?.map_err(|e| imap_err(e, "fetch"))?;
    Ok(fetches.iter().filter_map(|f| {
        let uid = f.uid?;
        let mut v = vec![];
        if let Some(b) = f.bodystructure() { bs_names(b, &mut v); }
        Some((uid, v))
    }).collect())
}

/// Flags atuais de um conjunto de UIDs. UIDs ausentes foram removidos do servidor.
pub async fn fetch_flags(s: &mut Session, uids: &[u32]) -> MResult<Vec<(u32, bool, bool, bool)>> {
    Ok(fetch_flags_kw(s, uids).await?.into_iter().map(|(u, a, b, c, _)| (u, a, b, c)).collect())
}

/// Flags e palavras-chave (marcadores) de um conjunto de UIDs.
pub async fn fetch_flags_kw(s: &mut Session, uids: &[u32]) -> MResult<Vec<(u32, bool, bool, bool, Vec<String>)>> {
    if uids.is_empty() {
        return Ok(vec![]);
    }
    let set = uids.iter().map(|u| u.to_string()).collect::<Vec<_>>().join(",");
    let fetches: Vec<Fetch> = with_timeout("flags", async { s.uid_fetch(set, "(UID FLAGS)").await?.try_collect::<Vec<_>>().await }).await?.map_err(|e| imap_err(e, "flags"))?;
    Ok(fetches.iter().filter_map(to_fetched).map(|f| (f.uid, f.seen, f.flagged, f.answered, f.keywords)).collect())
}

pub async fn fetch_full(s: &mut Session, folder: &str, uid: u32) -> MResult<Vec<u8>> {
    examine(s, folder).await?;
    let fetches: Vec<Fetch> = with_timeout("fetch", async { s.uid_fetch(uid.to_string(), "(UID BODY.PEEK[])").await?.try_collect::<Vec<_>>().await })
        .await?
        .map_err(|e| imap_err(e, "fetch"))?;
    fetches.iter().find_map(|f| f.body().map(|b| b.to_vec())).ok_or_else(|| MailError::new("unknown", "Mensagem não encontrada no servidor"))
}

pub async fn mark_answered(s: &mut Session, folder: &str, uid: u32) -> MResult<()> {
    with_timeout("select", s.select(folder)).await?.map_err(|e| imap_err(e, "select"))?;
    with_timeout("store", async { s.uid_store(uid.to_string(), "+FLAGS.SILENT (\\Answered)").await?.try_collect::<Vec<_>>().await })
        .await?.map_err(|e| imap_err(e, "store"))?;
    Ok(())
}

pub async fn store_flags(s: &mut Session, folder: &str, uids: &[u32], seen: Option<bool>, flagged: Option<bool>) -> MResult<()> {
    if uids.is_empty() {
        return Ok(());
    }
    with_timeout("select", s.select(folder)).await?.map_err(|e| imap_err(e, "select"))?;
    let set = uids.iter().map(|u| u.to_string()).collect::<Vec<_>>().join(",");
    for (flag, val) in [("\\Seen", seen), ("\\Flagged", flagged)] {
        if let Some(v) = val {
            let q = format!("{}FLAGS.SILENT ({flag})", if v { "+" } else { "-" });
            with_timeout("store", async { s.uid_store(&set, &q).await?.try_collect::<Vec<_>>().await }).await?.map_err(|e| imap_err(e, "store"))?;
        }
    }
    Ok(())
}

pub async fn move_uids(s: &mut Session, folder: &str, uids: &[u32], target: &str) -> MResult<()> {
    if uids.is_empty() || folder == target {
        return Ok(());
    }
    let caps = with_timeout("capability", s.capabilities()).await?.map_err(|e| imap_err(e, "capability"))?;
    let has_move = caps.has_str("MOVE");
    let has_uidplus = caps.has_str("UIDPLUS");
    with_timeout("select", s.select(folder)).await?.map_err(|e| imap_err(e, "select"))?;
    let set = uids.iter().map(|u| u.to_string()).collect::<Vec<_>>().join(",");
    if has_move {
        with_timeout("move", s.uid_mv(&set, target)).await?.map_err(|e| imap_err(e, "move"))?;
    } else {
        with_timeout("copy", s.uid_copy(&set, target)).await?.map_err(|e| imap_err(e, "copy"))?;
        with_timeout("store", async { s.uid_store(&set, "+FLAGS.SILENT (\\Deleted)").await?.try_collect::<Vec<_>>().await }).await?.map_err(|e| imap_err(e, "store"))?;
        if has_uidplus {
            with_timeout("expunge", async { s.uid_expunge(&set).await?.try_collect::<Vec<_>>().await }).await?.map_err(|e| imap_err(e, "expunge"))?;
        }
        // Sem UIDPLUS não executamos EXPUNGE geral para não apagar outras mensagens marcadas.
    }
    Ok(())
}

pub async fn append(s: &mut Session, folder: &str, raw: &[u8]) -> MResult<()> {
    with_timeout("append", s.append(folder, Some("(\\Seen)"), None, raw)).await?.map_err(|e| imap_err(e, "append"))
}

pub async fn search(s: &mut Session, folder: &str, text: &str, is_gmail: bool) -> MResult<HashSet<u32>> {
    examine(s, folder).await?;
    let q = text.split_whitespace().collect::<Vec<_>>().join(" ").replace(['\\', '"'], "");
    if is_gmail {
        // Gmail X-GM-RAW pesquisa no assunto, corpo, nomes e conteúdo interno dos anexos (PDF, DOCX, etc.)
        if let Ok(Ok(r)) = with_timeout("search", s.uid_search(format!("X-GM-RAW \"{q}\""))).await {
            return Ok(r);
        }
    }
    let terms = |value: &str| value.split_whitespace().map(|term| format!("TEXT \"{term}\"")).collect::<Vec<_>>().join(" ");
    let res = with_timeout("search", s.uid_search(format!("CHARSET UTF-8 {}", terms(&q)))).await?;
    match res {
        Ok(r) => Ok(r),
        Err(_) => {
            // Alguns servidores não aceitam CHARSET; tenta sem.
            let ascii: String = q.chars().filter(|c| c.is_ascii()).collect();
            with_timeout("search", s.uid_search(terms(&ascii))).await?.map_err(|e| imap_err(e, "search"))
        }
    }
}

/// Gmail: UIDs de "Todos os e-mails" que estão arquivados (fora da Caixa de entrada, Enviados, Rascunhos, Spam e Lixeira).
/// Usa a busca do próprio Gmail (X-GM-RAW). Em outros servidores devolve erro e o chamador ignora.
pub async fn gmail_archived_uids(s: &mut Session, all_mail: &str) -> MResult<Vec<u32>> {
    examine(s, all_mail).await?;
    let found = with_timeout("search", s.uid_search("X-GM-RAW \"-in:inbox -in:sent -in:drafts -in:spam -in:trash -in:chats -in:snoozed\"")).await?.map_err(|e| imap_err(e, "search"))?;
    let mut v: Vec<u32> = found.into_iter().collect();
    v.sort_unstable();
    Ok(v)
}

/// Gmail: UIDs (em "Todos os e-mails") das mensagens adiadas agora no Gmail.
pub async fn gmail_snoozed_uids(s: &mut Session, all_mail: &str) -> MResult<Vec<u32>> {
    examine(s, all_mail).await?;
    let found = with_timeout("search", s.uid_search("X-GM-RAW \"in:snoozed\"")).await?.map_err(|e| imap_err(e, "search"))?;
    let mut v: Vec<u32> = found.into_iter().collect();
    v.sort_unstable();
    Ok(v)
}

/// UIDs da pasta menores que `below` (para baixar mensagens mais antigas que as já sincronizadas).
pub async fn uids_below(s: &mut Session, folder: &str, below: u32) -> MResult<Vec<u32>> {
    if below <= 1 {
        return Ok(vec![]);
    }
    examine(s, folder).await?;
    let found = with_timeout("search", s.uid_search(format!("UID 1:{}", below - 1))).await?.map_err(|e| imap_err(e, "search"))?;
    let mut v: Vec<u32> = found.into_iter().filter(|u| *u < below).collect();
    v.sort_unstable();
    Ok(v)
}

pub async fn noop(s: &mut Session) -> bool {
    matches!(tokio::time::timeout(std::time::Duration::from_secs(10), s.noop()).await, Ok(Ok(())))
}

#[cfg(test)]
mod label_tests {
    use super::*;
    #[test]
    fn keywords_are_imap_atoms() {
        assert_eq!(keyword_for("Promoções"), "promocoes");
        assert_eq!(keyword_for("Nota Fiscal (NF-e)"), "nota_fiscal__nf-e");
        assert_eq!(keyword_for("$x"), "x");
        assert_eq!(keyword_for("✓"), "gcp_");
        assert!(keyword_for("Conferido ✓").chars().all(|c| c.is_ascii()));
    }
}
