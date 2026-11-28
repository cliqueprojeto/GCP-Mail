//! Cliente POP3 mínimo (mantém as mensagens no servidor; nunca usa DELE).
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};

use super::net::{auth_error, tcp_connect, tls_wrap, with_timeout, MResult, MailError, Stream};
use super::types::*;

pub struct Pop3 {
    io: BufReader<Stream>,
}

impl Pop3 {
    async fn line(&mut self) -> MResult<String> {
        let mut l = String::new();
        let n = with_timeout("pop3", self.io.read_line(&mut l)).await?.map_err(|e| super::net::io_error(&e, "pop3"))?;
        if n == 0 {
            return Err(MailError::new("unknown", "POP3: conexão encerrada"));
        }
        Ok(l.trim_end_matches(['\r', '\n']).to_string())
    }

    async fn cmd(&mut self, c: &str) -> MResult<String> {
        self.io.get_mut().write_all(format!("{c}\r\n").as_bytes()).await.map_err(|e| super::net::io_error(&e, "pop3"))?;
        self.io.get_mut().flush().await.map_err(|e| super::net::io_error(&e, "pop3"))?;
        let l = self.line().await?;
        if l.starts_with("+OK") {
            Ok(l)
        } else {
            Err(MailError::new("unknown", l))
        }
    }

    async fn multiline(&mut self) -> MResult<Vec<u8>> {
        let mut out = Vec::new();
        loop {
            let mut buf = Vec::new();
            let n = with_timeout("pop3", self.io.read_until(b'\n', &mut buf)).await?.map_err(|e| super::net::io_error(&e, "pop3"))?;
            if n == 0 {
                break;
            }
            if buf == b".\r\n" || buf == b".\n" {
                break;
            }
            if buf.starts_with(b"..") {
                buf.remove(0);
            }
            out.extend_from_slice(&buf);
        }
        Ok(out)
    }

    pub async fn connect(cfg: &AccountConfig, secret: &str, steps: &mut Vec<ConnectionStep>) -> MResult<Self> {
        let host = cfg.incoming.host.trim();
        let tcp = tcp_connect(host, cfg.incoming.port).await.inspect_err(|e| steps.push(ConnectionStep { step: if e.code == "dns" { "dns".into() } else { "connect".into() }, ok: false, detail: Some(e.detail.clone()) }))?;
        steps.push(ConnectionStep { step: "connect".into(), ok: true, detail: Some(format!("{host}:{}", cfg.incoming.port)) });
        let stream = match cfg.incoming.security {
            Security::Tls => tls_wrap(host, tcp).await?,
            Security::Starttls => {
                let mut p = Pop3 { io: BufReader::new(Stream::Plain(tcp)) };
                p.line().await?;
                p.cmd("STLS").await.map_err(|e| MailError::new("tls", e.detail))?;
                let Stream::Plain(tcp) = p.io.into_inner() else { unreachable!() };
                tls_wrap(host, tcp).await?
            }
            Security::None => Stream::Plain(tcp),
        };
        steps.push(ConnectionStep { step: "tls".into(), ok: true, detail: None });
        let mut p = Pop3 { io: BufReader::new(stream) };
        if cfg.incoming.security != Security::Starttls {
            let greet = p.line().await?;
            if !greet.starts_with("+OK") {
                return Err(MailError::new("unknown", greet));
            }
        }
        let user = if cfg.username.trim().is_empty() { cfg.email.trim() } else { cfg.username.trim() };
        let r = async {
            p.cmd(&format!("USER {user}")).await?;
            p.cmd(&format!("PASS {secret}")).await
        }
        .await;
        match r {
            Ok(_) => {
                steps.push(ConnectionStep { step: "login".into(), ok: true, detail: Some(user.into()) });
                Ok(p)
            }
            Err(e) => {
                steps.push(ConnectionStep { step: "login".into(), ok: false, detail: Some(e.detail.clone()) });
                Err(auth_error(host, &e.detail))
            }
        }
    }

    /// Lista (número, UIDL).
    pub async fn uidl(&mut self) -> MResult<Vec<(u32, String)>> {
        self.cmd("UIDL").await?;
        let data = self.multiline().await?;
        Ok(String::from_utf8_lossy(&data)
            .lines()
            .filter_map(|l| {
                let mut it = l.split_whitespace();
                Some((it.next()?.parse().ok()?, it.next()?.to_string()))
            })
            .collect())
    }

    pub async fn top(&mut self, n: u32, lines: u32) -> MResult<Vec<u8>> {
        self.cmd(&format!("TOP {n} {lines}")).await?;
        self.multiline().await
    }

    pub async fn retr(&mut self, n: u32) -> MResult<Vec<u8>> {
        self.cmd(&format!("RETR {n}")).await?;
        self.multiline().await
    }

    pub async fn quit(mut self) {
        let _ = self.cmd("QUIT").await;
    }
}
