//! Comandos expostos à interface (nomes iguais aos de src/lib/api.ts).
use base64::Engine;
use serde_json::Value;
use tauri::{AppHandle, Manager, State};

use crate::core::types::*;
use crate::core::{ai, backup, http, providers};
use crate::AppState;

type R<T> = Result<T, String>;

#[tauri::command]
pub fn app_info(app: AppHandle, state: State<'_, AppState>) -> AppInfo {
    let platform = if cfg!(target_os = "android") {
        "android".to_string()
    } else if cfg!(target_os = "ios") {
        "ios".to_string()
    } else {
        std::env::consts::OS.to_string()
    };
    AppInfo {
        version: app.package_info().version.to_string(),
        platform,
        data_dir: app.path().app_data_dir().ok().map(|p| p.to_string_lossy().to_string()),
        secret_backend: Some(state.core.secrets.backend().name().to_string()),
    }
}

#[tauri::command]
pub fn providers_list() -> Vec<ProviderPreset> {
    providers::presets()
}

#[tauri::command]
pub async fn provider_autoconfig(email: String) -> R<Option<AccountConfig>> {
    Ok(providers::autoconfig(email.trim()).await)
}

#[tauri::command]
pub async fn account_test(state: State<'_, AppState>, config: AccountConfig, password: String) -> R<ConnectionReport> {
    Ok(state.core.test_account(&config, &password).await)
}

#[tauri::command]
pub async fn account_add(state: State<'_, AppState>, config: AccountConfig, password: String) -> R<Account> {
    state.core.add_account(config, &password)
}

#[tauri::command]
pub async fn account_update(state: State<'_, AppState>, account: Account, password: Option<String>) -> R<Account> {
    state.core.update_account(account, password).await
}

#[tauri::command]
pub async fn account_remove(state: State<'_, AppState>, id: String) -> R<()> {
    state.core.remove_account(&id).await
}

#[tauri::command]
pub fn accounts_list(state: State<'_, AppState>) -> R<Vec<Account>> {
    state.core.db.accounts()
}

#[tauri::command]
pub async fn sync_account(state: State<'_, AppState>, account_id: String, folder: Option<String>, limit: Option<u32>) -> R<SyncReport> {
    Ok(state.core.sync_account(&account_id, folder, limit.unwrap_or(200)).await)
}

#[tauri::command]
pub fn folders_list(state: State<'_, AppState>, account_id: String) -> R<Vec<Folder>> {
    state.core.db.folders(&account_id)
}

#[tauri::command]
pub fn messages_query(state: State<'_, AppState>, q: MessageQuery) -> R<Vec<MessageSummary>> {
    state.core.db.query(&q)
}

#[tauri::command]
pub fn messages_count(state: State<'_, AppState>, q: MessageQuery) -> R<u32> {
    state.core.db.count(&q)
}

#[tauri::command]
pub async fn message_get(state: State<'_, AppState>, id: String) -> R<MessageFull> {
    state.core.get_message(&id).await
}

#[tauri::command]
pub async fn message_set_flags(app: AppHandle, state: State<'_, AppState>, ids: Vec<String>, seen: Option<bool>, flagged: Option<bool>) -> R<()> {
    // Resposta imediata: grava localmente e conversa com o servidor em segundo plano.
    state.core.db.update_flags_local(&ids, seen, flagged)?;
    let core = state.core.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = core.push_flags_server(&ids, seen, flagged).await {
            use tauri::Emitter;
            let _ = app.emit("server-warning", e);
        }
    });
    Ok(())
}

#[tauri::command]
pub async fn message_move(state: State<'_, AppState>, ids: Vec<String>, target: String) -> R<()> {
    state.core.move_messages(&ids, &target).await
}

#[tauri::command]
pub fn message_update_local(state: State<'_, AppState>, ids: Vec<String>, patch: LocalPatch) -> R<()> {
    state.core.db.update_local(&ids, &patch)
}

#[tauri::command]
pub async fn server_search(state: State<'_, AppState>, account_id: String, text: String) -> R<u32> {
    state.core.server_search(&account_id, &text).await
}

#[tauri::command]
pub async fn send_mail(state: State<'_, AppState>, mail: OutgoingMail) -> R<SendResult> {
    Ok(state.core.send(&mail).await)
}

#[tauri::command]
pub async fn attachment_save(state: State<'_, AppState>, message_id: String, index: u32, path: String) -> R<()> {
    let (data, _) = state.core.attachment(&message_id, index).await?;
    std::fs::write(&path, data).map_err(|e| format!("Não foi possível salvar: {e}"))
}

#[tauri::command]
pub async fn attachment_data(state: State<'_, AppState>, message_id: String, index: u32) -> R<String> {
    let (data, _) = state.core.attachment(&message_id, index).await?;
    Ok(base64::engine::general_purpose::STANDARD.encode(data))
}

#[tauri::command]
pub fn store_list(state: State<'_, AppState>, collection: String) -> R<Vec<Value>> {
    state.core.db.doc_list(&collection)
}

#[tauri::command]
pub fn store_get(state: State<'_, AppState>, collection: String, id: String) -> R<Option<Value>> {
    state.core.db.doc_get(&collection, &id)
}

#[tauri::command]
pub fn store_put(state: State<'_, AppState>, collection: String, doc: Value) -> R<Value> {
    state.core.db.doc_put(&collection, &doc)
}

#[tauri::command]
pub fn store_delete(state: State<'_, AppState>, collection: String, id: String) -> R<()> {
    state.core.db.doc_delete(&collection, &id)
}

#[tauri::command]
pub fn secret_set(state: State<'_, AppState>, key: String, value: String) -> R<()> {
    state.core.secrets.set(&key, &value)
}

#[tauri::command]
pub fn secret_has(state: State<'_, AppState>, key: String) -> R<bool> {
    Ok(state.core.secrets.get(&key).map(|v| !v.is_empty()).unwrap_or(false))
}

#[tauri::command]
pub fn secret_delete(state: State<'_, AppState>, key: String) -> R<()> {
    state.core.secrets.delete(&key)
}

#[tauri::command]
pub async fn ai_chat(state: State<'_, AppState>, profile: AiProfile, messages: Vec<ChatMessage>) -> R<String> {
    let key = state.core.secrets.get(&format!("ai:{}", profile.id));
    ai::chat(&profile, key, &messages).await
}

#[tauri::command]
pub async fn ai_test(state: State<'_, AppState>, profile: AiProfile) -> R<String> {
    let key = state.core.secrets.get(&format!("ai:{}", profile.id));
    let msgs = vec![
        ChatMessage { role: "system".into(), content: "Responda apenas com: OK".into() },
        ChatMessage { role: "user".into(), content: "Teste de conexão do GCP-Mail.".into() },
    ];
    let r = ai::chat(&profile, key, &msgs).await?;
    Ok(if r.trim().is_empty() { "OK".into() } else { r })
}

#[tauri::command]
pub async fn http_get_text(url: String) -> R<String> {
    http::get_text(&url).await
}

#[derive(serde::Serialize)]
pub struct HttpResponse {
    pub status: u16,
    pub body: String,
}

/// Requisição HTTP com método, cabeçalhos e corpo (HTTPS; http só para localhost).
#[tauri::command]
pub async fn http_request(state: State<'_, AppState>, method: String, url: String, headers: Option<std::collections::HashMap<String, String>>, body: Option<String>) -> R<HttpResponse> {
    // O segredo do rastreamento nunca passa pela interface: o marcador é trocado aqui pelo valor do cofre.
    const MARK: &str = "{{secret:tracking}}";
    let mut headers = headers.unwrap_or_default();
    if headers.values().any(|v| v.contains(MARK)) {
        let secret = state.core.secrets.get("tracking:secret").ok_or("Segredo do rastreamento ausente")?;
        for v in headers.values_mut() {
            *v = v.replace(MARK, &secret);
        }
    }
    let (status, body) = http::request(&method, &url, &headers, body).await?;
    Ok(HttpResponse { status, body })
}

#[tauri::command]
pub fn backup_export(state: State<'_, AppState>, path: String, password: Option<String>) -> R<()> {
    backup::export(&state.core.db, &state.core.secrets, &path, password.as_deref().filter(|p| !p.is_empty()))
}

#[tauri::command]
pub fn backup_import(state: State<'_, AppState>, path: String, password: Option<String>) -> R<()> {
    backup::import(&state.core.db, &state.core.secrets, &path, password.as_deref().filter(|p| !p.is_empty()))
}

#[tauri::command]
pub fn lock_set(state: State<'_, AppState>, password: Option<String>) -> R<()> {
    match password.filter(|p| !p.is_empty()) {
        Some(p) => state.core.db.meta_set("lock_hash", Some(&crate::core::hash_password(&p)?)),
        None => state.core.db.meta_set("lock_hash", None),
    }
}

#[tauri::command]
pub fn lock_enabled(state: State<'_, AppState>) -> bool {
    state.core.db.meta_get("lock_hash").is_some()
}

#[tauri::command]
pub fn lock_verify(state: State<'_, AppState>, password: String) -> bool {
    match state.core.db.meta_get("lock_hash") {
        Some(h) => crate::core::verify_password(&password, &h),
        None => true,
    }
}

#[tauri::command]
pub fn open_url(app: AppHandle, url: String) -> R<()> {
    let u = url.trim().to_lowercase();
    if !(u.starts_with("https://") || u.starts_with("http://") || u.starts_with("mailto:")) {
        return Err("Endereço não permitido".into());
    }
    use tauri_plugin_opener::OpenerExt;
    app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
}

/// Grava um arquivo de texto escolhido pelo usuário em um diálogo de salvar (exportações CSV, vCard, ICS, HTML).
#[tauri::command]
pub async fn file_write_text(path: String, contents: String) -> R<()> {
    let p = std::path::PathBuf::from(&path);
    if !p.is_absolute() {
        return Err("Caminho inválido".into());
    }
    if contents.len() > 50 * 1024 * 1024 {
        return Err("Arquivo grande demais".into());
    }
    tokio::fs::write(&p, contents).await.map_err(|e| e.to_string())
}

/// Lê um arquivo de texto escolhido pelo usuário em um diálogo de abrir (importações).
#[tauri::command]
pub async fn file_read_text(path: String) -> R<String> {
    let p = std::path::PathBuf::from(&path);
    if !p.is_absolute() {
        return Err("Caminho inválido".into());
    }
    let meta = tokio::fs::metadata(&p).await.map_err(|e| e.to_string())?;
    if meta.len() > 20 * 1024 * 1024 {
        return Err("Arquivo grande demais".into());
    }
    let bytes = tokio::fs::read(&p).await.map_err(|e| e.to_string())?;
    Ok(String::from_utf8_lossy(&bytes).into_owned())
}

// ---------------- OAuth (Google / Microsoft) e APIs remotas ----------------
use crate::core::oauth;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OAuthStatus {
    pub google_configured: bool,
    pub microsoft_configured: bool,
    pub google_mail: bool,
    pub identities: Vec<oauth::Identity>,
}

#[tauri::command]
pub fn oauth_status(state: State<'_, AppState>) -> OAuthStatus {
    OAuthStatus {
        google_configured: oauth::configured(oauth::Provider::Google),
        microsoft_configured: oauth::configured(oauth::Provider::Microsoft),
        google_mail: oauth::google_mail_enabled(),
        identities: oauth::identities(&state.core.secrets),
    }
}

/// Abre o navegador do sistema, aguarda o login e guarda o refresh token. `purpose`: "mail" ou "api".
#[tauri::command]
pub async fn oauth_sign_in(app: AppHandle, state: State<'_, AppState>, provider: String, purpose: Option<String>, login_hint: Option<String>) -> R<oauth::Identity> {
    let p = oauth::Provider::parse(&provider)?;
    let purpose = if purpose.as_deref() == Some("mail") { oauth::Purpose::Mail } else { oauth::Purpose::Api };
    let secrets = state.core.secrets.clone();
    let id = oauth::sign_in(&secrets, p, purpose, login_hint.as_deref(), |url| {
        use tauri_plugin_opener::OpenerExt;
        app.opener().open_url(url, None::<&str>).map_err(|e| e.to_string())
    })
    .await?;
    // Na Microsoft, garante também o token do Graph (agenda/tarefas/contatos) a partir do mesmo login.
    if p == oauth::Provider::Microsoft {
        let _ = oauth::access_token(&secrets, p, &id.email, if purpose == oauth::Purpose::Mail { oauth::Purpose::Api } else { oauth::Purpose::Mail }).await;
    }
    Ok(id)
}

#[tauri::command]
pub fn oauth_sign_out(state: State<'_, AppState>, provider: String, email: String) -> R<()> {
    oauth::sign_out(&state.core.secrets, oauth::Provider::parse(&provider)?, &email)
}

#[derive(serde::Serialize)]
pub struct FetchResult {
    pub status: u16,
    pub body: String,
}

/// Chamada autenticada às APIs do Google (Agenda, Tarefas, Contatos) e Microsoft Graph.
/// O token nunca chega à interface e só é enviado aos hosts oficiais.
#[tauri::command]
pub async fn oauth_fetch(state: State<'_, AppState>, provider: String, email: String, method: String, url: String, body: Option<String>) -> R<FetchResult> {
    let p = oauth::Provider::parse(&provider)?;
    if !oauth::api_host_allowed(p, &url) {
        return Err("Endereço de API não permitido".into());
    }
    let token = oauth::access_token(&state.core.secrets, p, &email, oauth::Purpose::Api).await?;
    let mut headers = std::collections::HashMap::new();
    headers.insert("Authorization".to_string(), format!("Bearer {token}"));
    headers.insert("Accept".to_string(), "application/json".to_string());
    if body.is_some() {
        headers.insert("Content-Type".to_string(), "application/json".to_string());
    }
    let (status, text) = http::request(&method, &url, &headers, body).await?;
    Ok(FetchResult { status, body: text })
}

/// Reaplica categorias e regras aos e-mails já existentes.
#[tauri::command]
pub fn rules_reapply(state: State<'_, AppState>) -> R<u32> {
    state.core.reapply_rules()
}

/// Marca como lidas todas as mensagens da consulta (local imediato; servidor em segundo plano, em lotes).
#[tauri::command]
pub async fn messages_mark_all_read(app: AppHandle, state: State<'_, AppState>, q: MessageQuery) -> R<u32> {
    let ids = state.core.db.mark_all_read(&q)?;
    let n = ids.len() as u32;
    let core = state.core.clone();
    tauri::async_runtime::spawn(async move {
        for chunk in ids.chunks(500) {
            if let Err(e) = core.push_flags_server(chunk, Some(true), None).await {
                use tauri::Emitter;
                let _ = app.emit("server-warning", e);
                break;
            }
        }
    });
    Ok(n)
}
