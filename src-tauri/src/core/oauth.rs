//! Login OAuth 2.0 (código de autorização + PKCE) com redirecionamento para 127.0.0.1 (loopback),
//! armazenamento do refresh token no cofre e renovação automática dos access tokens.
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

use base64::Engine;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

use super::oauth_config as cfg;
use super::secrets::Secrets;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Provider {
    Google,
    Microsoft,
}

impl Provider {
    pub fn parse(s: &str) -> Result<Self, String> {
        match s.to_ascii_lowercase().as_str() {
            "google" | "gmail" => Ok(Provider::Google),
            "microsoft" | "outlook" | "office365" => Ok(Provider::Microsoft),
            _ => Err(format!("Provedor OAuth desconhecido: {s}")),
        }
    }
    pub fn id(&self) -> &'static str {
        match self {
            Provider::Google => "google",
            Provider::Microsoft => "microsoft",
        }
    }
}

/// Para que o token será usado. Na Microsoft, IMAP/SMTP (outlook.office.com) e Graph exigem tokens separados.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Purpose {
    Mail,
    Api,
}

#[derive(Clone, Debug)]
pub struct Endpoints {
    pub auth: String,
    pub token: String,
    pub client_id: String,
    pub client_secret: Option<String>,
}

/// Cliente OAuth informado pelo usuário em Configurações (sobrepõe o embutido no app).
static CUSTOM: std::sync::RwLock<Vec<(Provider, String, Option<String>)>> = std::sync::RwLock::new(Vec::new());

pub fn set_custom_client(p: Provider, client_id: String, secret: Option<String>) {
    let mut c = CUSTOM.write().unwrap();
    c.retain(|(x, _, _)| *x != p);
    if !client_id.trim().is_empty() {
        c.push((p, client_id.trim().to_string(), secret.map(|s| s.trim().to_string()).filter(|s| !s.is_empty())));
    }
}

pub fn custom_client(p: Provider) -> Option<(String, Option<String>)> {
    CUSTOM.read().unwrap().iter().find(|(x, _, _)| *x == p).map(|(_, id, s)| (id.clone(), s.clone()))
}

pub fn endpoints(p: Provider) -> Endpoints {
    let custom = custom_client(p);
    match p {
        Provider::Google => Endpoints {
            auth: "https://accounts.google.com/o/oauth2/v2/auth".into(),
            token: "https://oauth2.googleapis.com/token".into(),
            client_id: custom.as_ref().map(|c| c.0.clone()).unwrap_or_else(|| cfg::GOOGLE_CLIENT_ID.into()),
            client_secret: match &custom {
                Some(c) => c.1.clone(),
                None => Some(cfg::GOOGLE_CLIENT_SECRET.to_string()).filter(|s| !s.is_empty()),
            },
        },
        Provider::Microsoft => Endpoints {
            auth: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize".into(),
            token: "https://login.microsoftonline.com/common/oauth2/v2.0/token".into(),
            client_id: custom.map(|c| c.0).unwrap_or_else(|| cfg::MICROSOFT_CLIENT_ID.into()),
            client_secret: None,
        },
    }
}

pub fn configured(p: Provider) -> bool {
    !endpoints(p).client_id.is_empty()
}

const MS_MAIL: &str = "https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/SMTP.Send";
const MS_GRAPH: &str = "https://graph.microsoft.com/Calendars.ReadWrite https://graph.microsoft.com/Tasks.ReadWrite https://graph.microsoft.com/Contacts.ReadWrite https://graph.microsoft.com/User.Read";

pub fn scopes(p: Provider, purpose: Purpose) -> String {
    match p {
        Provider::Google => {
            let mut s = "openid email profile https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/tasks https://www.googleapis.com/auth/contacts https://www.googleapis.com/auth/drive.file".to_string();
            // Acesso ao e-mail (IMAP/SMTP) só quando a pessoa adiciona a conta Gmail ("Entrar com Google" no e-mail)
            if cfg::GOOGLE_MAIL_SCOPE && purpose == Purpose::Mail {
                s.push_str(" https://mail.google.com/");
            }
            s
        }
        Provider::Microsoft => match purpose {
            Purpose::Mail => format!("offline_access openid email profile {MS_MAIL}"),
            Purpose::Api => format!("offline_access openid email profile {MS_GRAPH}"),
        },
    }
}

pub fn google_mail_enabled() -> bool {
    cfg::GOOGLE_MAIL_SCOPE
}

// ---------------- PKCE e estado ----------------
pub fn b64url(data: &[u8]) -> String {
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(data)
}

pub fn random_token(bytes: usize) -> String {
    let mut b = vec![0u8; bytes];
    rand::thread_rng().fill_bytes(&mut b);
    b64url(&b)
}

/// (verifier, challenge S256)
pub fn pkce() -> (String, String) {
    let verifier = random_token(48);
    let challenge = b64url(&Sha256::digest(verifier.as_bytes()));
    (verifier, challenge)
}

fn enc(s: &str) -> String {
    let mut out = String::new();
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => out.push(b as char),
            _ => out.push_str(&format!("%{b:02X}")),
        }
    }
    out
}

fn dec(s: &str) -> String {
    let bytes = s.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'+' => out.push(b' '),
            b'%' if i + 3 <= bytes.len() => {
                if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                    out.push(v);
                    i += 2;
                } else {
                    out.push(b'%');
                }
            }
            c => out.push(c),
        }
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

pub fn parse_query(q: &str) -> HashMap<String, String> {
    q.split('&').filter(|p| !p.is_empty()).filter_map(|p| {
        let (k, v) = p.split_once('=').unwrap_or((p, ""));
        Some((dec(k), dec(v)))
    }).collect()
}

pub fn auth_url(ep: &Endpoints, p: Provider, redirect: &str, scope: &str, state: &str, challenge: &str, login_hint: Option<&str>) -> String {
    let mut u = format!(
        "{}?client_id={}&response_type=code&redirect_uri={}&scope={}&state={}&code_challenge={}&code_challenge_method=S256",
        ep.auth, enc(&ep.client_id), enc(redirect), enc(scope), enc(state), enc(challenge)
    );
    match p {
        Provider::Google => u.push_str("&access_type=offline&prompt=consent&include_granted_scopes=true"),
        Provider::Microsoft => u.push_str("&prompt=select_account&response_mode=query"),
    }
    if let Some(h) = login_hint {
        u.push_str(&format!("&login_hint={}", enc(h)));
    }
    u
}

/// Lê a primeira requisição HTTP recebida no loopback e devolve os parâmetros da URL.
pub async fn await_redirect(listener: TcpListener, expected_state: &str, timeout: Duration) -> Result<String, String> {
    let deadline = Instant::now() + timeout;
    loop {
        let remaining = deadline.checked_duration_since(Instant::now()).ok_or("Tempo esgotado aguardando o login no navegador.")?;
        let (mut sock, _) = tokio::time::timeout(remaining, listener.accept()).await.map_err(|_| "Tempo esgotado aguardando o login no navegador.".to_string())?.map_err(|e| e.to_string())?;
        let mut buf = vec![0u8; 8192];
        let n = tokio::time::timeout(Duration::from_secs(10), sock.read(&mut buf)).await.map_err(|_| "timeout".to_string())?.map_err(|e| e.to_string())?;
        let req = String::from_utf8_lossy(&buf[..n]).to_string();
        let path = req.lines().next().and_then(|l| l.split_whitespace().nth(1)).unwrap_or("/").to_string();
        let query = path.split_once('?').map(|(_, q)| q).unwrap_or("");
        let params = parse_query(query);
        if params.is_empty() {
            // favicon ou outra requisição do navegador: ignora
            let _ = sock.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").await;
            continue;
        }
        let (ok, html) = if let Some(err) = params.get("error") {
            (Err(format!("O login foi cancelado ou negado ({err}).")), page(false, params.get("error_description").map(|s| s.as_str()).unwrap_or(err)))
        } else if params.get("state").map(|s| s.as_str()) != Some(expected_state) {
            (Err("Resposta de login inválida (state).".to_string()), page(false, "Estado inválido"))
        } else if let Some(code) = params.get("code") {
            (Ok(code.clone()), page(true, ""))
        } else {
            (Err("Resposta de login sem código.".to_string()), page(false, "Sem código"))
        };
        let resp = format!("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", html.len(), html);
        let _ = sock.write_all(resp.as_bytes()).await;
        let _ = sock.shutdown().await;
        return ok;
    }
}

fn page(ok: bool, detail: &str) -> String {
    let (title, msg, color) = if ok {
        ("Pronto! Você já pode voltar ao GCP-Mail", "A conta foi conectada com segurança. Pode fechar esta aba.", "#16a34a")
    } else {
        ("Não foi possível concluir o login", "Volte ao GCP-Mail e tente novamente.", "#dc2626")
    };
    let detail = detail.replace('<', "&lt;");
    format!(r#"<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GCP-Mail</title>
<style>body{{margin:0;min-height:100vh;display:grid;place-items:center;background:#f6f4fe;font:16px/1.5 Inter,system-ui,sans-serif;color:#1d1838}}
.c{{background:#fff;border-radius:22px;padding:40px 36px;max-width:440px;text-align:center;box-shadow:0 12px 40px rgba(40,20,120,.12)}}
.i{{width:64px;height:64px;border-radius:20px;margin:0 auto 16px;display:grid;place-items:center;background:{color};color:#fff;font-size:34px}}
h1{{font-size:20px;margin:0 0 8px}}p{{margin:0;color:#625c7f}}small{{display:block;margin-top:14px;color:#8a85a3}}</style></head>
<body><div class="c"><div class="i">{icon}</div><h1>{title}</h1><p>{msg}</p><small>{detail}</small><small>GCP-Mail · Gestão Cultural Pro</small></div></body></html>"#,
        icon = if ok { "✓" } else { "!" })
}

#[derive(Debug, Clone, Deserialize)]
pub struct TokenResponse {
    pub access_token: String,
    #[serde(default)]
    pub refresh_token: Option<String>,
    #[serde(default)]
    pub expires_in: Option<u64>,
    #[serde(default)]
    pub id_token: Option<String>,
}

pub async fn post_token(token_url: &str, form: &[(&str, String)]) -> Result<TokenResponse, String> {
    let client = reqwest::Client::builder().timeout(Duration::from_secs(20)).use_rustls_tls().build().map_err(|e| e.to_string())?;
    let resp = client.post(token_url).form(form).send().await.map_err(|e| e.to_string())?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if !status.is_success() {
        let v: serde_json::Value = serde_json::from_str(&text).unwrap_or_default();
        let code = v.get("error").and_then(|x| x.as_str()).unwrap_or("erro");
        let desc = v.get("error_description").and_then(|x| x.as_str()).unwrap_or("");
        return Err(format!("{code}: {desc}").trim_end_matches(": ").to_string());
    }
    serde_json::from_str(&text).map_err(|e| format!("Resposta de token inválida: {e}"))
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Identity {
    pub provider: Provider,
    pub email: String,
    #[serde(default)]
    pub name: String,
}

/// Lê e-mail/nome do id_token (recebido diretamente do endpoint de token por TLS).
pub fn identity_from_id_token(p: Provider, id_token: &str) -> Option<Identity> {
    let payload = id_token.split('.').nth(1)?;
    let bytes = base64::engine::general_purpose::URL_SAFE_NO_PAD.decode(payload.trim_end_matches('=')).ok()?;
    let v: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    let email = v.get("email").or_else(|| v.get("preferred_username")).or_else(|| v.get("upn")).and_then(|x| x.as_str())?.to_lowercase();
    let name = v.get("name").and_then(|x| x.as_str()).unwrap_or("").to_string();
    Some(Identity { provider: p, email, name })
}

// ---------------- cofre e cache ----------------
pub(super) fn refresh_key(p: Provider, email: &str) -> String {
    format!("oauth:{}:{}", p.id(), email.to_lowercase())
}
pub(super) const INDEX_KEY: &str = "oauth:index";

static CACHE: Mutex<Option<HashMap<String, (String, Instant)>>> = Mutex::new(None);

fn cache_get(k: &str) -> Option<String> {
    let g = CACHE.lock().unwrap();
    g.as_ref()?.get(k).filter(|(_, exp)| *exp > Instant::now() + Duration::from_secs(60)).map(|(t, _)| t.clone())
}
fn cache_put(k: &str, token: &str, expires_in: Option<u64>) {
    let mut g = CACHE.lock().unwrap();
    g.get_or_insert_with(HashMap::new).insert(k.to_string(), (token.to_string(), Instant::now() + Duration::from_secs(expires_in.unwrap_or(3600))));
}
fn cache_drop(prefix: &str) {
    if let Some(m) = CACHE.lock().unwrap().as_mut() {
        m.retain(|k, _| !k.starts_with(prefix));
    }
}

pub fn identities(secrets: &Secrets) -> Vec<Identity> {
    secrets.get(INDEX_KEY).and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

fn save_identity(secrets: &Secrets, id: &Identity) -> Result<(), String> {
    let mut list = identities(secrets);
    list.retain(|x| !(x.provider == id.provider && x.email == id.email));
    list.push(id.clone());
    secrets.set(INDEX_KEY, &serde_json::to_string(&list).unwrap_or_default())
}

pub fn sign_out(secrets: &Secrets, p: Provider, email: &str) -> Result<(), String> {
    let mut list = identities(secrets);
    list.retain(|x| !(x.provider == p && x.email.eq_ignore_ascii_case(email)));
    secrets.set(INDEX_KEY, &serde_json::to_string(&list).unwrap_or_default())?;
    cache_drop(&refresh_key(p, email));
    let _ = secrets.delete(&refresh_key(p, email));
    Ok(())
}

/// Identidade no formato gravado como "senha" de contas OAuth: `google:email` / `microsoft:email`.
pub fn identity_ref(p: Provider, email: &str) -> String {
    format!("{}:{}", p.id(), email.to_lowercase())
}

pub fn parse_identity_ref(s: &str) -> Option<(Provider, String)> {
    let (p, e) = s.split_once(':')?;
    let p = Provider::parse(p).ok()?;
    e.contains('@').then(|| (p, e.to_lowercase()))
}

/// Fluxo completo de login. `open` abre a URL no navegador do sistema.
pub async fn sign_in(secrets: &Secrets, p: Provider, purpose: Purpose, login_hint: Option<&str>, open: impl Fn(&str) -> Result<(), String>) -> Result<Identity, String> {
    let ep = endpoints(p);
    if ep.client_id.is_empty() {
        return Err("oauth-not-configured".into());
    }
    let listener = TcpListener::bind("127.0.0.1:0").await.map_err(|e| e.to_string())?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    let redirect = match p {
        Provider::Google => format!("http://127.0.0.1:{port}/"),
        Provider::Microsoft => format!("http://localhost:{port}/"),
    };
    let (verifier, challenge) = pkce();
    let state = random_token(24);
    let scope = scopes(p, purpose);
    let url = auth_url(&ep, p, &redirect, &scope, &state, &challenge, login_hint);
    open(&url)?;
    let code = await_redirect(listener, &state, Duration::from_secs(300)).await?;
    let mut form = vec![
        ("grant_type", "authorization_code".to_string()),
        ("code", code),
        ("redirect_uri", redirect),
        ("client_id", ep.client_id.clone()),
        ("code_verifier", verifier),
    ];
    if let Some(s) = &ep.client_secret {
        form.push(("client_secret", s.clone()));
    }
    let tok = post_token(&ep.token, &form).await?;
    let id = tok.id_token.as_deref().and_then(|t| identity_from_id_token(p, t)).ok_or("O provedor não informou o e-mail da conta.")?;
    let refresh = tok.refresh_token.clone().ok_or("O provedor não enviou o token de renovação (refresh token).")?;
    secrets.set(&refresh_key(p, &id.email), &refresh)?;
    let pk = if p == Provider::Microsoft && purpose == Purpose::Mail { "mail" } else { "api" };
    cache_put(&format!("{}#{pk}", refresh_key(p, &id.email)), &tok.access_token, tok.expires_in);
    save_identity(secrets, &id)?;
    Ok(id)
}

/// Access token válido (renova pelo refresh token quando faltar menos de 1 minuto).
pub async fn access_token(secrets: &Secrets, p: Provider, email: &str, purpose: Purpose) -> Result<String, String> {
    access_token_with(secrets, &endpoints(p), p, email, purpose).await
}

pub async fn access_token_with(secrets: &Secrets, ep: &Endpoints, p: Provider, email: &str, purpose: Purpose) -> Result<String, String> {
    let rk = refresh_key(p, email);
    let pk = if p == Provider::Microsoft && purpose == Purpose::Mail { "mail" } else { "api" };
    let ck = format!("{rk}#{pk}");
    if let Some(t) = cache_get(&ck) {
        return Ok(t);
    }
    let refresh = secrets.get(&rk).ok_or("oauth-required")?;
    let mut form = vec![("grant_type", "refresh_token".to_string()), ("refresh_token", refresh), ("client_id", ep.client_id.clone())];
    if let Some(s) = &ep.client_secret {
        form.push(("client_secret", s.clone()));
    }
    if p == Provider::Microsoft {
        form.push(("scope", scopes(p, purpose)));
    }
    let tok = post_token(&ep.token, &form).await.map_err(|e| if e.starts_with("invalid_grant") { "oauth-required".to_string() } else { e })?;
    if let Some(r) = &tok.refresh_token {
        secrets.set(&rk, r)?;
    }
    cache_put(&ck, &tok.access_token, tok.expires_in);
    if let Some(id) = &tok.id_token {
        cache_put(&format!("{rk}#id"), id, tok.expires_in);
    }
    Ok(tok.access_token)
}

/// ID token do Google (prova o e-mail da conta para o servidor do GCP-Mail; não dá acesso a nada da conta).
/// Vem junto da renovação do token de acesso (escopo openid).
pub async fn id_token(secrets: &Secrets, email: &str) -> Result<String, String> {
    let p = Provider::Google;
    let rk = refresh_key(p, email);
    let ik = format!("{rk}#id");
    if let Some(t) = cache_get(&ik) {
        return Ok(t);
    }
    // força a renovação para receber um ID token novo
    cache_drop(&format!("{rk}#api"));
    access_token(secrets, p, email, Purpose::Api).await?;
    cache_get(&ik).ok_or_else(|| "O Google não enviou o ID token".to_string())
}

/// Hosts que podem receber o token (evita vazar credenciais para endereços arbitrários).
pub fn api_host_allowed(p: Provider, url: &str) -> bool {
    let u = url.to_ascii_lowercase();
    let host = u.strip_prefix("https://").and_then(|r| r.split('/').next()).unwrap_or("");
    match p {
        Provider::Google => matches!(host, "www.googleapis.com" | "tasks.googleapis.com" | "people.googleapis.com" | "openidconnect.googleapis.com"),
        Provider::Microsoft => host == "graph.microsoft.com",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pkce_is_s256_of_verifier() {
        let (v, c) = pkce();
        assert!(v.len() >= 43 && v.len() <= 128);
        assert_eq!(c, b64url(&Sha256::digest(v.as_bytes())));
        assert!(!c.contains('=') && !c.contains('+') && !c.contains('/'));
        let (v2, _) = pkce();
        assert_ne!(v, v2);
    }

    #[test]
    fn auth_url_contains_pkce_and_state() {
        let ep = Endpoints { auth: "https://a.example/auth".into(), token: "https://a.example/token".into(), client_id: "cid 1".into(), client_secret: None };
        let u = auth_url(&ep, Provider::Google, "http://127.0.0.1:5555/", "openid email", "st", "ch", Some("x@y.com"));
        assert!(u.contains("client_id=cid%201"));
        assert!(u.contains("redirect_uri=http%3A%2F%2F127.0.0.1%3A5555%2F"));
        assert!(u.contains("code_challenge=ch&code_challenge_method=S256"));
        assert!(u.contains("state=st"));
        assert!(u.contains("access_type=offline"));
        assert!(u.contains("login_hint=x%40y.com"));
    }

    #[test]
    fn query_and_identity_parsing() {
        let q = parse_query("code=4%2F0Ab&state=a%2Bb&scope=email+profile");
        assert_eq!(q["code"], "4/0Ab");
        assert_eq!(q["state"], "a+b");
        assert_eq!(q["scope"], "email profile");
        let payload = b64url(br#"{"email":"Bruno@Example.com","name":"Bruno"}"#);
        let id = identity_from_id_token(Provider::Google, &format!("h.{payload}.s")).unwrap();
        assert_eq!(id.email, "bruno@example.com");
        assert_eq!(parse_identity_ref("microsoft:a@b.com"), Some((Provider::Microsoft, "a@b.com".into())));
        assert_eq!(parse_identity_ref("senha-normal"), None);
        assert!(api_host_allowed(Provider::Google, "https://www.googleapis.com/calendar/v3/x"));
        assert!(!api_host_allowed(Provider::Google, "https://evil.com/www.googleapis.com"));
        assert!(api_host_allowed(Provider::Microsoft, "https://graph.microsoft.com/v1.0/me"));
    }

    #[tokio::test]
    async fn redirect_rejects_wrong_state_and_accepts_code() {
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = l.local_addr().unwrap().port();
        let h = tokio::spawn(async move { await_redirect(l, "good", Duration::from_secs(5)).await });
        let mut s = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        s.write_all(b"GET /?code=abc&state=bad HTTP/1.1\r\nHost: x\r\n\r\n").await.unwrap();
        let mut out = String::new();
        let _ = s.read_to_string(&mut out).await;
        assert!(out.contains("Não foi possível"));
        assert!(h.await.unwrap().is_err());

        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = l.local_addr().unwrap().port();
        let h = tokio::spawn(async move { await_redirect(l, "good", Duration::from_secs(5)).await });
        let mut s = tokio::net::TcpStream::connect(("127.0.0.1", port)).await.unwrap();
        s.write_all(b"GET /?code=abc&state=good HTTP/1.1\r\nHost: x\r\n\r\n").await.unwrap();
        let mut out = String::new();
        let _ = s.read_to_string(&mut out).await;
        assert!(out.contains("Pronto!"));
        assert_eq!(h.await.unwrap().unwrap(), "abc");
    }

    /// Servidor de token falso: responde a refresh_token e registra o formulário recebido.
    async fn mock_token_server(responses: Vec<(u16, String)>) -> (String, tokio::task::JoinHandle<Vec<String>>) {
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://127.0.0.1:{}/token", l.local_addr().unwrap().port());
        let h = tokio::spawn(async move {
            let mut bodies = vec![];
            for (status, body) in responses {
                let (mut s, _) = l.accept().await.unwrap();
                let mut buf = vec![0u8; 16384];
                let mut req = String::new();
                loop {
                    let n = s.read(&mut buf).await.unwrap();
                    req.push_str(&String::from_utf8_lossy(&buf[..n]));
                    if let Some((head, rest)) = req.split_once("\r\n\r\n") {
                        let len = head.lines().find_map(|l| l.to_ascii_lowercase().strip_prefix("content-length:").map(|v| v.trim().parse::<usize>().unwrap_or(0))).unwrap_or(0);
                        if rest.len() >= len { break; }
                    }
                    if n == 0 { break; }
                }
                bodies.push(req.split_once("\r\n\r\n").map(|x| x.1.to_string()).unwrap_or_default());
                let resp = format!("HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len());
                s.write_all(resp.as_bytes()).await.unwrap();
            }
            bodies
        });
        (url, h)
    }

    #[tokio::test]
    async fn refresh_uses_cache_and_rotates_refresh_token() {
        let secrets = Secrets::memory();
        secrets.set("oauth:microsoft:ana@x.com", "r1").unwrap();
        let (url, h) = mock_token_server(vec![
            (200, r#"{"access_token":"A1","expires_in":3600,"refresh_token":"r2"}"#.into()),
            (200, r#"{"access_token":"G1","expires_in":3600}"#.into()),
        ]).await;
        let ep = Endpoints { auth: String::new(), token: url, client_id: "cid".into(), client_secret: None };
        let t1 = access_token_with(&secrets, &ep, Provider::Microsoft, "ana@x.com", Purpose::Mail).await.unwrap();
        assert_eq!(t1, "A1");
        // segunda chamada vem do cache, sem rede
        assert_eq!(access_token_with(&secrets, &ep, Provider::Microsoft, "ana@x.com", Purpose::Mail).await.unwrap(), "A1");
        assert_eq!(secrets.get("oauth:microsoft:ana@x.com").as_deref(), Some("r2"));
        // token do Graph é separado
        assert_eq!(access_token_with(&secrets, &ep, Provider::Microsoft, "ana@x.com", Purpose::Api).await.unwrap(), "G1");
        let bodies = h.await.unwrap();
        assert!(bodies[0].contains("grant_type=refresh_token") && bodies[0].contains("refresh_token=r1"));
        assert!(bodies[0].contains("IMAP.AccessAsUser.All"));
        assert!(bodies[1].contains("refresh_token=r2") && bodies[1].contains("Calendars.ReadWrite"));
    }

    #[tokio::test]
    async fn invalid_grant_maps_to_oauth_required() {
        let secrets = Secrets::memory();
        secrets.set("oauth:google:bia@x.com", "old").unwrap();
        let (url, _h) = mock_token_server(vec![(400, r#"{"error":"invalid_grant","error_description":"expired"}"#.into())]).await;
        let ep = Endpoints { auth: String::new(), token: url, client_id: "cid".into(), client_secret: Some("sec".into()) };
        let e = access_token_with(&secrets, &ep, Provider::Google, "bia@x.com", Purpose::Api).await.unwrap_err();
        assert_eq!(e, "oauth-required");
        let none = access_token_with(&secrets, &ep, Provider::Google, "nobody@x.com", Purpose::Api).await.unwrap_err();
        assert_eq!(none, "oauth-required");
    }
}
