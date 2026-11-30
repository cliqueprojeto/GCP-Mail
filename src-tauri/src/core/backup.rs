//! Backup e restauração (zip; com senha, criptografado com AES-256-GCM + Argon2).
use std::collections::HashMap;
use std::io::{Cursor, Read, Write};
use std::path::PathBuf;

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use rand::RngCore;
use serde_json::json;

use super::db::Db;
use super::secrets::Secrets;
use super::oauth;

const MAGIC: &[u8] = b"GCPMAILBK1";

fn derive(password: &str, salt: &[u8]) -> Result<[u8; 32], String> {
    let mut key = [0u8; 32];
    argon2::Argon2::default().hash_password_into(password.as_bytes(), salt, &mut key).map_err(|e| e.to_string())?;
    Ok(key)
}

struct BackupTemp(PathBuf);

impl BackupTemp {
    fn new() -> Result<Self, String> {
        let dir = std::env::temp_dir().join(format!("gcp-mail-backup-{}", uuid::Uuid::new_v4()));
        let mut builder = std::fs::DirBuilder::new();
        #[cfg(unix)]
        {
            use std::os::unix::fs::DirBuilderExt;
            builder.mode(0o700);
        }
        builder.create(&dir).map_err(|e| e.to_string())?;
        Ok(Self(dir))
    }
}

impl Drop for BackupTemp {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn secret_keys(db: &Db, identities: &[oauth::Identity]) -> Result<Vec<String>, String> {
    let mut keys = vec!["drive:backup-password".into(), "tracking:secret".into()];
    for a in db.accounts()? {
        keys.push(format!("account:{}", a.id));
        keys.push(format!("oauth:{}", a.id));
    }
    for p in db.doc_list("aiProfiles")? {
        if let Some(id) = p.get("id").and_then(|v| v.as_str()) {
            keys.push(format!("ai:{id}"));
        }
    }
    keys.extend(identities.iter().map(|id| oauth::refresh_key(id.provider, &id.email)));
    Ok(keys)
}

pub fn export(db: &Db, secrets: &Secrets, password: Option<&str>) -> Result<Vec<u8>, String> {
    let temp = BackupTemp::new()?;
    let path_db = temp.0.join("snapshot.db");
    let tmp_s = path_db.to_string_lossy();
    db.with(|c| c.execute("VACUUM INTO ?", [tmp_s.as_ref()]).map(|_| ()))?;
    let snapshot = Db::open(&path_db)?;
    if password.is_none() {
        snapshot.with(|c| {
            c.execute("DELETE FROM docs WHERE collection = 'oauthClients'", [])?;
            c.execute("DELETE FROM meta WHERE key = 'lock_hash'", [])?;
            c.execute("UPDATE docs SET json = json_remove(json, '$.usePassword') WHERE collection='settings' AND id='driveBackup'", [])?;
            Ok(())
        })?;
        // Apaga fisicamente os dados removidos da cópia sem senha.
        snapshot.with(|c| c.execute_batch("VACUUM; PRAGMA wal_checkpoint(TRUNCATE);"))?;
    }
    let docs: Vec<_> = snapshot.all_docs()?.into_iter().map(|(c, v)| json!({"collection": c, "doc": v})).collect();
    let accounts = snapshot.accounts()?;
    let saved_secrets = if password.is_some() {
        let identities = oauth::identities(secrets);
        let mut saved = secrets.export(&secret_keys(&snapshot, &identities)?);
        if !identities.is_empty() {
            saved.insert(oauth::INDEX_KEY.into(), serde_json::to_string(&identities).map_err(|e| e.to_string())?);
        }
        Some(saved)
    } else {
        None
    };
    drop(snapshot);
    let db_bytes = std::fs::read(&path_db).map_err(|e| e.to_string())?;

    let mut buf = Cursor::new(Vec::new());
    {
        let mut z = zip::ZipWriter::new(&mut buf);
        let opts = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        let manifest = json!({"app": "GCP-Mail", "version": env!("CARGO_PKG_VERSION"), "created": chrono::Utc::now().to_rfc3339(), "encrypted": password.is_some()});
        z.start_file("manifest.json", opts).map_err(|e| e.to_string())?;
        z.write_all(serde_json::to_string_pretty(&manifest).unwrap().as_bytes()).map_err(|e| e.to_string())?;
        z.start_file("gcp-mail.db", opts).map_err(|e| e.to_string())?;
        z.write_all(&db_bytes).map_err(|e| e.to_string())?;
        z.start_file("docs.json", opts).map_err(|e| e.to_string())?;
        z.write_all(serde_json::to_string_pretty(&docs).unwrap().as_bytes()).map_err(|e| e.to_string())?;
        z.start_file("accounts.json", opts).map_err(|e| e.to_string())?;
        z.write_all(serde_json::to_string_pretty(&accounts).unwrap().as_bytes()).map_err(|e| e.to_string())?;
        if let Some(s) = saved_secrets {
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
    Ok(out)
}

pub fn import(db: &Db, secrets: &Secrets, data: Vec<u8>, password: Option<&str>) -> Result<(), String> {
    let encrypted = data.starts_with(MAGIC);
    let zip_bytes = if encrypted {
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
    let saved_secrets: HashMap<String, String> = if encrypted {
        read("secrets.json").map(|s| serde_json::from_slice(&s)).transpose().map_err(|e| e.to_string())?.unwrap_or_default()
    } else {
        HashMap::new()
    };
    let mut restored_identities: Vec<oauth::Identity> = saved_secrets.get(oauth::INDEX_KEY)
        .map(|s| serde_json::from_str(s)).transpose().map_err(|e| e.to_string())?.unwrap_or_default();
    restored_identities.retain(|id| saved_secrets.contains_key(&oauth::refresh_key(id.provider, &id.email)));
    if let Some(dbb) = read("gcp-mail.db") {
        let temp = BackupTemp::new()?;
        let path_db = temp.0.join("snapshot.db");
        std::fs::write(&path_db, dbb).map_err(|e| e.to_string())?;
        // Leva esquemas anteriores à versão atual antes de mesclar as tabelas.
        let snapshot = Db::open(&path_db)?;
        drop(snapshot);
        let tmp_s = path_db.to_string_lossy();
        db.with(|c| {
            c.execute("ATTACH DATABASE ? AS bk", [tmp_s.as_ref()])?;
            let res = (|| {
                let tx = c.unchecked_transaction()?;
                tx.execute_batch(
                    "INSERT OR IGNORE INTO accounts SELECT * FROM bk.accounts;
                     INSERT OR IGNORE INTO folders SELECT * FROM bk.folders;
                     INSERT OR IGNORE INTO messages SELECT m.* FROM bk.messages m
                       WHERE NOT EXISTS (
                         SELECT 1 FROM folders f JOIN bk.folders b
                           ON b.account_id=f.account_id AND b.path=f.path
                         WHERE f.account_id=m.account_id AND f.path=m.folder AND f.uidvalidity<>b.uidvalidity
                       );
                     INSERT OR IGNORE INTO bodies SELECT b.* FROM bk.bodies b
                       JOIN messages m ON m.id=b.id JOIN bk.messages original ON original.id=b.id
                       WHERE m.message_id IS original.message_id AND m.ts=original.ts;
                     INSERT INTO messages_fts(id,subject,sender,recipients,snippet,body)
                       SELECT f.id,f.subject,f.sender,f.recipients,f.snippet,f.body FROM bk.messages_fts f
                       JOIN messages m ON m.id=f.id JOIN bk.messages original ON original.id=f.id
                       WHERE m.message_id IS original.message_id AND m.ts=original.ts
                         AND NOT EXISTS (SELECT 1 FROM messages_fts WHERE id=f.id);
                     INSERT INTO deleted_templates SELECT * FROM bk.deleted_templates WHERE true
                       ON CONFLICT(id) DO UPDATE SET deleted_at=MAX(deleted_templates.deleted_at, excluded.deleted_at);
                     INSERT INTO docs SELECT * FROM bk.docs WHERE true
                       ON CONFLICT(collection,id) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at
                         WHERE excluded.updated_at>docs.updated_at;
                     DELETE FROM docs WHERE collection='templates' AND EXISTS (
                       SELECT 1 FROM deleted_templates d WHERE d.id=docs.id AND d.deleted_at>=docs.updated_at
                     );
                     INSERT OR IGNORE INTO meta SELECT * FROM bk.meta;"
                )?;
                tx.commit()
            })();
            c.execute("DETACH DATABASE bk", [])?;
            res
        })?;
    } else {
        let docs = read("docs.json").ok_or("Backup sem banco de dados nem documentos")?;
        let list: Vec<serde_json::Value> = serde_json::from_slice(&docs).map_err(|e| e.to_string())?;
        let accounts: Vec<super::types::Account> = read("accounts.json")
            .map(|data| serde_json::from_slice(&data)).transpose().map_err(|e| e.to_string())?.unwrap_or_default();
        for account in accounts {
            if db.account(&account.id).is_err() {
                db.save_account(&account)?;
            }
        }
        for d in list {
            if let (Some(c), Some(doc)) = (d.get("collection").and_then(|v| v.as_str()), d.get("doc")) {
                if let Some(id) = doc.get("id").and_then(|v| v.as_str()) {
                    if db.doc_get(c, id)?.is_none() {
                        db.doc_put(c, doc)?;
                    }
                }
            }
        }
    }
    for key in secret_keys(db, &restored_identities)? {
        if let Some(value) = saved_secrets.get(&key) {
            if secrets.get(&key).is_none() {
                secrets.set(&key, value)?;
            }
        }
    }
    if !restored_identities.is_empty() {
        let mut identities = oauth::identities(secrets);
        for restored in restored_identities {
            if !identities.iter().any(|id| id.provider == restored.provider && id.email.eq_ignore_ascii_case(&restored.email)) {
                identities.push(restored);
            }
        }
        secrets.set(oauth::INDEX_KEY, &serde_json::to_string(&identities).map_err(|e| e.to_string())?)?;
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
        let mut second = acc.clone();
        second.id = "acc2".into();
        second.config.email = "other@example.invalid".into();
        db.save_account(&second).unwrap();
        db.reorder_accounts(&[second.id.clone(), acc.id.clone()]).unwrap();
        let folder = Folder { account_id: acc.id.clone(), path: "Projetos".into(), name: "Projetos".into(), role: "other".into(), unread: 1, total: 1 };
        db.save_folder(&folder).unwrap();
        db.set_folder_uidvalidity(&acc.id, &folder.path, 31).unwrap();
        let message = MessageSummary {
            id: "acc1:Projetos:12".into(), account_id: acc.id.clone(), folder: folder.path.clone(),
            uid: 12, subject: "Arquivo de migração".into(), date: "2026-11-29T10:00:00Z".into(),
            tags: vec!["t1".into()], ..Default::default()
        };
        db.insert_message(&message, "histórico", None).unwrap();
        db.save_body(&message.id, b"Mensagem original", "Conteudo reservado").unwrap();
        db.meta_set("lock_hash", Some("hash-test")).unwrap();
        db.doc_put("templates", &json!({"id":"tpl1","name":"Agradecer","icon":"heart","html":"<p>Obrigado!</p>"})).unwrap();
        db.doc_put("templates", &json!({"id":"deleted","name":"Remover"})).unwrap();
        db.doc_put("signatures", &json!({"id":"sig1","html":"<p>Bruno</p>"})).unwrap();
        db.doc_put("drafts", &json!({"id":"draft1","attachments":[{"filename":"teste.txt","data":"YWJj"}]})).unwrap();
        db.doc_put("aiProfiles", &json!({"id":"profile","model":"model-test"})).unwrap();
        db.doc_put("oauthClients", &json!({"id":"google","clientId":"test","clientSecret":"test-client-secret"})).unwrap();
        sec.set("account:acc1", "pw").unwrap();
        sec.set("ai:profile", "api-key-test").unwrap();
        sec.set("drive:backup-password", "backup-password-test").unwrap();
        sec.set(oauth::INDEX_KEY, r#"[{"provider":"google","email":"a@example.invalid","name":"A"}]"#).unwrap();
        sec.set("oauth:google:a@example.invalid", "refresh-test").unwrap();
        let file = dir.join("b.gcpbackup");
        std::fs::write(&file, export(&db, &sec, Some("segredo")).unwrap()).unwrap();
        let raw = std::fs::read(&file).unwrap();
        assert!(raw.starts_with(MAGIC));

        let db2 = Db::open(&dir.join("c.db")).unwrap();
        let sec2 = Secrets::memory();
        assert!(import(&db2, &sec2, raw.clone(), Some("errada")).is_err());
        import(&db2, &sec2, raw.clone(), Some("segredo")).unwrap();
        assert_eq!(db2.accounts().unwrap().iter().map(|a| a.id.as_str()).collect::<Vec<_>>(), ["acc2", "acc1"]);
        assert_eq!(db2.folders("acc1").unwrap()[0].path, "Projetos");
        assert_eq!(db2.body(&message.id).as_deref(), Some(b"Mensagem original".as_slice()));
        assert_eq!(db2.meta_get("lock_hash").as_deref(), Some("hash-test"));
        for (collection, id) in [("templates","tpl1"), ("signatures","sig1"), ("drafts","draft1"), ("aiProfiles","profile")] {
            assert_eq!(db2.doc_get(collection, id).unwrap(), db.doc_get(collection, id).unwrap());
        }
        assert_eq!(sec2.get("ai:profile").as_deref(), Some("api-key-test"));
        assert_eq!(sec2.get("oauth:google:a@example.invalid").as_deref(), Some("refresh-test"));
        assert_eq!(oauth::identities(&sec2)[0].email, "a@example.invalid");
        assert_eq!(sec2.get("drive:backup-password").as_deref(), Some("backup-password-test"));
        assert_eq!(db2.doc_list("tags").unwrap().len(), 1);
        assert_eq!(sec2.get("account:acc1").as_deref(), Some("pw"));

        // Não sobrescreve alterações nem credenciais posteriores ao snapshot.
        db2.with(|c| c.execute("UPDATE docs SET json = json_set(json, '$.name', 'Mais recente'), updated_at=updated_at+1000 WHERE id='tpl1'", []).map(|_| ())).unwrap();
        db2.doc_delete("templates", "deleted").unwrap();
        db2.with(|c| c.execute("UPDATE deleted_templates SET deleted_at=deleted_at+1000", []).map(|_| ())).unwrap();
        sec2.set("account:acc1", "new-password").unwrap();
        import(&db2, &sec2, raw.clone(), Some("segredo")).unwrap();
        assert_eq!(db2.doc_get("templates", "tpl1").unwrap().unwrap()["name"], "Mais recente");
        assert!(db2.doc_get("templates", "deleted").unwrap().is_none());
        assert_eq!(sec2.get("account:acc1").as_deref(), Some("new-password"));

        // sem senha: sem segredos
        let plain = export(&db, &sec, None).unwrap();
        let db3 = Db::open(&dir.join("e.db")).unwrap();
        let sec3 = Secrets::memory();
        import(&db3, &sec3, plain, None).unwrap();
        assert!(sec3.get("account:acc1").is_none());
        assert_eq!(db3.accounts().unwrap().len(), 2);
        assert!(db3.doc_get("oauthClients", "google").unwrap().is_none());
        assert!(db3.meta_get("lock_hash").is_none());
        assert!(sec3.get("oauth:google:a@example.invalid").is_none());
        let _ = std::fs::remove_dir_all(dir);
    }
}
