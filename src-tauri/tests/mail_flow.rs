//! Fluxo completo contra um servidor IMAP/SMTP/POP3 local com TLS.
use std::io::{BufRead, BufReader};
use std::process::{Child, Command, Stdio};
use std::sync::Arc;

use gcp_mail_lib::core::db::Db;
use gcp_mail_lib::core::engine::Core;
use gcp_mail_lib::core::secrets::Secrets;
use gcp_mail_lib::core::types::*;

struct Fixture {
    child: Child,
    imap: u16,
    smtp: u16,
    pop3: u16,
    imap_st: u16,
    smtp_st: u16,
    dir: std::path::PathBuf,
}

impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = self.child.kill();
    }
}

fn start() -> Fixture {
    let dir = std::env::temp_dir().join(format!("gcp-fixture-{}", uuid::Uuid::new_v4().simple()));
    let script = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/fixture/mailserver.py");
    let mut child = Command::new("python3").arg(script).arg(&dir).stdin(Stdio::piped()).stdout(Stdio::piped()).spawn().expect("python3");
    let mut line = String::new();
    BufReader::new(child.stdout.take().unwrap()).read_line(&mut line).unwrap();
    let v: serde_json::Value = serde_json::from_str(&line).expect("fixture json");
    std::env::set_var("GCP_MAIL_EXTRA_CA", v["ca"].as_str().unwrap());
    Fixture { child, imap: v["imap"].as_u64().unwrap() as u16, smtp: v["smtp"].as_u64().unwrap() as u16, pop3: v["pop3"].as_u64().unwrap() as u16, imap_st: v["imap_starttls"].as_u64().unwrap() as u16, smtp_st: v["smtp_starttls"].as_u64().unwrap() as u16, dir }
}

fn cfg(f: &Fixture, proto: IncomingProtocol) -> AccountConfig {
    AccountConfig {
        name: "Ana Teste".into(),
        email: "ana@localhost".into(),
        username: "ana@localhost".into(),
        provider: if proto == IncomingProtocol::Imap { "custom-imap".into() } else { "custom-pop3".into() },
        incoming_protocol: proto,
        incoming: ServerConfig { host: "localhost".into(), port: if proto == IncomingProtocol::Imap { f.imap } else { f.pop3 }, security: Security::Tls },
        smtp: ServerConfig { host: "localhost".into(), port: f.smtp, security: Security::Tls },
        auth: AuthKind::Password,
        color: None,
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn full_mail_flow() {
    let f = start();
    let events: Arc<std::sync::Mutex<Vec<String>>> = Arc::default();
    let ev = events.clone();
    let core = Core::new(Db::memory(), Secrets::memory(), Arc::new(move |name: &str, _v| ev.lock().unwrap().push(name.to_string())));

    // Teste de conexão: sucesso e senha errada.
    let ok = core.test_account(&cfg(&f, IncomingProtocol::Imap), "senha-certa").await;
    assert!(ok.ok, "{ok:?}");
    assert!(ok.steps.iter().any(|s| s.step == "smtp" && s.ok));
    assert_eq!(ok.folders, Some(4));
    let bad = core.test_account(&cfg(&f, IncomingProtocol::Imap), "errada").await;
    assert!(!bad.ok);
    assert_eq!(bad.error_code.as_deref(), Some("auth-failed"), "{bad:?}");
    // STARTTLS em IMAP e SMTP
    let mut st = cfg(&f, IncomingProtocol::Imap);
    st.incoming = ServerConfig { host: "localhost".into(), port: f.imap_st, security: Security::Starttls };
    st.smtp = ServerConfig { host: "localhost".into(), port: f.smtp_st, security: Security::Starttls };
    let str_ = core.test_account(&st, "senha-certa").await;
    assert!(str_.ok, "{str_:?}");
    assert!(str_.steps.iter().any(|s| s.step == "tls" && s.detail.as_deref() == Some("STARTTLS")));
    // Porta errada -> recusada
    let mut refused = cfg(&f, IncomingProtocol::Imap);
    refused.incoming.port = 1;
    let r = core.test_account(&refused, "senha-certa").await;
    assert_eq!(r.error_code.as_deref(), Some("refused"), "{r:?}");

    // Conta + sincronização
    let acc = core.add_account(cfg(&f, IncomingProtocol::Imap), "senha-certa").unwrap();
    let rep = core.sync_account(&acc.id, None, 200).await;
    assert!(rep.ok, "{rep:?}");
    assert_eq!(rep.new_messages, 3);
    let inbox = core.db.query(&MessageQuery::default()).unwrap();
    assert_eq!(inbox.len(), 3);
    let promo = inbox.iter().find(|m| m.subject.starts_with("Black")).unwrap();
    assert_eq!(promo.category, "promocoes");
    let orc = inbox.iter().find(|m| m.subject == "Orçamento do festival").unwrap();
    assert!(orc.has_attachments, "bodystructure detecta anexo");
    assert!(orc.seen);
    assert_eq!(orc.snippet, "Segue o orçamento.");
    let reuniao = inbox.iter().find(|m| m.subject == "Reunião do projeto").unwrap();
    assert_eq!(reuniao.category, "principal");
    assert!(!reuniao.thread_id.is_empty());
    assert_eq!(reuniao.from.name.as_deref(), Some("Maria"));
    let folders = core.db.folders(&acc.id).unwrap();
    assert!(folders.iter().any(|f| f.role == "sent" && f.path == "Sent"));
    assert!(folders.iter().any(|f| f.role == "archive"));

    // Sincronização incremental sem novidades
    let rep2 = core.sync_account(&acc.id, None, 200).await;
    assert_eq!(rep2.new_messages, 0);

    // Corpo completo + anexo
    let full = core.get_message(&orc.id).await.unwrap();
    assert!(full.html.unwrap().contains("<b>orçamento</b>"));
    assert!(full.text.unwrap().contains("Segue o orçamento"));
    assert_eq!(full.attachments.len(), 1);
    assert_eq!(full.attachments[0].filename, "orcamento.pdf");
    let (pdf, name) = core.attachment(&orc.id, 0).await.unwrap();
    assert!(pdf.starts_with(b"%PDF-1.4"));
    assert_eq!(name, "orcamento.pdf");

    // Flags: ida e volta pelo servidor
    core.set_flags(std::slice::from_ref(&reuniao.id), Some(true), Some(true)).await.unwrap();
    let rep3 = core.sync_account(&acc.id, None, 200).await;
    assert!(rep3.ok);
    let m = core.db.summary(&reuniao.id).unwrap();
    assert!(m.seen && m.flagged, "flags confirmadas pelo servidor");
    assert_eq!(core.db.query(&MessageQuery { folder_role: Some("flagged".into()), ..Default::default() }).unwrap().len(), 1);

    // Arquivar um e-mail adiado encerra o adiamento e mantém a mensagem no arquivo.
    core.db.update_local(std::slice::from_ref(&promo.id), &LocalPatch {
        snoozed_until: Some(Some("2999-01-01T00:00:00Z".into())), ..Default::default()
    }).unwrap();
    core.move_messages(std::slice::from_ref(&promo.id), "archive").await.unwrap();
    assert!(core.db.summary(&promo.id).is_err());
    core.sync_account(&acc.id, None, 200).await;
    let arch = core.db.query(&MessageQuery { folder_role: Some("archive".into()), ..Default::default() }).unwrap();
    assert_eq!(arch.len(), 1);
    assert_eq!(arch[0].subject, "Black Friday: 70% off");
    assert!(arch[0].snoozed_until.is_none());
    assert!(core.db.query(&MessageQuery { snoozed: Some(true), ..Default::default() }).unwrap().is_empty());

    // Busca no servidor
    let n = core.server_search(&acc.id, "festival").await.unwrap();
    assert!(n >= 1);
    assert_eq!(core.db.query(&MessageQuery { text: Some("festival".into()), ..Default::default() }).unwrap().len(), 1);

    // "Buscar mais antigas no servidor": outra instalação que só baixou a mensagem mais nova da caixa de entrada
    let core2 = Core::new(Db::memory(), Secrets::memory(), Arc::new(|_: &str, _v| {}));
    let acc2 = core2.add_account(cfg(&f, IncomingProtocol::Imap), "senha-certa").unwrap();
    assert!(core2.sync_account(&acc2.id, Some("INBOX".into()), 1).await.ok);
    assert_eq!(core2.db.query(&MessageQuery::default()).unwrap().len(), 1);
    let older = core2.fetch_older(&acc2.id, None, Some("inbox".into()), 200).await.unwrap();
    assert!(older >= 1, "trouxe mensagens mais antigas");
    assert_eq!(core2.db.query(&MessageQuery::default()).unwrap().len() as u32, older + 1);
    assert_eq!(core2.fetch_older(&acc2.id, None, Some("inbox".into()), 200).await.unwrap(), 0, "nada mais antigo");

    // Regra com destino vinculado a uma conta, aplicada a novas mensagens da entrada.
    let routing = Core::new(Db::memory(), Secrets::memory(), Arc::new(|_: &str, _v| {}));
    let route_acc = routing.add_account(cfg(&f, IncomingProtocol::Imap), "senha-certa").unwrap();
    routing.db.doc_put("rules", &serde_json::json!({
        "id": "route", "name": "Reuniões", "enabled": true, "matchAll": true,
        "conditions": [{"field": "subject", "op": "contains", "value": "Reunião do projeto"}],
        "actions": [{"type": "folder", "accountId": route_acc.id, "value": "Archive"}, {"type": "tag", "value": "meeting"}]
    })).unwrap();
    assert!(routing.sync_account(&route_acc.id, Some("INBOX".into()), 200).await.ok);
    let routed = routing.db.query(&MessageQuery { folder: Some("Archive".into()), ..Default::default() }).unwrap();
    let meeting = routed.iter().find(|m| m.subject == "Reunião do projeto").expect("mensagem movida e sincronizada no destino");
    assert!(meeting.tags.contains(&"meeting".to_string()));
    assert!(!routing.db.query(&MessageQuery::default()).unwrap().iter().any(|m| m.subject == "Reunião do projeto"));
    // Restaura a mensagem para o restante do fluxo do servidor de teste.
    routing.db.doc_delete("rules", "route").unwrap();
    routing.move_messages(std::slice::from_ref(&meeting.id), "inbox").await.unwrap();

    // Envio com imagem inline + anexo + resposta
    let png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    let out = OutgoingMail {
        account_id: acc.id.clone(),
        to: vec![Address { name: Some("João".into()), email: "joao@exemplo.com.br".into() }],
        cc: Some(vec![Address { name: None, email: "cc@exemplo.com".into() }]),
        bcc: Some(vec![Address { name: None, email: "oculto@exemplo.com".into() }]),
        subject: "Re: Orçamento do festival".into(),
        html: "<p>Obrigada!</p><img src=\"cid:logo1\">".into(),
        text: "Obrigada!".into(),
        attachments: Some(vec![
            OutgoingAttachment { filename: "logo.png".into(), mime: "image/png".into(), data: png.into(), content_id: Some("logo1".into()), inline: Some(true) },
            OutgoingAttachment { filename: "planilha.csv".into(), mime: "text/csv".into(), data: "YSxiCjEsMgo=".into(), content_id: None, inline: None },
        ]),
        in_reply_to: orc.message_id.clone(),
        references: orc.message_id.clone().map(|m| vec![m]),
        headers: Some([("List-Unsubscribe".to_string(), "<mailto:sair@localhost>".to_string())].into_iter().collect()),
        save_to_sent: None,
    };
    let sr = core.send(&out).await;
    assert!(sr.ok, "{sr:?}");
    let eml = std::fs::read(f.dir.join("smtp-1.eml")).unwrap();
    let rcpt = std::fs::read_to_string(f.dir.join("smtp-1.rcpt")).unwrap();
    assert!(rcpt.contains("oculto@exemplo.com"), "bcc é destinatário do envelope");
    let s = String::from_utf8_lossy(&eml);
    assert!(!s.contains("oculto@exemplo.com"), "bcc não aparece no cabeçalho");
    assert!(s.contains("multipart/mixed") && s.contains("multipart/related") && s.contains("multipart/alternative"), "{s}");
    assert!(s.contains("Content-ID: <logo1>"));
    assert!(s.contains("In-Reply-To: <m2@fixture>"));
    assert!(s.contains("List-Unsubscribe: <mailto:sair@localhost>"));
    let parsed = gcp_mail_lib::core::parse::parse_message(&eml, true);
    assert_eq!(parsed.subject, "Re: Orçamento do festival");
    assert!(parsed.html.unwrap().contains("data:image/png;base64"));
    assert_eq!(parsed.attachments.iter().filter(|a| !a.inline).count(), 1);
    // Cópia em Enviados (APPEND)
    core.sync_account(&acc.id, Some("Sent".into()), 50).await;
    let sent = core.db.query(&MessageQuery { folder_role: Some("sent".into()), ..Default::default() }).unwrap();
    assert_eq!(sent.len(), 1);
    assert!(sent[0].seen);
    // Mesma conversa que a original (References).
    let orig_thread = core.db.summary(&orc.id).unwrap().thread_id;
    assert!(core.db.summary(&orc.id).unwrap().answered);
    assert_eq!(sent[0].thread_id, orig_thread, "resposta na mesma conversa");
    let thread = core.db.query(&MessageQuery { thread_id: Some(orig_thread.clone()), ..Default::default() }).unwrap();
    assert_eq!(thread.len(), 2, "conversa atravessa Entrada e Enviados");

    // Senha SMTP errada no envio -> auth-failed
    core.update_account(core.db.account(&acc.id).unwrap(), Some("errada".into())).await.unwrap();
    let sr2 = core.send(&out).await;
    assert!(!sr2.ok);
    assert_eq!(sr2.error_code.as_deref(), Some("auth-failed"), "{sr2:?}");

    // POP3
    let pacc = core.add_account(cfg(&f, IncomingProtocol::Pop3), "senha-certa").unwrap();
    let pt = core.test_account(&cfg(&f, IncomingProtocol::Pop3), "senha-certa").await;
    assert!(pt.ok, "{pt:?}");
    let pr = core.sync_account(&pacc.id, None, 100).await;
    assert!(pr.ok, "{pr:?}");
    assert_eq!(pr.new_messages, 2);
    let pmsgs = core.db.query(&MessageQuery { account_ids: Some(vec![pacc.id.clone()]), ..Default::default() }).unwrap();
    assert_eq!(pmsgs.len(), 2);
    let second = pmsgs.iter().find(|m| m.subject == "Segunda POP").unwrap();
    let pfull = core.get_message(&second.id).await.unwrap();
    assert!(pfull.text.unwrap().contains(".linha com ponto"), "dot-unstuffing");
    let pr2 = core.sync_account(&pacc.id, None, 100).await;
    assert_eq!(pr2.new_messages, 0, "UIDL evita duplicatas");
    core.move_messages(std::slice::from_ref(&second.id), "trash").await.unwrap();
    assert_eq!(core.db.query(&MessageQuery { account_ids: Some(vec![pacc.id.clone()]), folder_role: Some("trash".into()), ..Default::default() }).unwrap().len(), 1);
    assert_eq!(core.sync_account(&pacc.id, None, 100).await.new_messages, 0);

    assert!(events.lock().unwrap().iter().any(|e| e == "sync-progress"));
    core.remove_account(&acc.id).await.unwrap();
    assert!(core.db.query(&MessageQuery { account_ids: Some(vec![acc.id.clone()]), ..Default::default() }).unwrap().is_empty());
}

