//! Envio SMTP (lettre + rustls) e montagem MIME.
use std::time::Duration;

use base64::Engine;
use lettre::message::header::{ContentType, HeaderName, HeaderValue};
use lettre::message::{Attachment as LAttachment, Mailbox, MultiPart, SinglePart};
use lettre::transport::smtp::authentication::{Credentials, Mechanism};
use lettre::transport::smtp::client::{Certificate, Tls, TlsParameters};
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};

use super::net::{auth_error, MResult, MailError};
use super::types::*;

fn mailbox(a: &Address) -> MResult<Mailbox> {
    let email = a.email.trim().parse().map_err(|_| MailError::new("invalid-address", format!("Endereço inválido: {}", a.email)))?;
    Ok(Mailbox::new(a.name.clone().filter(|n| !n.trim().is_empty()), email))
}

pub fn transport(cfg: &AccountConfig, secret: &str, oauth_token: Option<&str>) -> MResult<AsyncSmtpTransport<Tokio1Executor>> {
    let host = cfg.smtp.host.trim().to_string();
    if host.is_empty() {
        return Err(MailError::new("dns", "Servidor SMTP não informado"));
    }
    let mut tb = TlsParameters::builder(host.clone());
    if let Some(pem) = super::net::extra_ca_pem() {
        if let Ok(c) = Certificate::from_pem(&pem) {
            tb = tb.add_root_certificate(c);
        }
    }
    let params = tb.build_rustls().map_err(|e| MailError::new("tls", e.to_string()))?;
    let tls = match cfg.smtp.security {
        Security::Tls => Tls::Wrapper(params),
        Security::Starttls => Tls::Required(params),
        Security::None => Tls::Opportunistic(params),
    };
    let user = if cfg.username.trim().is_empty() { cfg.email.trim() } else { cfg.username.trim() };
    let (creds, mechs) = match oauth_token.filter(|t| !t.is_empty()) {
        Some(t) => (Credentials::new(user.to_string(), t.to_string()), vec![Mechanism::Xoauth2]),
        None => (Credentials::new(user.to_string(), secret.to_string()), vec![Mechanism::Plain, Mechanism::Login]),
    };
    Ok(AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(host)
        .port(cfg.smtp.port)
        .tls(tls)
        .credentials(creds)
        .authentication(mechs)
        .timeout(Some(Duration::from_secs(30)))
        .build())
}

pub fn map_smtp_error(host: &str, e: &lettre::transport::smtp::Error) -> MailError {
    let msg = e.to_string();
    let lower = msg.to_lowercase();
    if lower.contains("535") || lower.contains("534") || lower.contains("authentication") || lower.contains("auth") && lower.contains("fail") || lower.contains("credentials") || lower.contains("password") {
        return auth_error(host, &msg);
    }
    if e.is_timeout() || lower.contains("timed out") {
        return MailError::new("timeout", msg);
    }
    if lower.contains("certificate") || lower.contains("tls") || lower.contains("handshake") {
        return MailError::new("tls", msg);
    }
    if lower.contains("connection refused") {
        return MailError::new("refused", msg);
    }
    if lower.contains("lookup") || lower.contains("resolve") || lower.contains("dns") || lower.contains("name or service") {
        return MailError::new("dns", msg);
    }
    MailError::new("unknown", msg)
}

pub async fn test(cfg: &AccountConfig, secret: &str, oauth_token: Option<&str>) -> MResult<()> {
    let t = transport(cfg, secret, oauth_token)?;
    match t.test_connection().await {
        Ok(true) => Ok(()),
        Ok(false) => Err(MailError::new("unknown", "SMTP não respondeu")),
        Err(e) => Err(map_smtp_error(&cfg.smtp.host, &e)),
    }
}

/// Monta a mensagem MIME. Retorna (mensagem, Message-ID).
pub fn build(cfg: &AccountConfig, mail: &OutgoingMail) -> MResult<(Message, String)> {
    let from = mailbox(&Address { name: Some(cfg.name.clone()), email: cfg.email.clone() })?;
    let domain = cfg.email.split('@').nth(1).unwrap_or("gcp-mail.local");
    let mid = format!("{}@{}", uuid::Uuid::new_v4().simple(), domain);
    let mut b = Message::builder().from(from).subject(mail.subject.clone()).message_id(Some(format!("<{mid}>"))).date_now().user_agent(format!("GCP-Mail {}", env!("CARGO_PKG_VERSION")));
    if mail.to.is_empty() && mail.cc.as_ref().map(|c| c.is_empty()).unwrap_or(true) && mail.bcc.as_ref().map(|c| c.is_empty()).unwrap_or(true) {
        return Err(MailError::new("invalid-address", "Informe ao menos um destinatário"));
    }
    for a in &mail.to {
        b = b.to(mailbox(a)?);
    }
    for a in mail.cc.iter().flatten() {
        b = b.cc(mailbox(a)?);
    }
    for a in mail.bcc.iter().flatten() {
        b = b.bcc(mailbox(a)?);
    }
    if let Some(irt) = &mail.in_reply_to {
        let v = if irt.starts_with('<') { irt.clone() } else { format!("<{irt}>") };
        b = b.in_reply_to(v);
    }
    if let Some(refs) = &mail.references {
        if !refs.is_empty() {
            let v = refs.iter().map(|r| if r.starts_with('<') { r.clone() } else { format!("<{r}>") }).collect::<Vec<_>>().join(" ");
            b = b.references(v);
        }
    }
    let text_part = SinglePart::plain(mail.text.clone());
    let html_part = SinglePart::html(mail.html.clone());
    let alternative = MultiPart::alternative().singlepart(text_part).singlepart(html_part);
    let atts = mail.attachments.clone().unwrap_or_default();
    let (inline, regular): (Vec<_>, Vec<_>) = atts.into_iter().partition(|a| a.inline.unwrap_or(false) && a.content_id.is_some());
    let decode = |a: &OutgoingAttachment| base64::engine::general_purpose::STANDARD.decode(a.data.trim()).map_err(|e| MailError::new("invalid-attachment", format!("{}: {e}", a.filename)));
    let ctype = |m: &str| ContentType::parse(m).unwrap_or(ContentType::parse("application/octet-stream").unwrap());
    let body_part = if inline.is_empty() {
        alternative
    } else {
        let mut rel = MultiPart::related().multipart(alternative);
        for a in &inline {
            let cid = a.content_id.clone().unwrap().trim_matches(['<', '>']).to_string();
            rel = rel.singlepart(LAttachment::new_inline(cid).body(decode(a)?, ctype(&a.mime)));
        }
        rel
    };
    let root = if regular.is_empty() {
        body_part
    } else {
        let mut mixed = MultiPart::mixed().multipart(body_part);
        for a in &regular {
            mixed = mixed.singlepart(LAttachment::new(a.filename.clone()).body(decode(a)?, ctype(&a.mime)));
        }
        mixed
    };
    let mut msg = b.multipart(root).map_err(|e| MailError::new("unknown", e.to_string()))?;
    if let Some(h) = &mail.headers {
        for (k, v) in h {
            if let Ok(name) = HeaderName::new_from_ascii(k.clone()) {
                msg.headers_mut().insert_raw(HeaderValue::new(name, v.clone()));
            }
        }
    }
    Ok((msg, mid))
}

pub async fn send(cfg: &AccountConfig, secret: &str, oauth_token: Option<&str>, msg: Message) -> MResult<()> {
    let t = transport(cfg, secret, oauth_token)?;
    t.send(msg).await.map(|_| ()).map_err(|e| map_smtp_error(&cfg.smtp.host, &e))
}
