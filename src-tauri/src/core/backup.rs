//! Backup e restauração (zip; com senha, criptografado com AES-256-GCM + Argon2).
use std::collections::HashMap;
use std::io::{Cursor, Read, Write};

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use rand::RngCore;
use serde_json::json;

use super::db::Db;
use super::secrets::Secrets;

const MAGIC: &[u8] = b"GCPMAILBK1";

fn derive(password: &str, salt: &[u8]) -> Result<[u8; 32], String> {
    let mut key = [0u8; 32];
    argon2::Argon2::default().hash_password_into(password.as_bytes(), salt, &mut key).map_err(|e| e.to_string())?;
    Ok(key)
}

fn secret_keys(db: &Db) -> Vec<String> {
    let mut keys = vec![];
    for a in db.accounts().unwrap_or_default() {
        keys.push(format!("account:{}", a.id));
        keys.push(format!("oauth:{}", a.id));
    }
    for p in db.doc_list("aiProfiles").unwrap_or_default() {
        if let Some(id) = p.get("id").and_then(|v| v.as_str()) {
            keys.push(format!("ai:{id}"));
        }
    }
    keys
}

pub fn export(db: &Db, secrets: &Secrets, path: &str, password: Option<&str>) -> Result<(), String> {
    let tmp = std::env::temp_dir().join(format!("gcp-mail-bk-{}.db", uuid::Uuid::new_v4().simple()));
    let tmp_s = tmp.to_string_lossy().to_string();
    db.with(|c| c.execute("VACUUM INTO ?", [&tmp_s]).map(|_| ()))?;
    let db_bytes = std::fs::read(&tmp).map_err(|e| e.to_string())?;
    let _ = std::fs::remove_file(&tmp);

    let mut buf = Cursor::new(Vec::new());
    {
        let mut z = zip::ZipWriter::new(&mut buf);
        let opts = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        let manifest = json!({"app": "GCP-Mail", "version": env!("CARGO_PKG_VERSION"), "created": chrono::Utc::now().to_rfc3339(), "encrypted": password.is_some()});
        z.start_file("manifest.json", opts).map_err(|e| e.to_string())?;
        z.write_all(serde_json::to_string_pretty(&manifest).unwrap().as_bytes()).map_err(|e| e.to_string())?;
        z.start_file("gcp-mail.db", opts).map_err(|e| e.to_string())?;
        z.write_all(&db_bytes).map_err(|e| e.to_string())?;
        let docs: Vec<_> = db.all_docs()?.into_iter().map(|(c, v)| json!({"collection": c, "doc": v})).collect();
        z.start_file("docs.json", opts).map_err(|e| e.to_string())?;
        z.write_all(serde_json::to_string_pretty(&docs).unwrap().as_bytes()).map_err(|e| e.to_string())?;
        z.start_file("accounts.json", opts).map_err(|e| e.to_string())?;
        z.write_all(serde_json::to_string_pretty(&db.accounts()?).unwrap().as_bytes()).map_err(|e| e.to_string())?;
        if password.is_some() {
            let s = secrets.export(&secret_keys(db));
            z.start_file("secrets.json", opts).map_err(|e| e.to_string())?;
            z.write_all(serde_json::to_string(&s).unwrap().as_bytes()).map_err(|e| e.to_string())?;
        }
        z.finish().map_err(|e| e.to_string())?;
    }
    let zip_bytes = buf.into_inner();
    let out = match password {
        Some(pw) => {
            let mut salt = [0u8; 16];
            let mut nonce = [0u8; 12];
            rand::thread_rng().fill_bytes(&mut salt);
            rand::thread_rng().fill_bytes(&mut nonce);
            let key = derive(pw, &salt)?;
            let ct = Aes256Gcm::new_from_slice(&key).unwrap().encrypt(Nonce::from_slice(&nonce), zip_bytes.as_ref()).map_err(|e| e.to_string())?;
            let mut v = MAGIC.to_vec();
            v.extend(salt);
            v.extend(nonce);
            v.extend(ct);
            v
        }
        None => zip_bytes,
    };
    std::fs::write(path, out).map_err(|e| format!("Não foi possível gravar o backup: {e}"))
}

pub fn import(db: &Db, secrets: &Secrets, path: &str, password: Option<&str>) -> Result<(), String> {
    let data = std::fs::read(path).map_err(|e| format!("Não foi possível ler o backup: {e}"))?;
    let zip_bytes = if data.starts_with(MAGIC) {
        let pw = password.ok_or("Este backup é protegido por senha")?;
        let rest = &data[MAGIC.len()..];
        if rest.len() < 28 {
            return Err("Backup corrompido".into());
        }
        let (salt, rest) = rest.split_at(16);
        let (nonce, ct) = rest.split_at(12);
        let key = derive(pw, salt)?;
        Aes256Gcm::new_from_slice(&key).unwrap().decrypt(Nonce::from_slice(nonce), ct).map_err(|_| "Senha incorreta ou backup corrompido".to_string())?
    } else {
        data
    };
    let mut z = zip::ZipArchive::new(Cursor::new(zip_bytes)).map_err(|_| "Arquivo de backup inválido".to_string())?;
    let mut read = |name: &str| -> Option<Vec<u8>> {
        let mut f = z.by_name(name).ok()?;
        let mut v = vec![];
        f.read_to_end(&mut v).ok()?;
        Some(v)
    };
    let manifest = read("manifest.json").ok_or("Backup sem manifesto")?;
    let m: serde_json::Value = serde_json::from_slice(&manifest).map_err(|e| e.to_string())?;
    if m.get("app").and_then(|v| v.as_str()) != Some("GCP-Mail") {
        return Err("Este arquivo não é um backup do GCP-Mail".into());
    }
    if let Some(dbb) = read("gcp-mail.db") {
        let tmp = std::env::temp_dir().join(format!("gcp-mail-restore-{}.db", uuid::Uuid::new_v4().simple()));
        std::fs::write(&tmp, dbb).map_err(|e| e.to_string())?;
        let tmp_s = tmp.to_string_lossy().to_string();
        let r = db.with(|c| {
            c.execute("ATTACH DATABASE ? AS bk", [&tmp_s])?;
            let res = c.execute_batch(
                "BEGIN;
                 INSERT OR REPLACE INTO accounts SELECT * FROM bk.accounts;
                 INSERT OR REPLACE INTO folders SELECT * FROM bk.folders;
                 INSERT OR REPLACE INTO messages SELECT * FROM bk.messages;
                 INSERT OR REPLACE INTO bodies SELECT * FROM bk.bodies;
                 DELETE FROM messages_fts WHERE id IN (SELECT id FROM bk.messages);
                 INSERT INTO messages_fts(id,subject,sender,recipients,snippet,body) SELECT id,subject,sender,recipients,snippet,body FROM bk.messages_fts;
                 INSERT OR REPLACE INTO docs SELECT * FROM bk.docs;
                 COMMIT;",
            );
            if res.is_err() {
                let _ = c.execute_batch("ROLLBACK;");
            }
            c.execute("DETACH DATABASE bk", [])?;
            res
        });
        let _ = std::fs::remove_file(&tmp);
        r?;
    } else if let Some(docs) = read("docs.json") {
        let list: Vec<serde_json::Value> = serde_json::from_slice(&docs).map_err(|e| e.to_string())?;
        for d in list {
            if let (Some(c), Some(doc)) = (d.get("collection").and_then(|v| v.as_str()), d.get("doc")) {
                db.doc_put(c, doc)?;
            }
        }
    }
    if let Some(s) = read("secrets.json") {
        let map: HashMap<String, String> = serde_json::from_slice(&s).map_err(|e| e.to_string())?;
        for (k, v) in map {
            secrets.set(&k, &v)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::core::types::*;

    #[test]
    fn roundtrip_with_password() {
        let dir = std::env::temp_dir().join(format!("gcp-bk-{}", uuid::Uuid::new_v4().simple()));
        std::fs::create_dir_all(&dir).unwrap();
        let db = Db::open(&dir.join("a.db")).unwrap();
        let sec = Secrets::memory();
        db.doc_put("tags", &json!({"id":"t1","name":"Edital"})).unwrap();
        let acc = Account {
            id: "acc1".into(),
            config: AccountConfig { name: "A".into(), email: "a@x.com".into(), username: "a@x.com".into(), provider: "custom-imap".into(), incoming_protocol: IncomingProtocol::Imap, incoming: ServerConfig { host: "imap.x.com".into(), port: 993, security: Security::Tls }, smtp: ServerConfig { host: "smtp.x.com".into(), port: 465, security: Security::Tls }, auth: AuthKind::Password, color: None },
            created_at: "now".into(),
            last_sync: None,
            status: None,
            last_error: None,
        };
        db.save_account(&acc).unwrap();
        sec.set("account:acc1", "pw").unwrap();
        let file = dir.join("b.gcpbackup");
        export(&db, &sec, file.to_str().unwrap(), Some("segredo")).unwrap();
        let raw = std::fs::read(&file).unwrap();
        assert!(raw.starts_with(MAGIC));

        let db2 = Db::open(&dir.join("c.db")).unwrap();
        let sec2 = Secrets::memory();
        assert!(import(&db2, &sec2, file.to_str().unwrap(), Some("errada")).is_err());
        import(&db2, &sec2, file.to_str().unwrap(), Some("segredo")).unwrap();
        assert_eq!(db2.accounts().unwrap().len(), 1);
        assert_eq!(db2.doc_list("tags").unwrap().len(), 1);
        assert_eq!(sec2.get("account:acc1").as_deref(), Some("pw"));

        // sem senha: sem segredos
        let file2 = dir.join("d.zip");
        export(&db, &sec, file2.to_str().unwrap(), None).unwrap();
        let db3 = Db::open(&dir.join("e.db")).unwrap();
        let sec3 = Secrets::memory();
        import(&db3, &sec3, file2.to_str().unwrap(), None).unwrap();
        assert!(sec3.get("account:acc1").is_none());
        assert_eq!(db3.accounts().unwrap().len(), 1);
    }
}
