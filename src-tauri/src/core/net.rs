//! Conexões TCP/TLS (rustls) e mapeamento de erros para códigos estáveis.
use std::io;
use std::pin::Pin;
use std::sync::Arc;
use std::task::{Context, Poll};
use std::time::Duration;

use once_cell::sync::Lazy;
use tokio::io::{AsyncRead, AsyncWrite, ReadBuf};
use tokio::net::TcpStream;
use tokio_rustls::client::TlsStream;
use tokio_rustls::TlsConnector;

pub const TIMEOUT: Duration = Duration::from_secs(20);

/// Erro com código estável para a interface traduzir.
#[derive(Debug, Clone)]
pub struct MailError {
    pub code: String,
    pub detail: String,
}

impl MailError {
    pub fn new(code: &str, detail: impl Into<String>) -> Self {
        Self { code: code.to_string(), detail: detail.into() }
    }
}

impl std::fmt::Display for MailError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code, self.detail)
    }
}

impl std::error::Error for MailError {}

pub type MResult<T> = Result<T, MailError>;

/// Classifica erros de rede.
pub fn io_error(e: &io::Error, stage: &str) -> MailError {
    let msg = e.to_string();
    let code = match e.kind() {
        io::ErrorKind::ConnectionRefused => "refused",
        io::ErrorKind::TimedOut => "timeout",
        _ if msg.contains("failed to lookup") || msg.contains("Name or service not known") || msg.contains("No such host") || msg.contains("nodename nor servname") => "dns",
        _ if stage == "tls" || msg.to_lowercase().contains("certificate") || msg.contains("tls") => "tls",
        _ => "unknown",
    };
    MailError::new(code, format!("{stage}: {msg}"))
}

/// Classifica a resposta de autenticação do servidor conforme o provedor.
pub fn auth_error(host: &str, server_msg: &str) -> MailError {
    let h = host.to_lowercase();
    let m = server_msg.to_lowercase();
    let gmail = h.contains("gmail") || h.contains("google");
    let yahoo = h.contains("yahoo") || h.contains("aol");
    let outlook = h.contains("outlook") || h.contains("office365") || h.contains("hotmail") || h.contains("live.com");
    let icloud = h.contains("me.com") || h.contains("icloud");
    if m.contains("application-specific password")
        || m.contains("web login required")
        || m.contains("5.7.9")
        || m.contains("app password")
        || m.contains("apppassword")
    {
        return MailError::new("app-password-required", server_msg.to_string());
    }
    if m.contains("basicauthblocked") || m.contains("basic authentication is disabled") || (outlook && (m.contains("login failed") || m.contains("authenticate failed") || m.contains("authenticationfailed") || m.contains("5.7.139"))) {
        return MailError::new("oauth-required", server_msg.to_string());
    }
    if gmail || yahoo || icloud {
        // Esses provedores recusam a senha normal da conta: só aceitam senha de app.
        return MailError::new("app-password-required", server_msg.to_string());
    }
    MailError::new("auth-failed", server_msg.to_string())
}

static EXTRA_CA: Lazy<Vec<rustls::pki_types::CertificateDer<'static>>> = Lazy::new(|| {
    let Ok(path) = std::env::var("GCP_MAIL_EXTRA_CA") else { return vec![] };
    let Ok(data) = std::fs::read(path) else { return vec![] };
    let mut rd = io::BufReader::new(&data[..]);
    rustls_pemfile::certs(&mut rd).filter_map(|c| c.ok()).collect()
});

static TLS_CONFIG: Lazy<Arc<rustls::ClientConfig>> = Lazy::new(|| {
    let mut roots = rustls::RootCertStore::empty();
    roots.extend(webpki_roots::TLS_SERVER_ROOTS.iter().cloned());
    let native = rustls_native_certs::load_native_certs();
    for cert in native.certs {
        let _ = roots.add(cert);
    }
    for cert in EXTRA_CA.iter() {
        let _ = roots.add(cert.clone());
    }
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let cfg = rustls::ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .expect("tls versions")
        .with_root_certificates(roots)
        .with_no_client_auth();
    Arc::new(cfg)
});

pub fn tls_config() -> Arc<rustls::ClientConfig> {
    TLS_CONFIG.clone()
}

/// Certificados extras (testes) para o lettre.
pub fn extra_ca_pem() -> Option<Vec<u8>> {
    std::env::var("GCP_MAIL_EXTRA_CA").ok().and_then(|p| std::fs::read(p).ok())
}

pub enum Stream {
    Plain(TcpStream),
    Tls(Box<TlsStream<TcpStream>>),
}

impl std::fmt::Debug for Stream {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Stream::Plain(_) => write!(f, "Stream::Plain"),
            Stream::Tls(_) => write!(f, "Stream::Tls"),
        }
    }
}

impl AsyncRead for Stream {
    fn poll_read(self: Pin<&mut Self>, cx: &mut Context<'_>, buf: &mut ReadBuf<'_>) -> Poll<io::Result<()>> {
        match self.get_mut() {
            Stream::Plain(s) => Pin::new(s).poll_read(cx, buf),
            Stream::Tls(s) => Pin::new(s.as_mut()).poll_read(cx, buf),
        }
    }
}

impl AsyncWrite for Stream {
    fn poll_write(self: Pin<&mut Self>, cx: &mut Context<'_>, buf: &[u8]) -> Poll<io::Result<usize>> {
        match self.get_mut() {
            Stream::Plain(s) => Pin::new(s).poll_write(cx, buf),
            Stream::Tls(s) => Pin::new(s.as_mut()).poll_write(cx, buf),
        }
    }
    fn poll_flush(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        match self.get_mut() {
            Stream::Plain(s) => Pin::new(s).poll_flush(cx),
            Stream::Tls(s) => Pin::new(s.as_mut()).poll_flush(cx),
        }
    }
    fn poll_shutdown(self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        match self.get_mut() {
            Stream::Plain(s) => Pin::new(s).poll_shutdown(cx),
            Stream::Tls(s) => Pin::new(s.as_mut()).poll_shutdown(cx),
        }
    }
}

pub async fn tcp_connect(host: &str, port: u16) -> MResult<TcpStream> {
    // Resolução separada para distinguir DNS de conexão recusada.
    let addrs: Vec<_> = match tokio::time::timeout(TIMEOUT, tokio::net::lookup_host((host, port))).await {
        Err(_) => return Err(MailError::new("timeout", format!("dns: {host}"))),
        Ok(Err(e)) => return Err(MailError::new("dns", format!("{host}: {e}"))),
        Ok(Ok(a)) => a.collect(),
    };
    if addrs.is_empty() {
        return Err(MailError::new("dns", host.to_string()));
    }
    let mut last = None;
    for addr in addrs {
        match tokio::time::timeout(TIMEOUT, TcpStream::connect(addr)).await {
            Err(_) => last = Some(MailError::new("timeout", format!("connect: {host}:{port}"))),
            Ok(Err(e)) => last = Some(io_error(&e, "connect")),
            Ok(Ok(s)) => return Ok(s),
        }
    }
    Err(last.unwrap_or_else(|| MailError::new("unknown", "connect")))
}

pub async fn tls_wrap(host: &str, tcp: TcpStream) -> MResult<Stream> {
    let connector = TlsConnector::from(tls_config());
    let name = rustls::pki_types::ServerName::try_from(host.to_string()).map_err(|e| MailError::new("tls", e.to_string()))?;
    match tokio::time::timeout(TIMEOUT, connector.connect(name, tcp)).await {
        Err(_) => Err(MailError::new("timeout", "tls handshake")),
        Ok(Err(e)) => Err(MailError::new("tls", e.to_string())),
        Ok(Ok(s)) => Ok(Stream::Tls(Box::new(s))),
    }
}

pub async fn with_timeout<T, F: std::future::Future<Output = T>>(what: &str, f: F) -> MResult<T> {
    tokio::time::timeout(TIMEOUT, f).await.map_err(|_| MailError::new("timeout", what.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn provider_auth_mapping() {
        assert_eq!(auth_error("imap.gmail.com", "[AUTHENTICATIONFAILED] Invalid credentials (Failure)").code, "app-password-required");
        assert_eq!(auth_error("smtp.gmail.com", "534-5.7.9 Application-specific password required").code, "app-password-required");
        assert_eq!(auth_error("outlook.office365.com", "LOGIN failed.").code, "oauth-required");
        assert_eq!(auth_error("imap.exemplo.com", "[AUTHENTICATIONFAILED] Invalid credentials").code, "auth-failed");
    }
}
