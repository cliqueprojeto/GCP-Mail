//! Backup na nuvem (Google Drive). Usa o escopo `drive.file`: o GCP-Mail só enxerga os arquivos que ele
//! mesmo criou (a pasta "GCP-Mail Backups"), nunca o restante do Drive do usuário.
//! Envio e download ficam aqui (arquivos binários grandes); listar, criar a pasta e apagar cópias antigas
//! são feitos pela interface com `oauth_fetch`.
use super::backup;
use super::db::Db;
use super::http::client;
use super::oauth::{self, Provider, Purpose};
use super::secrets::Secrets;

const UPLOAD: &str = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime";
const FILES: &str = "https://www.googleapis.com/drive/v3/files";
const MAX_DOWNLOAD: usize = 2 * 1024 * 1024 * 1024;

fn tmp_path(tag: &str) -> std::path::PathBuf {
    std::env::temp_dir().join(format!("gcp-mail-{tag}-{}.gcpbackup", uuid::Uuid::new_v4().simple()))
}

fn drive_error(status: u16, body: &str) -> String {
    if status == 401 || status == 403 {
        if body.contains("insufficient") || body.contains("ACCESS_TOKEN_SCOPE_INSUFFICIENT") || body.contains("PERMISSION_DENIED") {
            return "drive-scope: entre com Google novamente para autorizar o backup no Drive".into();
        }
        return format!("Google Drive recusou o acesso ({status})");
    }
    format!("Google Drive respondeu {status}: {}", body.chars().take(300).collect::<String>())
}

/// Monta o corpo multipart/related (metadados JSON + arquivo).
pub fn multipart_body(boundary: &str, metadata: &serde_json::Value, data: &[u8]) -> Vec<u8> {
    let mut body = Vec::with_capacity(data.len() + 512);
    body.extend_from_slice(format!("--{boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{metadata}\r\n--{boundary}\r\nContent-Type: application/octet-stream\r\n\r\n").as_bytes());
    body.extend_from_slice(data);
    body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
    body
}

/// Gera um backup (com senha: inclui as senhas das contas, criptografado) e envia para a pasta do Drive.
/// Retorna o JSON do arquivo criado ({id, name, size, createdTime}).
pub async fn upload(db: &Db, secrets: &Secrets, email: &str, folder_id: &str, name: &str, password: Option<&str>) -> Result<String, String> {
    let token = oauth::access_token(secrets, Provider::Google, email, Purpose::Api).await?;
    let path = tmp_path("drive-up");
    let p = path.to_string_lossy().to_string();
    backup::export(db, secrets, &p, password)?;
    let data = std::fs::read(&path).map_err(|e| e.to_string());
    let _ = std::fs::remove_file(&path);
    let data = data?;
    let boundary = format!("gcpmail{}", uuid::Uuid::new_v4().simple());
    let meta = serde_json::json!({
        "name": name,
        "parents": [folder_id],
        "mimeType": "application/octet-stream",
        "appProperties": { "app": "GCP-Mail", "version": env!("CARGO_PKG_VERSION"), "encrypted": if password.is_some() { "1" } else { "0" } },
    });
    let resp = client(600)?
        .post(UPLOAD)
        .bearer_auth(token)
        .header("Content-Type", format!("multipart/related; boundary={boundary}"))
        .body(multipart_body(&boundary, &meta, &data))
        .send()
        .await
        .map_err(|e| format!("Falha ao enviar para o Google Drive: {e}"))?;
    let status = resp.status().as_u16();
    let text = resp.text().await.unwrap_or_default();
    if !(200..300).contains(&status) {
        return Err(drive_error(status, &text));
    }
    Ok(text)
}

/// Baixa um backup do Drive e restaura neste aparelho.
pub async fn restore(db: &Db, secrets: &Secrets, email: &str, file_id: &str, password: Option<&str>) -> Result<(), String> {
    if file_id.is_empty() || !file_id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') {
        return Err("Arquivo inválido".into());
    }
    let token = oauth::access_token(secrets, Provider::Google, email, Purpose::Api).await?;
    let mut resp = client(600)?
        .get(format!("{FILES}/{file_id}?alt=media"))
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| format!("Falha ao baixar do Google Drive: {e}"))?;
    let status = resp.status().as_u16();
    if !(200..300).contains(&status) {
        let text = resp.text().await.unwrap_or_default();
        return Err(drive_error(status, &text));
    }
    let mut buf: Vec<u8> = vec![];
    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        buf.extend_from_slice(&chunk);
        if buf.len() > MAX_DOWNLOAD {
            return Err("Backup grande demais".into());
        }
    }
    let path = tmp_path("drive-down");
    std::fs::write(&path, &buf).map_err(|e| e.to_string())?;
    let p = path.to_string_lossy().to_string();
    let r = backup::import(db, secrets, &p, password);
    let _ = std::fs::remove_file(&path);
    r
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn multipart_has_metadata_and_data() {
        let b = multipart_body("XYZ", &serde_json::json!({"name": "a"}), b"DADOS");
        let s = String::from_utf8(b).unwrap();
        assert!(s.starts_with("--XYZ\r\nContent-Type: application/json"));
        assert!(s.contains("{\"name\":\"a\"}"));
        assert!(s.contains("application/octet-stream\r\n\r\nDADOS\r\n--XYZ--"));
    }

    #[test]
    fn scope_error_is_recognized() {
        assert!(drive_error(403, "ACCESS_TOKEN_SCOPE_INSUFFICIENT").starts_with("drive-scope"));
        assert!(drive_error(500, "x").contains("500"));
    }
}
