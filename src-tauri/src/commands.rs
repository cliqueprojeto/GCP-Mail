//! Comandos expostos à interface (nomes iguais aos de src/lib/api.ts).
use base64::Engine;
use serde_json::Value;
use std::io::Write;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_fs::{FilePath, FsExt, OpenOptions};

use crate::core::types::*;
use crate::core::{ai, backup, http, providers};
use crate::AppState;

type R<T> = Result<T, String>;

/// Executa trabalho de banco/cofre fora da thread da janela (a interface nunca congela).
async fn blocking<T: Send + 'static>(f: impl FnOnce() -> R<T> + Send + 'static) -> R<T> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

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
pub async fn accounts_list(state: State<'_, AppState>) -> R<Vec<Account>> {
    let core = state.core.clone();
    blocking(move || {
    core.db.accounts()
    })
    .await
}

#[tauri::command]
pub async fn sync_account(state: State<'_, AppState>, account_id: String, folder: Option<String>, limit: Option<u32>) -> R<SyncReport> {
    Ok(state.core.sync_account(&account_id, folder, limit.unwrap_or(200)).await)
}

#[tauri::command]
pub async fn sync_account_priority(state: State<'_, AppState>, account_id: String) -> R<SyncReport> {
    Ok(state.core.sync_account_priority(&account_id).await)
}

#[tauri::command]
pub async fn folders_list(state: State<'_, AppState>, account_id: String) -> R<Vec<Folder>> {
    let core = state.core.clone();
    blocking(move || {
    core.db.folders(&account_id)
    })
    .await
}

#[tauri::command]
pub async fn messages_query(state: State<'_, AppState>, q: MessageQuery) -> R<Vec<MessageSummary>> {
    let core = state.core.clone();
    blocking(move || {
    core.db.query(&q)
    })
    .await
}

#[tauri::command]
pub async fn messages_count(state: State<'_, AppState>, q: MessageQuery) -> R<u32> {
    let core = state.core.clone();
    blocking(move || {
    core.db.count(&q)
    })
    .await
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
pub async fn message_update_local(state: State<'_, AppState>, ids: Vec<String>, patch: LocalPatch) -> R<()> {
    // grava na hora; os marcadores vão para o servidor de origem em segundo plano
    let core = state.core.clone();
    let groups = blocking(move || core.update_local_tag_diff(&ids, &patch)).await?;
    if !groups.is_empty() {
        let core = state.core.clone();
        tauri::async_runtime::spawn(async move {
            for (add, rem, ids) in groups {
                core.push_labels_server(&ids, &add, &rem).await;
            }
        });
    }
    Ok(())
}

#[tauri::command]
pub async fn server_search(state: State<'_, AppState>, account_id: String, text: String) -> R<u32> {
    state.core.server_search(&account_id, &text).await
}

/// Baixa do servidor mensagens mais antigas que as já sincronizadas (pasta exata ou papel).
#[tauri::command]
pub async fn messages_fetch_older(state: State<'_, AppState>, account_id: String, folder: Option<String>, role: Option<String>, count: Option<u32>) -> R<u32> {
    state.core.fetch_older(&account_id, folder, role, count.unwrap_or(200)).await
}

#[tauri::command]
pub async fn send_mail(state: State<'_, AppState>, mail: OutgoingMail) -> R<SendResult> {
    let res = state.core.send(&mail).await;
    // "Enviados" na hora: busca a cópia que o servidor guardou (o Gmail guarda sozinho) logo após o envio.
    if res.ok && mail.save_to_sent != Some(false) {
        let core = state.core.clone();
        let account_id = mail.account_id.clone();
        tauri::async_runtime::spawn(async move {
            for delay in [800u64, 4000] {
                tokio::time::sleep(std::time::Duration::from_millis(delay)).await;
                let sent = core.db.folder_by_role(&account_id, "sent").filter(|p| p != "local/Enviados");
                let r = core.sync_account(&account_id, sent, 20).await;
                if r.new_messages > 0 {
                    return;
                }
            }
        });
    }
    Ok(res)
}

#[tauri::command]
pub async fn attachment_save(state: State<'_, AppState>, message_id: String, index: u32, path: String) -> R<()> {
    let (data, _) = state.core.attachment(&message_id, index).await?;
    std::fs::write(&path, data).map_err(|e| format!("Não foi possível salvar: {e}"))
}

#[tauri::command]
pub async fn attachments_zip(app: AppHandle, state: State<'_, AppState>, ids: Vec<String>, path: FilePath) -> R<usize> {
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let temp = dir.join(format!("attachments-{}.zip", uuid::Uuid::new_v4()));
    struct Cleanup(std::path::PathBuf);
    impl Drop for Cleanup {
        fn drop(&mut self) { let _ = std::fs::remove_file(&self.0); }
    }
    let cleanup = Cleanup(temp.clone());
    let file = std::fs::File::create(&temp).map_err(|e| e.to_string())?;
    let mut writer = zip::ZipWriter::new(file);
    let mut used = std::collections::HashSet::new();
    let mut visited = std::collections::HashSet::new();
    let mut count = 0usize;
    for id in ids.into_iter().filter(|id| visited.insert(id.clone())) {
        let raw = state.core.raw_message(&id).await?;
        (writer, used, count) = blocking(move || {
            let n = crate::core::parse::append_attachments(&mut writer, &raw, &mut used)?;
            Ok((writer, used, count + n))
        }).await?;
    }
    if count == 0 { return Ok(0); }
    blocking(move || {
        let _cleanup = cleanup;
        drop(writer.finish().map_err(|e| e.to_string())?);
        let mut source = std::fs::File::open(temp).map_err(|e| e.to_string())?;
        let mut opts = OpenOptions::new();
        opts.write(true).create(true).truncate(true);
        let mut destination = app.fs().open(path, opts).map_err(|e| e.to_string())?;
        std::io::copy(&mut source, &mut destination).map_err(|e| e.to_string())?;
        Ok(count)
    }).await
}

/// Grava o anexo numa pasta temporária e devolve o caminho: permite arrastar o anexo do e-mail como
/// arquivo de verdade para o gerenciador de arquivos ou outros apps.
#[tauri::command]
pub async fn attachment_temp(app: AppHandle, state: State<'_, AppState>, message_id: String, index: u32, filename: String) -> R<String> {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    (&message_id, index).hash(&mut h);
    let safe: String = filename.chars().map(|c| if c == '/' || c == '\\' || c == '\0' { '_' } else { c }).collect();
    let safe = if safe.trim().is_empty() || safe == "." || safe == ".." { format!("anexo-{index}") } else { safe };
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("drag").join(format!("{:016x}", h.finish()));
    let path = dir.join(&safe);
    if !path.is_file() {
        let (data, _) = state.core.attachment(&message_id, index).await?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        std::fs::write(&path, data).map_err(|e| e.to_string())?;
    }
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn attachment_data(state: State<'_, AppState>, message_id: String, index: u32) -> R<String> {
    let (data, _) = state.core.attachment(&message_id, index).await?;
    Ok(base64::engine::general_purpose::STANDARD.encode(data))
}

#[tauri::command]
pub async fn store_list(state: State<'_, AppState>, collection: String) -> R<Vec<Value>> {
    let core = state.core.clone();
    blocking(move || {
    core.db.doc_list(&collection)
    })
    .await
}

#[tauri::command]
pub async fn store_get(state: State<'_, AppState>, collection: String, id: String) -> R<Option<Value>> {
    let core = state.core.clone();
    blocking(move || {
    core.db.doc_get(&collection, &id)
    })
    .await
}

#[tauri::command]
pub async fn store_put(state: State<'_, AppState>, collection: String, doc: Value) -> R<Value> {
    let core = state.core.clone();
    blocking(move || {
    core.db.doc_put(&collection, &doc)
    })
    .await
}

#[tauri::command]
pub async fn store_delete(state: State<'_, AppState>, collection: String, id: String) -> R<()> {
    let core = state.core.clone();
    blocking(move || {
    core.db.doc_delete(&collection, &id)
    })
    .await
}

#[tauri::command]
pub async fn secret_set(state: State<'_, AppState>, key: String, value: String) -> R<()> {
    let core = state.core.clone();
    blocking(move || {
    core.secrets.set(&key, &value)
    })
    .await
}

#[tauri::command]
pub async fn secret_has(state: State<'_, AppState>, key: String) -> R<bool> {
    let core = state.core.clone();
    blocking(move || {
    Ok(core.secrets.get(&key).map(|v| !v.is_empty()).unwrap_or(false))
    })
    .await
}

#[tauri::command]
pub async fn secret_delete(state: State<'_, AppState>, key: String) -> R<()> {
    let core = state.core.clone();
    blocking(move || {
    core.secrets.delete(&key)
    })
    .await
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
pub async fn backup_export(app: AppHandle, state: State<'_, AppState>, path: FilePath, password: Option<String>) -> R<()> {
    let core = state.core.clone();
    blocking(move || {
        let data = backup::export(&core.db, &core.secrets, password.as_deref().filter(|p| !p.is_empty()))?;
        let mut opts = OpenOptions::new();
        opts.write(true).create(true).truncate(true);
        app.fs().open(path, opts).and_then(|mut file| file.write_all(&data))
            .map_err(|e| format!("Não foi possível gravar o backup: {e}"))
    })
    .await
}

#[tauri::command]
pub async fn backup_import(app: AppHandle, state: State<'_, AppState>, path: FilePath, password: Option<String>) -> R<()> {
    let core = state.core.clone();
    blocking(move || {
        let data = app.fs().read(path).map_err(|e| format!("Não foi possível ler o backup: {e}"))?;
        backup::import(&core.db, &core.secrets, data, password.as_deref().filter(|p| !p.is_empty()))?;
        load_oauth_clients(&core.db);
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn lock_set(state: State<'_, AppState>, password: Option<String>) -> R<()> {
    let core = state.core.clone();
    blocking(move || {
    match password.filter(|p| !p.is_empty()) {
        Some(p) => core.db.meta_set("lock_hash", Some(&crate::core::hash_password(&p)?)),
        None => core.db.meta_set("lock_hash", None),
    }
    })
    .await
}

#[tauri::command]
pub async fn lock_enabled(state: State<'_, AppState>) -> R<bool> {
    let core = state.core.clone();
    blocking(move || {
        Ok({
    core.db.meta_get("lock_hash").is_some()
        })
    })
    .await
}

#[tauri::command]
pub async fn lock_verify(state: State<'_, AppState>, password: String) -> R<bool> {
    let core = state.core.clone();
    blocking(move || {
        Ok({
    match core.db.meta_get("lock_hash") {
        Some(h) => crate::core::verify_password(&password, &h),
        None => true,
    }
        })
    })
    .await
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

/// Grava um arquivo binário (base64) escolhido pelo usuário num diálogo de salvar (PDF, Word…).
#[tauri::command]
pub async fn file_write_base64(path: String, data: String) -> R<()> {
    use base64::Engine;
    let p = std::path::PathBuf::from(&path);
    if !p.is_absolute() {
        return Err("Caminho inválido".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD.decode(data.trim()).map_err(|e| e.to_string())?;
    if bytes.len() > 200 * 1024 * 1024 {
        return Err("Arquivo grande demais".into());
    }
    tokio::fs::write(&p, bytes).await.map_err(|e| e.to_string())
}

/// Salva a mensagem original (.eml), com todos os cabeçalhos — útil para comprovação.
#[tauri::command]
pub async fn message_save_eml(state: State<'_, AppState>, id: String, path: String) -> R<()> {
    let p = std::path::PathBuf::from(&path);
    if !p.is_absolute() {
        return Err("Caminho inválido".into());
    }
    let raw = state.core.raw_message(&id).await?;
    tokio::fs::write(&p, raw).await.map_err(|e| e.to_string())
}

/// Mensagem original (.eml) em base64 — no Android o arquivo é gravado pelo plugin de arquivos (content://).
#[tauri::command]
pub async fn message_raw_base64(state: State<'_, AppState>, id: String) -> R<String> {
    use base64::Engine;
    let raw = state.core.raw_message(&id).await?;
    Ok(base64::engine::general_purpose::STANDARD.encode(raw))
}

/// Imagem remota como data: URL (para embutir em PDF/Word exportados).
#[tauri::command]
pub async fn http_image_data_url(url: String) -> R<String> {
    http::image_data_url(&url).await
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
    pub google_custom: Option<String>,
    pub microsoft_custom: Option<String>,
    pub identities: Vec<oauth::Identity>,
}

#[tauri::command]
pub async fn oauth_status(state: State<'_, AppState>) -> R<OAuthStatus> {
    let core = state.core.clone();
    blocking(move || {
        Ok({
    OAuthStatus {
        google_configured: oauth::configured(oauth::Provider::Google),
        microsoft_configured: oauth::configured(oauth::Provider::Microsoft),
        google_mail: oauth::google_mail_enabled(),
        google_custom: oauth::custom_client(oauth::Provider::Google).map(|c| c.0),
        microsoft_custom: oauth::custom_client(oauth::Provider::Microsoft).map(|c| c.0),
        identities: oauth::identities(&core.secrets),
    }
        })
    })
    .await
}

/// Guarda o cliente OAuth (ID e chave) criado pelo próprio usuário no Google Cloud / Microsoft Entra.
/// Vazio remove e volta ao cliente embutido no app.
#[tauri::command]
pub async fn oauth_set_client(state: State<'_, AppState>, provider: String, client_id: String, client_secret: Option<String>) -> R<()> {
    let p = oauth::Provider::parse(&provider)?;
    let core = state.core.clone();
    let key = provider.to_ascii_lowercase();
    blocking(move || {
        if client_id.trim().is_empty() {
            let _ = core.db.doc_delete("oauthClients", &key);
        } else {
            core.db.doc_put("oauthClients", &serde_json::json!({ "id": key, "clientId": client_id.trim(), "clientSecret": client_secret.clone().unwrap_or_default().trim() }))?;
        }
        oauth::set_custom_client(p, client_id, client_secret);
        Ok(())
    })
    .await
}

/// Carrega os clientes OAuth salvos pelo usuário (chamado ao iniciar).
pub fn load_oauth_clients(db: &crate::core::db::Db) {
    for d in db.doc_list("oauthClients").unwrap_or_default() {
        let get = |k: &str| d.get(k).and_then(|v| v.as_str()).unwrap_or("").to_string();
        if let Ok(p) = oauth::Provider::parse(&get("id")) {
            let secret = get("clientSecret");
            oauth::set_custom_client(p, get("clientId"), Some(secret).filter(|s| !s.is_empty()));
        }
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
pub async fn oauth_sign_out(state: State<'_, AppState>, provider: String, email: String) -> R<()> {
    let core = state.core.clone();
    blocking(move || {
    oauth::sign_out(&core.secrets, oauth::Provider::parse(&provider)?, &email)
    })
    .await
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

/// Backup na nuvem: gera o backup e envia para a pasta do GCP-Mail no Google Drive da conta informada.
#[tauri::command]
pub async fn drive_backup_upload(state: State<'_, AppState>, email: String, folder_id: String, name: String, password: Option<String>) -> R<String> {
    let core = state.core.clone();
    // "@vault": backup automático usa a senha guardada no cofre do sistema (a interface nunca a lê de volta)
    let password = if password.as_deref() == Some("@vault") {
        Some(core.secrets.get("drive:backup-password").filter(|p| !p.is_empty()).ok_or("Senha do backup indisponível no cofre")?)
    } else { password };
    crate::core::drive::upload(&core.db, &core.secrets, &email, &folder_id, &name, password.as_deref().filter(|p| !p.is_empty())).await
}

/// Restaura neste aparelho um backup guardado no Google Drive.
#[tauri::command]
pub async fn drive_backup_restore(state: State<'_, AppState>, email: String, file_id: String, password: Option<String>) -> R<()> {
    let core = state.core.clone();
    crate::core::drive::restore(&core.db, &core.secrets, &email, &file_id, password.as_deref().filter(|p| !p.is_empty())).await?;
    load_oauth_clients(&core.db);
    Ok(())
}

/// Reaplica categorias e regras aos e-mails já existentes.
#[tauri::command]
pub async fn rules_reapply(state: State<'_, AppState>) -> R<u32> {
    // aplica aqui e leva o resultado ao servidor de origem (marcadores, favoritos, lidos, arquivar)
    state.core.reapply_rules_mirrored().await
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

/// Lê um arquivo solto no editor (o WebKit do Linux entrega só o caminho `file://`), em base64.
#[derive(serde::Serialize)]
pub struct DroppedFile {
    pub name: String,
    pub mime: String,
    pub size: u64,
    pub data: String,
}

#[tauri::command]
pub async fn file_read_dropped(path: String) -> R<DroppedFile> {
    blocking(move || {
        let raw = path.strip_prefix("file://").unwrap_or(&path).to_string();
        let decoded = percent_decode(&raw);
        let p = std::path::PathBuf::from(&decoded);
        if !p.is_absolute() || !p.is_file() {
            return Err("Arquivo não encontrado".into());
        }
        let meta = std::fs::metadata(&p).map_err(|e| e.to_string())?;
        if meta.len() > 40 * 1024 * 1024 {
            return Err("Arquivo maior que 40 MB".into());
        }
        let bytes = std::fs::read(&p).map_err(|e| e.to_string())?;
        let name = p.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "arquivo".into());
        let mime = mime_for(&p);
        Ok(DroppedFile { name, mime, size: meta.len(), data: base64::engine::general_purpose::STANDARD.encode(bytes) })
    })
    .await
}

fn percent_decode(s: &str) -> String {
    let b = s.as_bytes();
    let mut out = Vec::with_capacity(b.len());
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' && i + 2 < b.len() {
            if let Ok(v) = u8::from_str_radix(&s[i + 1..i + 3], 16) {
                out.push(v);
                i += 3;
                continue;
            }
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}


/// Tipo MIME pela extensão do arquivo.
pub fn mime_for(p: &std::path::Path) -> String {
    let ext = p.extension().map(|e| e.to_string_lossy().to_lowercase()).unwrap_or_default();
    match ext.as_str() {
            "png" => "image/png", "jpg" | "jpeg" => "image/jpeg", "gif" => "image/gif", "webp" => "image/webp", "svg" => "image/svg+xml", "bmp" => "image/bmp", "heic" => "image/heic",
            "pdf" => "application/pdf", "zip" => "application/zip", "txt" => "text/plain", "csv" => "text/csv", "html" | "htm" => "text/html", "json" => "application/json", "xml" => "application/xml",
            "doc" => "application/msword", "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "xls" => "application/vnd.ms-excel", "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "ppt" => "application/vnd.ms-powerpoint", "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "odt" => "application/vnd.oasis.opendocument.text", "ods" => "application/vnd.oasis.opendocument.spreadsheet",
            "mp3" => "audio/mpeg", "wav" => "audio/wav", "ogg" => "audio/ogg", "m4a" => "audio/mp4", "mp4" => "video/mp4", "mov" => "video/quicktime", "webm" => "video/webm",
            "ics" => "text/calendar", "vcf" => "text/vcard", "eml" => "message/rfc822",
            _ => "application/octet-stream",
        }
    .to_string()
}

/// Sincronização entre aparelhos: envia/recebe o estado do app no servidor do GCP-Mail, provando a conta
/// Google com o ID token (só para este endereço fixo; o token não dá acesso à conta).
#[tauri::command]
pub async fn cloud_sync(state: State<'_, AppState>, email: String, body: String) -> R<String> {
    let token = oauth::id_token(&state.core.secrets, &email).await?;
    let mut headers = std::collections::HashMap::new();
    headers.insert("Authorization".to_string(), format!("Bearer {token}"));
    headers.insert("Content-Type".to_string(), "application/json".to_string());
    let (status, text) = http::request("POST", crate::core::cloud::SYNC_URL, &headers, Some(body)).await?;
    if status == 401 {
        return Err("cloud-auth".into());
    }
    if !(200..300).contains(&status) {
        return Err(format!("Sincronização respondeu {status}"));
    }
    Ok(text)
}

#[tauri::command]
pub async fn cloud_state_items(state: State<'_, AppState>, ids: Vec<String>, at: i64) -> R<Vec<crate::core::cloud::CloudItem>> {
    Ok(crate::core::cloud::items_for(&state.core.db, &ids, at))
}

#[tauri::command]
pub async fn cloud_state_apply(state: State<'_, AppState>, items: Vec<crate::core::cloud::CloudItem>) -> R<u32> {
    let db = state.core.db.clone();
    tauri::async_runtime::spawn_blocking(move || crate::core::cloud::apply(&db, &items)).await.map_err(|e| e.to_string())
}

/// Nova ordem das contas.
#[tauri::command]
pub async fn accounts_reorder(state: State<'_, AppState>, ids: Vec<String>) -> R<()> {
    state.core.db.reorder_accounts(&ids)
}
