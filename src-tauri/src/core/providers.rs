//! Configurações prontas de provedores e descoberta automática.
use super::types::*;

fn s(host: &str, port: u16, security: Security) -> ServerConfig {
    ServerConfig { host: host.into(), port, security }
}

#[allow(clippy::too_many_arguments)]
fn p(
    id: &str,
    name: &str,
    domains: &[&str],
    imap: Option<ServerConfig>,
    pop3: Option<ServerConfig>,
    smtp: ServerConfig,
    auth: AuthKind,
    url: Option<&str>,
    color: &str,
    notes: Option<&str>,
) -> ProviderPreset {
    ProviderPreset {
        id: id.into(),
        name: name.into(),
        domains: domains.iter().map(|d| d.to_string()).collect(),
        incoming_protocol: if imap.is_some() { IncomingProtocol::Imap } else { IncomingProtocol::Pop3 },
        imap,
        pop3,
        smtp,
        auth,
        app_password_url: url.map(|u| u.into()),
        color: color.into(),
        notes: notes.map(|n| n.into()),
    }
}

pub fn presets() -> Vec<ProviderPreset> {
    use AuthKind::*;
    use Security::{Starttls, Tls};
    vec![
        p("gmail", "Gmail", &["gmail.com", "googlemail.com"], Some(s("imap.gmail.com", 993, Tls)), Some(s("pop.gmail.com", 995, Tls)), s("smtp.gmail.com", 465, Tls), AppPassword, Some("https://myaccount.google.com/apppasswords"), "#EA4335", Some("Ative a verificação em duas etapas e gere uma senha de app de 16 letras.")),
        p("outlook", "Outlook.com / Hotmail", &["outlook.com", "hotmail.com", "live.com", "msn.com", "outlook.com.br", "hotmail.com.br", "live.com.br"], Some(s("outlook.office365.com", 993, Tls)), Some(s("outlook.office365.com", 995, Tls)), s("smtp-mail.outlook.com", 587, Starttls), Oauth2, Some("https://account.live.com/proofs/AppPassword"), "#0A64D6", Some("A Microsoft exige OAuth para IMAP/SMTP em contas pessoais.")),
        p("office365", "Microsoft 365", &[], Some(s("outlook.office365.com", 993, Tls)), Some(s("outlook.office365.com", 995, Tls)), s("smtp.office365.com", 587, Starttls), Oauth2, None, "#D83B01", Some("Contas corporativas: o administrador precisa liberar IMAP/SMTP AUTH.")),
        p("yahoo", "Yahoo Mail", &["yahoo.com", "yahoo.com.br", "ymail.com", "rocketmail.com"], Some(s("imap.mail.yahoo.com", 993, Tls)), Some(s("pop.mail.yahoo.com", 995, Tls)), s("smtp.mail.yahoo.com", 465, Tls), AppPassword, Some("https://login.yahoo.com/account/security"), "#6001D2", None),
        p("icloud", "iCloud Mail", &["icloud.com", "me.com", "mac.com"], Some(s("imap.mail.me.com", 993, Tls)), None, s("smtp.mail.me.com", 587, Starttls), AppPassword, Some("https://account.apple.com"), "#3693F3", Some("Use o nome de usuário sem @icloud.com se o login falhar.")),
        p("zoho", "Zoho Mail", &["zoho.com", "zohomail.com"], Some(s("imap.zoho.com", 993, Tls)), Some(s("pop.zoho.com", 995, Tls)), s("smtp.zoho.com", 465, Tls), Password, Some("https://accounts.zoho.com/home#security/app_password"), "#E42527", None),
        p("proton", "Proton Mail (Bridge)", &["proton.me", "protonmail.com", "pm.me"], Some(s("127.0.0.1", 1143, Starttls)), None, s("127.0.0.1", 1025, Starttls), Password, Some("https://proton.me/mail/bridge"), "#6D4AFF", Some("Requer o Proton Mail Bridge aberto; use a senha mostrada pelo Bridge.")),
        p("uol", "UOL Mail", &["uol.com.br"], Some(s("imap.uol.com.br", 993, Tls)), Some(s("pop3.uol.com.br", 995, Tls)), s("smtps.uol.com.br", 465, Tls), Password, None, "#F4A100", None),
        p("bol", "BOL Mail", &["bol.com.br"], Some(s("imap.bol.com.br", 993, Tls)), Some(s("pop3.bol.com.br", 995, Tls)), s("smtps.bol.com.br", 465, Tls), Password, None, "#00A1E0", None),
        p("terra", "Terra Mail", &["terra.com.br"], Some(s("imap.terra.com.br", 993, Tls)), Some(s("pop.terra.com.br", 995, Tls)), s("smtp.terra.com.br", 587, Starttls), Password, None, "#FF6A13", None),
        p("locaweb", "Locaweb", &[], Some(s("email-ssl.com.br", 993, Tls)), Some(s("email-ssl.com.br", 995, Tls)), s("email-ssl.com.br", 465, Tls), Password, None, "#C8102E", None),
        p("hostinger", "Hostinger", &[], Some(s("imap.hostinger.com", 993, Tls)), Some(s("pop.hostinger.com", 995, Tls)), s("smtp.hostinger.com", 465, Tls), Password, None, "#673DE6", None),
        p("kinghost", "KingHost", &[], Some(s("imap.kinghost.net", 993, Tls)), Some(s("pop.kinghost.net", 995, Tls)), s("smtp.kinghost.net", 465, Tls), Password, None, "#1E88E5", None),
        p("gmx", "GMX", &["gmx.com", "gmx.net", "gmx.de"], Some(s("imap.gmx.com", 993, Tls)), Some(s("pop.gmx.com", 995, Tls)), s("mail.gmx.com", 465, Tls), Password, None, "#1C449B", None),
        p("aol", "AOL Mail", &["aol.com"], Some(s("imap.aol.com", 993, Tls)), Some(s("pop.aol.com", 995, Tls)), s("smtp.aol.com", 465, Tls), AppPassword, Some("https://login.aol.com/account/security"), "#3D5AFE", None),
        p("yandex", "Yandex Mail", &["yandex.com", "yandex.ru", "ya.ru"], Some(s("imap.yandex.com", 993, Tls)), Some(s("pop.yandex.com", 995, Tls)), s("smtp.yandex.com", 465, Tls), AppPassword, Some("https://id.yandex.com/security/app-passwords"), "#FC3F1D", None),
        p("fastmail", "Fastmail", &["fastmail.com", "fastmail.fm"], Some(s("imap.fastmail.com", 993, Tls)), Some(s("pop.fastmail.com", 995, Tls)), s("smtp.fastmail.com", 465, Tls), AppPassword, Some("https://app.fastmail.com/settings/security/devicekeys"), "#0067B9", None),
        p("titan", "Titan Mail", &[], Some(s("imap.titan.email", 993, Tls)), Some(s("pop.titan.email", 995, Tls)), s("smtp.titan.email", 465, Tls), Password, None, "#1E5EFF", None),
        p("godaddy", "GoDaddy Email", &[], Some(s("imap.secureserver.net", 993, Tls)), Some(s("pop.secureserver.net", 995, Tls)), s("smtpout.secureserver.net", 465, Tls), Password, None, "#1BDBDB", None),
        p("ionos", "IONOS", &[], Some(s("imap.ionos.com", 993, Tls)), Some(s("pop.ionos.com", 995, Tls)), s("smtp.ionos.com", 465, Tls), Password, None, "#003D8F", None),
        p("umbler", "Umbler", &[], Some(s("imap.umbler.com", 993, Tls)), Some(s("pop.umbler.com", 995, Tls)), s("smtp.umbler.com", 587, Starttls), Password, None, "#1A73E8", None),
        p("mailcom", "Mail.com", &["mail.com", "email.com"], Some(s("imap.mail.com", 993, Tls)), Some(s("pop.mail.com", 995, Tls)), s("smtp.mail.com", 587, Starttls), Password, None, "#004788", None),
        p("hostgator", "HostGator", &[], Some(s("", 993, Tls)), Some(s("", 995, Tls)), s("", 465, Tls), Password, None, "#FFCF00", Some("Use mail.seudominio.com.br como servidor")),
        p("custom-imap", "IMAP / SMTP", &[], Some(s("", 993, Tls)), None, s("", 465, Tls), Password, None, "#5E3FEB", None),
        ProviderPreset { incoming_protocol: IncomingProtocol::Pop3, ..p("custom-pop3", "POP3 / SMTP", &[], None, Some(s("", 995, Tls)), s("", 465, Tls), Password, None, "#7C5CFF", None) },
    ]
}

pub fn find_by_domain(domain: &str) -> Option<ProviderPreset> {
    let d = domain.to_lowercase();
    presets().into_iter().find(|p| p.domains.contains(&d))
}

pub fn preset(id: &str) -> Option<ProviderPreset> {
    presets().into_iter().find(|p| p.id == id)
}

pub fn config_from_preset(pr: &ProviderPreset, email: &str) -> AccountConfig {
    let (proto, incoming) = match (&pr.imap, &pr.pop3) {
        (Some(i), _) if pr.incoming_protocol == IncomingProtocol::Imap => (IncomingProtocol::Imap, i.clone()),
        (_, Some(p)) => (IncomingProtocol::Pop3, p.clone()),
        (Some(i), None) => (IncomingProtocol::Imap, i.clone()),
        (None, None) => (IncomingProtocol::Imap, ServerConfig { host: String::new(), port: 993, security: Security::Tls }),
    };
    AccountConfig {
        name: email.split('@').next().unwrap_or("").to_string(),
        email: email.to_string(),
        username: email.to_string(),
        provider: pr.id.clone(),
        incoming_protocol: proto,
        incoming,
        smtp: pr.smtp.clone(),
        auth: pr.auth,
        color: Some(pr.color.clone()),
    }
}

/// Lê o XML de autoconfiguração (formato Thunderbird ISPDB).
pub fn parse_autoconfig(xml: &str, email: &str) -> Option<AccountConfig> {
    use quick_xml::events::Event;
    use quick_xml::Reader;
    let local = email.split('@').next().unwrap_or("");
    let domain = email.split('@').nth(1).unwrap_or("");
    #[derive(Default, Clone)]
    struct Srv {
        kind: String,
        typ: String,
        host: String,
        port: u16,
        socket: String,
        username: String,
    }
    let mut servers: Vec<Srv> = vec![];
    let mut cur: Option<Srv> = None;
    let mut tag = String::new();
    let mut rd = Reader::from_str(xml);
    rd.config_mut().trim_text(true);
    loop {
        match rd.read_event() {
            Ok(Event::Start(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).to_string();
                if name == "incomingServer" || name == "outgoingServer" {
                    let mut s = Srv { kind: name.clone(), ..Default::default() };
                    for a in e.attributes().flatten() {
                        if a.key.as_ref() == b"type" {
                            s.typ = String::from_utf8_lossy(&a.value).to_string();
                        }
                    }
                    cur = Some(s);
                }
                tag = name;
            }
            Ok(Event::Text(t)) => {
                if let Some(s) = cur.as_mut() {
                    let v = t.unescape().map(|c| c.to_string()).unwrap_or_default();
                    match tag.as_str() {
                        "hostname" => s.host = v,
                        "port" => s.port = v.parse().unwrap_or(0),
                        "socketType" => s.socket = v,
                        "username" => s.username = v,
                        _ => {}
                    }
                }
            }
            Ok(Event::End(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).to_string();
                if name == "incomingServer" || name == "outgoingServer" {
                    if let Some(s) = cur.take() {
                        servers.push(s);
                    }
                }
                tag.clear();
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
    }
    let sec = |s: &str| match s.to_uppercase().as_str() {
        "SSL" | "TLS" => Security::Tls,
        "STARTTLS" => Security::Starttls,
        _ => Security::None,
    };
    let fill = |u: &str| u.replace("%EMAILADDRESS%", email).replace("%EMAILLOCALPART%", local).replace("%EMAILDOMAIN%", domain);
    let inc = servers.iter().find(|s| s.kind == "incomingServer" && s.typ == "imap").or_else(|| servers.iter().find(|s| s.kind == "incomingServer" && s.typ == "pop3"))?;
    let out = servers.iter().find(|s| s.kind == "outgoingServer" && s.typ == "smtp")?;
    Some(AccountConfig {
        name: local.to_string(),
        email: email.to_string(),
        username: if inc.username.is_empty() { email.to_string() } else { fill(&inc.username) },
        provider: if inc.typ == "pop3" { "custom-pop3".into() } else { "custom-imap".into() },
        incoming_protocol: if inc.typ == "pop3" { IncomingProtocol::Pop3 } else { IncomingProtocol::Imap },
        incoming: ServerConfig { host: fill(&inc.host), port: inc.port, security: sec(&inc.socket) },
        smtp: ServerConfig { host: fill(&out.host), port: out.port, security: sec(&out.socket) },
        auth: AuthKind::Password,
        color: Some("#5E3FEB".into()),
    })
}

/// Configuração a partir do domínio: preset, ISPDB, autoconfig do domínio ou palpite.
pub async fn autoconfig(email: &str) -> Option<AccountConfig> {
    let domain = email.split('@').nth(1)?.trim().to_lowercase();
    if domain.is_empty() {
        return None;
    }
    if let Some(p) = find_by_domain(&domain) {
        return Some(config_from_preset(&p, email));
    }
    let urls = [
        format!("https://autoconfig.thunderbird.net/v1.1/{domain}"),
        format!("https://autoconfig.{domain}/mail/config-v1.1.xml?emailaddress={email}"),
        format!("https://{domain}/.well-known/autoconfig/mail/config-v1.1.xml"),
    ];
    for u in urls {
        if let Ok(xml) = super::http::get_text(&u).await {
            if let Some(mut c) = parse_autoconfig(&xml, email) {
                // Reconhece hospedagens conhecidas (ex.: Google Workspace) pelo servidor.
                if c.incoming.host.contains("gmail.com") || c.incoming.host.contains("googlemail") {
                    c.provider = "gmail".into();
                    c.auth = AuthKind::AppPassword;
                } else if c.incoming.host.contains("office365") || c.incoming.host.contains("outlook") {
                    c.provider = "office365".into();
                    c.auth = AuthKind::Oauth2;
                }
                return Some(c);
            }
        }
    }
    let mut c = config_from_preset(&preset("custom-imap").unwrap(), email);
    c.incoming.host = format!("imap.{domain}");
    c.smtp.host = format!("smtp.{domain}");
    Some(c)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn ispdb_parse() {
        let xml = r#"<clientConfig version="1.1"><emailProvider id="x"><domain>x.com</domain>
        <incomingServer type="imap"><hostname>imap.x.com</hostname><port>993</port><socketType>SSL</socketType><username>%EMAILADDRESS%</username></incomingServer>
        <outgoingServer type="smtp"><hostname>smtp.x.com</hostname><port>587</port><socketType>STARTTLS</socketType><username>%EMAILLOCALPART%</username></outgoingServer>
        </emailProvider></clientConfig>"#;
        let c = parse_autoconfig(xml, "ana@x.com").unwrap();
        assert_eq!(c.incoming.host, "imap.x.com");
        assert_eq!(c.incoming.security, Security::Tls);
        assert_eq!(c.smtp.port, 587);
        assert_eq!(c.smtp.security, Security::Starttls);
        assert_eq!(c.username, "ana@x.com");
    }
    #[test]
    fn domain_lookup() {
        assert_eq!(find_by_domain("GMAIL.com").unwrap().id, "gmail");
        assert_eq!(find_by_domain("hotmail.com.br").unwrap().id, "outlook");
        assert!(find_by_domain("example.org").is_none());
    }
}
