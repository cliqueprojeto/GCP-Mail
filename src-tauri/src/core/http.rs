//! HTTP utilitário (somente HTTPS, exceto localhost).
use std::time::Duration;

const MAX: usize = 5 * 1024 * 1024;

pub fn user_agent() -> String {
    format!("GCP-Mail/{}", env!("CARGO_PKG_VERSION"))
}

pub fn client(timeout: u64) -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(user_agent())
        .timeout(Duration::from_secs(timeout))
        .use_rustls_tls()
        .build()
        .map_err(|e| e.to_string())
}

/// Permite http apenas para localhost / 127.0.0.1 / [::1].
pub fn check_url(url: &str, allow_local_http: bool) -> Result<(), String> {
    let u = url.trim().to_lowercase();
    if u.starts_with("https://") {
        return Ok(());
    }
    if allow_local_http && (u.starts_with("http://localhost") || u.starts_with("http://127.0.0.1") || u.starts_with("http://[::1]")) {
        return Ok(());
    }
    Err("Somente endereços HTTPS são permitidos".into())
}

pub async fn get_text(url: &str) -> Result<String, String> {
    check_url(url, false)?;
    let resp = client(15)?.get(url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status().as_u16()));
    }
    if let Some(len) = resp.content_length() {
        if len as usize > MAX {
            return Err("Resposta maior que 5 MB".into());
        }
    }
    let mut resp = resp;
    let mut buf: Vec<u8> = vec![];
    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        buf.extend_from_slice(&chunk);
        if buf.len() > MAX {
            return Err("Resposta maior que 5 MB".into());
        }
    }
    Ok(String::from_utf8_lossy(&buf).to_string())
}
