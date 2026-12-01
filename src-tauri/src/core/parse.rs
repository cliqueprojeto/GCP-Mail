//! Análise MIME, trechos, threads e categorias.
use base64::Engine;
use mail_parser::{HeaderValue, MessageParser, MimeHeaders, PartType};
use sha2::{Digest, Sha256};
use std::io::Write;

use super::types::{Address, Attachment};

/// Cabeçalhos e corpo extraídos de uma mensagem (ou de um trecho parcial dela).
#[derive(Debug, Clone, Default)]
pub struct Parsed {
    pub subject: String,
    pub from: Address,
    pub to: Vec<Address>,
    pub cc: Vec<Address>,
    pub bcc: Vec<Address>,
    pub reply_to: Vec<Address>,
    pub date: Option<String>,
    pub message_id: Option<String>,
    pub in_reply_to: Option<String>,
    pub references: Vec<String>,
    pub list_unsubscribe: Option<String>,
    pub list_id: Option<String>,
    pub precedence: Option<String>,
    pub snippet: String,
    pub html: Option<String>,
    pub text: Option<String>,
    pub attachments: Vec<Attachment>,
    pub has_attachments: bool,
    pub headers: Vec<(String, String)>,
}

fn conv_addr(a: Option<&mail_parser::Address>) -> Vec<Address> {
    let Some(a) = a else { return vec![] };
    a.iter()
        .filter_map(|x| {
            let email = x.address()?.trim().to_string();
            if email.is_empty() {
                return None;
            }
            let name = x.name().map(|n| n.trim().trim_matches('"').to_string()).filter(|n| !n.is_empty() && n != &email);
            Some(Address { name, email })
        })
        .collect()
}

fn text_list(v: &HeaderValue) -> Vec<String> {
    match v {
        HeaderValue::Text(t) => vec![t.to_string()],
        HeaderValue::TextList(l) => l.iter().map(|s| s.to_string()).collect(),
        _ => vec![],
    }
}

fn clean_id(s: &str) -> String {
    s.trim().trim_start_matches('<').trim_end_matches('>').to_string()
}

/// Remove tags HTML e entidades comuns, para trechos e busca.
pub fn html_to_text(html: &str) -> String {
    static RE_DROP: once_cell::sync::Lazy<regex::Regex> =
        once_cell::sync::Lazy::new(|| regex::Regex::new(r"(?is)<(script|style|head|title)[^>]*>.*?</(script|style|head|title)>").unwrap());
    static RE_BR: once_cell::sync::Lazy<regex::Regex> =
        once_cell::sync::Lazy::new(|| regex::Regex::new(r"(?i)<(br|/p|/div|/tr|/li|/h[1-6])\s*/?>").unwrap());
    static RE_TAG: once_cell::sync::Lazy<regex::Regex> = once_cell::sync::Lazy::new(|| regex::Regex::new(r"(?s)<[^>]*>").unwrap());
    let s = RE_DROP.replace_all(html, " ");
    let s = RE_BR.replace_all(&s, "\n");
    let s = RE_TAG.replace_all(&s, " ");
    s.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&zwnj;", "")
        .replace(['\u{200c}', '\u{034f}'], "")
}

/// Trecho curto em uma linha, sem linhas citadas.
pub fn make_snippet(text: &str, max: usize) -> String {
    let mut out = String::new();
    for line in text.lines() {
        let l = line.trim();
        if l.is_empty() || l.starts_with('>') {
            continue;
        }
        if (l.starts_with("Em ") || l.starts_with("On ") || l.starts_with("El ")) && (l.ends_with("escreveu:") || l.ends_with("wrote:") || l.ends_with("escribió:")) {
            break;
        }
        if !out.is_empty() {
            out.push(' ');
        }
        out.push_str(l);
        if out.chars().count() > max {
            break;
        }
    }
    let collapsed: String = out.split_whitespace().collect::<Vec<_>>().join(" ");
    if collapsed.chars().count() > max {
        let mut s: String = collapsed.chars().take(max).collect();
        s.push('…');
        s
    } else {
        collapsed
    }
}

/// Analisa bytes RFC 5322 (completos ou parciais).
pub fn parse_message(raw: &[u8], full: bool) -> Parsed {
    let mut p = Parsed::default();
    let Some(msg) = MessageParser::default().parse(raw) else {
        p.subject = String::from("(sem assunto)");
        return p;
    };
    p.subject = msg.subject().map(|s| s.trim().to_string()).unwrap_or_default();
    p.from = conv_addr(msg.from()).into_iter().next().unwrap_or_default();
    p.to = conv_addr(msg.to());
    p.cc = conv_addr(msg.cc());
    if full {
        p.bcc = conv_addr(msg.bcc());
        p.reply_to = conv_addr(msg.reply_to());
    }
    p.date = msg.date().and_then(|d| chrono::DateTime::from_timestamp(d.to_timestamp(), 0)).map(|d| d.to_rfc3339());
    p.message_id = msg.message_id().map(clean_id);
    p.in_reply_to = text_list(msg.in_reply_to()).first().map(|s| clean_id(s));
    p.references = text_list(msg.references()).iter().map(|s| clean_id(s)).collect();
    p.list_unsubscribe = msg.header_raw("List-Unsubscribe").map(|s| s.trim().to_string());
    p.list_id = msg.header_raw("List-Id").map(|s| s.trim().to_string());
    p.precedence = msg.header_raw("Precedence").map(|s| s.trim().to_lowercase());
    p.headers = msg.headers_raw().map(|(k, v)| (k.to_string(), v.trim().to_string())).collect();

    let text = msg.body_text(0).map(|s| s.to_string());
    let html = msg.body_html(0).map(|s| s.to_string());
    let base_text = match (&text, &html) {
        (Some(t), _) if !t.trim().is_empty() => t.clone(),
        (_, Some(h)) => html_to_text(h),
        _ => String::new(),
    };
    p.snippet = make_snippet(&base_text, 220);

    let atts: Vec<_> = msg.attachments().enumerate().map(|(i, part)| attachment_info(i, part)).collect();
    p.has_attachments = atts.iter().any(|a| !a.inline);
    if full {
        // Reescreve imagens cid: para data: URLs.
        if let Some(mut h) = html.clone() {
            for (i, part) in msg.attachments().enumerate() {
                if let Some(cid) = &atts[i].content_id {
                    if h.contains(&format!("cid:{cid}")) {
                        let data = base64::engine::general_purpose::STANDARD.encode(part.contents());
                        h = h.replace(&format!("cid:{cid}"), &format!("data:{};base64,{}", atts[i].mime, data));
                    }
                }
            }
            p.html = Some(h);
        }
        p.text = text.or_else(|| html.as_ref().map(|h| html_to_text(h)));
        p.attachments = atts;
    } else {
        p.attachments = atts;
    }
    p
}

fn attachment_info(i: usize, part: &mail_parser::MessagePart<'_>) -> Attachment {
    let mime = part.content_type().map(|c| format!("{}/{}", c.ctype(), c.subtype().unwrap_or("octet-stream")))
        .unwrap_or_else(|| "application/octet-stream".into());
    let disposition_inline = part.content_disposition().is_some_and(|d| d.ctype().eq_ignore_ascii_case("inline"));
    let cid = part.content_id().map(clean_id);
    let inline = cid.is_some() && (disposition_inline || part.content_disposition().is_none());
    let filename = part.attachment_name().map(str::to_owned).unwrap_or_else(|| match &part.body {
        PartType::Message(m) => format!("{}.eml", m.subject().unwrap_or("mensagem")),
        _ => format!("anexo-{}", i + 1),
    });
    Attachment { index: i as u32, filename, mime, size: part.contents().len() as u32, content_id: cid, inline }
}

pub fn append_attachments<W: std::io::Write + std::io::Seek>(
    writer: &mut zip::ZipWriter<W>, raw: &[u8], used: &mut std::collections::HashSet<String>,
) -> Result<usize, String> {
    let msg = MessageParser::default().parse(raw).ok_or("Mensagem inválida")?;
    let mut count = 0;
    for (i, part) in msg.attachments().enumerate() {
        let a = attachment_info(i, part);
        if a.inline { continue; }
        let name: String = a.filename.chars().map(|c| {
            if c.is_control() || "/\\:*?\"<>|".contains(c) { '_' } else { c }
        }).take(180).collect();
        let safe = name.trim_matches([' ', '.']);
        let safe = if safe.is_empty() { "anexo" } else { safe };
        let (stem, ext) = safe.rsplit_once('.').map_or((safe, ""), |(s, _)| (s, &safe[s.len()..]));
        let mut candidate = safe.to_string();
        let mut n = 2;
        while !used.insert(candidate.to_lowercase()) {
            candidate = format!("{stem} ({n}){ext}");
            n += 1;
        }
        writer.start_file(candidate, zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated).compression_level(Some(3)).large_file(true))
            .map_err(|e| e.to_string())?;
        let bytes = match &part.body { PartType::Message(m) => m.raw_message(), _ => part.contents() };
        writer.write_all(bytes).map_err(|e| e.to_string())?;
        count += 1;
    }
    Ok(count)
}

/// Conteúdo binário do anexo `index`.
pub fn attachment_bytes(raw: &[u8], index: u32) -> Option<Vec<u8>> {
    let msg = MessageParser::default().parse(raw)?;
    let part = msg.attachments().nth(index as usize)?;
    if let PartType::Message(m) = &part.body {
        return Some(m.raw_message().to_vec());
    }
    Some(part.contents().to_vec())
}

/// Assunto normalizado sem prefixos de resposta/encaminhamento.
pub fn normalize_subject(s: &str) -> String {
    static RE: once_cell::sync::Lazy<regex::Regex> =
        once_cell::sync::Lazy::new(|| regex::Regex::new(r"(?i)^\s*((re|res|fw|fwd|enc|rv|tr|aw|wg|sv|ref)\s*(\[\d+\])?\s*:\s*)+").unwrap());
    let mut out = s.to_string();
    loop {
        let n = RE.replace(&out, "").to_string();
        if n == out {
            break;
        }
        out = n;
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ").to_lowercase()
}

fn short_hash(s: &str) -> String {
    let d = Sha256::digest(s.as_bytes());
    d.iter().take(8).map(|b| format!("{b:02x}")).collect()
}

/// Identificador de conversa: raiz de References/In-Reply-To, o próprio Message-ID
/// (para a mensagem inicial) ou, sem cabeçalhos, assunto normalizado + participantes.
pub fn thread_id(p: &Parsed, account_id: &str) -> String {
    let root = p.references.first().cloned().or_else(|| p.in_reply_to.clone()).or_else(|| p.message_id.clone());
    if let Some(root) = root.filter(|r| !r.is_empty()) {
        return format!("t-{}", short_hash(&format!("{account_id}|{root}")));
    }
    let mut people: Vec<String> = vec![p.from.email.to_lowercase()];
    people.extend(p.to.iter().map(|a| a.email.to_lowercase()));
    people.sort();
    people.dedup();
    let subj = normalize_subject(&p.subject);
    let key = if subj.is_empty() { people.join(",") } else { format!("{subj}|{}", people.join(",")) };
    format!("s-{}", short_hash(&format!("{account_id}|{key}")))
}

/// Dados mínimos para classificação (também usados por regras).
pub struct ClassifyInput<'a> {
    pub from: &'a str,
    pub to: &'a str,
    pub subject: &'a str,
    pub body: &'a str,
    pub list_unsubscribe: Option<&'a str>,
    pub list_id: Option<&'a str>,
    pub precedence: Option<&'a str>,
}

/// Categoria embutida (principal, promocoes, social, atualizacoes, foruns).
pub fn builtin_category(c: &ClassifyInput) -> &'static str {
    let from = c.from.to_lowercase();
    let subj = c.subject.to_lowercase();
    let domain = from.split('@').nth(1).unwrap_or("");
    const SOCIAL: &[&str] = &[
        "facebookmail.com", "facebook.com", "linkedin.com", "instagram.com", "x.com", "twitter.com", "tiktok.com", "pinterest.com",
        "youtube.com", "reddit.com", "redditmail.com", "threads.net", "discord.com", "whatsapp.com", "telegram.org", "snapchat.com", "quora.com", "medium.com",
    ];
    if SOCIAL.iter().any(|d| domain == *d || domain.ends_with(&format!(".{d}"))) {
        return "social";
    }
    if domain.contains("googlegroups.com") || from.contains("groups.google") || (c.list_id.is_some() && c.list_unsubscribe.is_none()) {
        return "foruns";
    }
    const PROMO: &[&str] = &[
        "oferta", "promo", "desconto", "% off", "off ", "black friday", "cupom", "liquida", "frete grátis", "frete gratis", "sale", "deal", "newsletter",
        "oferta", "descuento", "rebaja", "só hoje", "so hoje", "últimas horas", "ultimas horas", "imperdível", "aproveite", "compre", "coupon", "% de desconto",
    ];
    let promo_words = PROMO.iter().any(|w| subj.contains(w));
    let bulk = matches!(c.precedence, Some(p) if p.contains("bulk") || p.contains("list"));
    let marketing_sender = from.starts_with("marketing") || from.starts_with("news") || from.starts_with("promo") || from.starts_with("ofertas") || domain.starts_with("mail.") || domain.starts_with("email.") || domain.starts_with("news.") || domain.starts_with("e.") || domain.starts_with("em.");
    const UPDATE: &[&str] = &[
        "pedido", "order", "recibo", "receipt", "fatura", "invoice", "boleto", "pagamento", "payment", "nota fiscal", "nf-e", "entrega", "enviado", "shipped",
        "rastreio", "tracking", "senha", "password", "código de verificação", "verification code", "login", "segurança", "security", "alerta", "alert",
        "confirmação", "confirmation", "assinatura", "subscription", "extrato", "statement", "factura", "pedido", "reserva", "booking", "lembrete", "reminder",
    ];
    let noreply = from.starts_with("no-reply") || from.starts_with("noreply") || from.starts_with("nao-responda") || from.starts_with("naoresponda") || from.starts_with("notifica") || from.starts_with("notification") || from.starts_with("alert") || from.starts_with("info@") || from.starts_with("donotreply") || from.starts_with("do-not-reply");
    let update_words = UPDATE.iter().any(|w| subj.contains(w));
    if c.list_unsubscribe.is_some() && (promo_words || marketing_sender || bulk) {
        return "promocoes";
    }
    if noreply {
        return if promo_words { "promocoes" } else { "atualizacoes" };
    }
    if c.list_unsubscribe.is_some() {
        return if update_words { "atualizacoes" } else { "promocoes" };
    }
    if bulk {
        return if promo_words || marketing_sender { "promocoes" } else { "atualizacoes" };
    }
    "principal"
}

fn field(c: &ClassifyInput, name: &str) -> String {
    match name {
        "from" => c.from.to_lowercase(),
        "to" => c.to.to_lowercase(),
        "domain" => c.from.split('@').nth(1).unwrap_or("").to_lowercase(),
        "subject" => c.subject.to_lowercase(),
        "body" => c.body.to_lowercase(),
        "header" => format!("{} {} {}", c.list_unsubscribe.unwrap_or(""), c.list_id.unwrap_or(""), c.precedence.unwrap_or("")).to_lowercase(),
        _ => String::new(),
    }
}

/// Resultado da aplicação das categorias e regras do usuário.
#[derive(Debug, Default, Clone)]
pub struct RuleOutcome {
    pub category: Option<String>,
    pub tags: Vec<String>,
    pub star: bool,
    pub read: bool,
    pub archive: bool,
    pub folders: Vec<(String, String)>,
}

/// Aplica documentos `categories` (com `match`) e `rules`.
pub fn apply_user_rules(c: &ClassifyInput, categories: &[serde_json::Value], rules: &[serde_json::Value]) -> RuleOutcome {
    let mut out = RuleOutcome::default();
    let mut cats: Vec<&serde_json::Value> = categories.iter().filter(|c| c.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true)).collect();
    cats.sort_by_key(|c| c.get("order").and_then(|v| v.as_i64()).unwrap_or(0));
    'cat: for cat in cats {
        let Some(matches) = cat.get("match").and_then(|m| m.as_array()) else { continue };
        for m in matches {
            let f = m.get("field").and_then(|v| v.as_str()).unwrap_or("");
            let needle = m.get("contains").and_then(|v| v.as_str()).unwrap_or("").trim().to_lowercase();
            if !needle.is_empty() && field(c, f).contains(&needle) {
                out.category = cat.get("id").and_then(|v| v.as_str()).map(|s| s.to_string());
                break 'cat;
            }
        }
    }
    for rule in rules {
        if !rule.get("enabled").and_then(|v| v.as_bool()).unwrap_or(true) {
            continue;
        }
        let conds = rule.get("conditions").and_then(|v| v.as_array()).cloned().unwrap_or_default();
        if conds.is_empty() {
            continue;
        }
        let all = rule.get("matchAll").and_then(|v| v.as_bool()).unwrap_or(true);
        let results: Vec<bool> = conds
            .iter()
            .map(|cd| {
                let f = field(c, cd.get("field").and_then(|v| v.as_str()).unwrap_or(""));
                let v = cd.get("value").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                if v.is_empty() {
                    return false;
                }
                match cd.get("op").and_then(|v| v.as_str()).unwrap_or("contains") {
                    "equals" => f.trim() == v.trim(),
                    "startsWith" => f.starts_with(&v),
                    _ => f.contains(&v),
                }
            })
            .collect();
        let hit = if all { results.iter().all(|b| *b) } else { results.iter().any(|b| *b) };
        if !hit {
            continue;
        }
        for a in rule.get("actions").and_then(|v| v.as_array()).cloned().unwrap_or_default() {
            let val = a.get("value").and_then(|v| v.as_str()).map(|s| s.to_string());
            match a.get("type").and_then(|v| v.as_str()).unwrap_or("") {
                "category" => {
                    if let Some(v) = val {
                        out.category = Some(v)
                    }
                }
                "tag" => {
                    if let Some(v) = val {
                        if !out.tags.contains(&v) {
                            out.tags.push(v)
                        }
                    }
                }
                "star" => out.star = true,
                "read" => out.read = true,
                "archive" => out.archive = true,
                "folder" => {
                    if let (Some(account), Some(path)) = (a.get("accountId").and_then(|v| v.as_str()), val) {
                        if !account.is_empty() && !path.trim().is_empty() {
                            out.folders.push((account.to_owned(), path));
                        }
                    }
                }
                _ => {}
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zip_keeps_duplicate_attachments_and_decodes_recipients() {
        let raw = b"From: Alice <a@example.test>\r\nTo: b@example.test\r\nCc: c@example.test\r\nBcc: d@example.test\r\nReply-To: e@example.test\r\nMIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary=part\r\n\r\n--part\r\nContent-Type: text/plain\r\n\r\nBody\r\n--part\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename=report.txt\r\n\r\nreport\r\n--part--\r\n";
        let parsed = parse_message(raw, true);
        assert_eq!(parsed.bcc[0].email, "d@example.test");
        assert_eq!(parsed.reply_to[0].email, "e@example.test");
        assert!(parse_message(b"To: b@example.test\r\n\r\nbody", true).bcc.is_empty());
        let mut writer = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        let mut used = std::collections::HashSet::new();
        assert_eq!(append_attachments(&mut writer, raw, &mut used).unwrap(), 1);
        assert_eq!(append_attachments(&mut writer, raw, &mut used).unwrap(), 1);
        let mut zip = zip::ZipArchive::new(writer.finish().unwrap()).unwrap();
        assert_eq!(zip.len(), 2);
        for name in ["report.txt", "report (2).txt"] {
            let mut entry = zip.by_name(name).unwrap();
            assert_eq!(entry.compression(), zip::CompressionMethod::Deflated);
            let mut contents = String::new();
            std::io::Read::read_to_string(&mut entry, &mut contents).unwrap();
            assert_eq!(contents.trim(), "report");
        }
    }

    #[test]
    fn threads_follow_references() {
        let a = parse_message(b"From: a@x.com\r\nSubject: Oi\r\nMessage-ID: <root@x>\r\n\r\nx", false);
        let b = parse_message(b"From: b@x.com\r\nSubject: Re: Oi\r\nMessage-ID: <r1@x>\r\nIn-Reply-To: <root@x>\r\n\r\nx", false);
        let c = parse_message(b"From: a@x.com\r\nSubject: Re: Oi\r\nMessage-ID: <r2@x>\r\nIn-Reply-To: <r1@x>\r\nReferences: <root@x> <r1@x>\r\n\r\nx", false);
        let t = thread_id(&a, "acc");
        assert_eq!(t, thread_id(&b, "acc"));
        assert_eq!(t, thread_id(&c, "acc"));
    }

    #[test]
    fn subject_normalization() {
        assert_eq!(normalize_subject("RES: Re: FWD: Projeto  Cultural"), "projeto cultural");
        assert_eq!(normalize_subject("ENC: RV: TR: Olá"), "olá");
    }

    #[test]
    fn parses_encoded_words_and_qp() {
        let raw = b"From: =?UTF-8?B?Sm/Do28gU2lsdmE=?= <joao@exemplo.com.br>\r\nTo: ana@exemplo.com\r\nSubject: =?UTF-8?Q?Reuni=C3=A3o_de_produ=C3=A7=C3=A3o?=\r\nDate: Wed, 01 Jan 2025 10:00:00 -0300\r\nMessage-ID: <abc@exemplo.com.br>\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\nOl=C3=A1, tudo bem? A reuni=C3=A3o ser=C3=A1 amanh=C3=A3.\r\n\r\n> citado\r\n";
        let p = parse_message(raw, true);
        assert_eq!(p.subject, "Reunião de produção");
        assert_eq!(p.from.name.as_deref(), Some("João Silva"));
        assert_eq!(p.from.email, "joao@exemplo.com.br");
        assert_eq!(p.snippet, "Olá, tudo bem? A reunião será amanhã.");
        assert_eq!(p.message_id.as_deref(), Some("abc@exemplo.com.br"));
        assert!(p.date.unwrap().starts_with("2025-01-01T13:00:00"));
    }

    #[test]
    fn parses_latin1_and_html_alternative() {
        let raw = b"From: Loja <ofertas@mail.loja.com>\r\nSubject: =?ISO-8859-1?Q?Promo=E7=E3o_imperd=EDvel?=\r\nList-Unsubscribe: <mailto:sair@loja.com>\r\nMIME-Version: 1.0\r\nContent-Type: multipart/alternative; boundary=\"b1\"\r\n\r\n--b1\r\nContent-Type: text/html; charset=ISO-8859-1\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n<html><head><style>p{}</style></head><body><p>Descontos at=E9 50%</p></body></html>\r\n--b1--\r\n";
        let p = parse_message(raw, true);
        assert_eq!(p.subject, "Promoção imperdível");
        assert!(p.snippet.contains("Descontos até 50%"), "{}", p.snippet);
        let c = ClassifyInput { from: &p.from.email, to: "", subject: &p.subject, body: "", list_unsubscribe: p.list_unsubscribe.as_deref(), list_id: None, precedence: None };
        assert_eq!(builtin_category(&c), "promocoes");
    }

    #[test]
    fn inline_images_become_data_urls() {
        let raw = b"From: a@b.com\r\nSubject: img\r\nMIME-Version: 1.0\r\nContent-Type: multipart/related; boundary=\"r\"\r\n\r\n--r\r\nContent-Type: text/html; charset=UTF-8\r\n\r\n<p>Logo <img src=\"cid:logo@x\"></p>\r\n--r\r\nContent-Type: image/png\r\nContent-ID: <logo@x>\r\nContent-Transfer-Encoding: base64\r\n\r\niVBORw0KGgo=\r\n--r--\r\n";
        let p = parse_message(raw, true);
        assert!(p.html.unwrap().contains("data:image/png;base64,iVBORw0KGgo="));
        assert!(!p.has_attachments);
        assert_eq!(p.attachments.len(), 1);
        assert!(p.attachments[0].inline);
    }

    #[test]
    fn categories() {
        let mk = |from: &'static str, subj: &'static str, unsub: Option<&'static str>| ClassifyInput { from, to: "", subject: subj, body: "", list_unsubscribe: unsub, list_id: None, precedence: None };
        assert_eq!(builtin_category(&mk("notifications@linkedin.com", "Nova conexão", None)), "social");
        assert_eq!(builtin_category(&mk("no-reply@banco.com.br", "Sua fatura chegou", None)), "atualizacoes");
        assert_eq!(builtin_category(&mk("maria@gmail.com", "Projeto cultural", None)), "principal");
        assert_eq!(builtin_category(&mk("news@loja.com", "Black Friday 70% off", Some("<x>"))), "promocoes");
    }

    #[test]
    fn user_rules() {
        let c = ClassifyInput { from: "edital@cultura.gov.br", to: "", subject: "Resultado do edital", body: "", list_unsubscribe: None, list_id: None, precedence: None };
        let cats = vec![serde_json::json!({"id":"editais","enabled":true,"order":1,"match":[{"field":"domain","contains":"gov.br"}]})];
        let rules = vec![serde_json::json!({"id":"r1","enabled":true,"matchAll":true,"conditions":[{"field":"subject","op":"contains","value":"edital"}],"actions":[{"type":"tag","value":"t-edital"},{"type":"star"}]})];
        let o = apply_user_rules(&c, &cats, &rules);
        assert_eq!(o.category.as_deref(), Some("editais"));
        assert_eq!(o.tags, vec!["t-edital".to_string()]);
        assert!(o.star);
    }
}
