//! Cofre de segredos: chaveiro do sistema, com alternativa em arquivo local protegido.
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use base64::Engine;
use rand::RngCore;

const SERVICE: &str = "br.com.gestaoculturalpro.gcpmail";

pub struct Secrets {
    backend: Backend,
    file: Option<PathBuf>,
    key_file: Option<PathBuf>,
    cache: Mutex<HashMap<String, String>>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Backend {
    Keyring,
    File,
    Memory,
}

impl Backend {
    pub fn name(&self) -> &'static str {
        match self {
            Backend::Keyring => "keyring",
            Backend::File => "file",
            Backend::Memory => "memory",
        }
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn keyring_works() -> bool {
    if std::env::var("GCP_MAIL_NO_KEYRING").is_ok() {
        return false;
    }
    let probe = format!("probe-{}", uuid::Uuid::new_v4());
    let Ok(e) = keyring::Entry::new(SERVICE, &probe) else { return false };
    if e.set_password("ok").is_err() {
        return false;
    }
    let ok = e.get_password().map(|v| v == "ok").unwrap_or(false);
    let _ = e.delete_credential();
    ok
}

#[cfg(any(target_os = "android", target_os = "ios"))]
fn keyring_works() -> bool {
    false
}

impl Secrets {
    pub fn memory() -> Self {
        Self { backend: Backend::Memory, file: None, key_file: None, cache: Mutex::new(HashMap::new()) }
    }

    pub fn open(dir: PathBuf) -> Self {
        let _ = std::fs::create_dir_all(&dir);
        let file = dir.join("secrets.bin");
        let key_file = dir.join("secrets.key");
        let backend = if keyring_works() { Backend::Keyring } else { Backend::File };
        let s = Self { backend, file: Some(file), key_file: Some(key_file), cache: Mutex::new(HashMap::new()) };
        if backend == Backend::File {
            let loaded = s.load_file();
            *s.cache.lock().unwrap() = loaded;
        }
        s
    }

    pub fn backend(&self) -> Backend {
        self.backend
    }

    fn file_key(&self) -> [u8; 32] {
        let path = self.key_file.as_ref().unwrap();
        if let Ok(k) = std::fs::read(path) {
            if k.len() == 32 {
                let mut out = [0u8; 32];
                out.copy_from_slice(&k);
                return out;
            }
        }
        let mut k = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut k);
        let _ = std::fs::write(path, k);
        restrict(path);
        k
    }

    fn load_file(&self) -> HashMap<String, String> {
        let Some(path) = &self.file else { return HashMap::new() };
        let Ok(data) = std::fs::read(path) else { return HashMap::new() };
        if data.len() < 12 {
            return HashMap::new();
        }
        let cipher = Aes256Gcm::new_from_slice(&self.file_key()).unwrap();
        let (nonce, ct) = data.split_at(12);
        cipher.decrypt(Nonce::from_slice(nonce), ct).ok().and_then(|pt| serde_json::from_slice(&pt).ok()).unwrap_or_default()
    }

    fn save_file(&self, map: &HashMap<String, String>) -> Result<(), String> {
        let Some(path) = &self.file else { return Ok(()) };
        let cipher = Aes256Gcm::new_from_slice(&self.file_key()).unwrap();
        let mut nonce = [0u8; 12];
        rand::thread_rng().fill_bytes(&mut nonce);
        let pt = serde_json::to_vec(map).map_err(|e| e.to_string())?;
        let ct = cipher.encrypt(Nonce::from_slice(&nonce), pt.as_ref()).map_err(|e| e.to_string())?;
        let mut out = nonce.to_vec();
        out.extend(ct);
        std::fs::write(path, out).map_err(|e| e.to_string())?;
        restrict(path);
        Ok(())
    }

    pub fn set(&self, key: &str, value: &str) -> Result<(), String> {
        match self.backend {
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            Backend::Keyring => {
                let e = keyring::Entry::new(SERVICE, key).map_err(|e| e.to_string())?;
                e.set_password(value).map_err(|e| e.to_string())?;
                self.cache.lock().unwrap().insert(key.into(), value.into());
                Ok(())
            }
            Backend::File => {
                let mut c = self.cache.lock().unwrap();
                c.insert(key.into(), value.into());
                self.save_file(&c)
            }
            _ => {
                self.cache.lock().unwrap().insert(key.into(), value.into());
                Ok(())
            }
        }
    }

    pub fn get(&self, key: &str) -> Option<String> {
        if let Some(v) = self.cache.lock().unwrap().get(key) {
            return Some(v.clone());
        }
        #[cfg(not(any(target_os = "android", target_os = "ios")))]
        if self.backend == Backend::Keyring {
            let v = keyring::Entry::new(SERVICE, key).ok()?.get_password().ok()?;
            self.cache.lock().unwrap().insert(key.into(), v.clone());
            return Some(v);
        }
        None
    }

    pub fn delete(&self, key: &str) -> Result<(), String> {
        let mut c = self.cache.lock().unwrap();
        c.remove(key);
        match self.backend {
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            Backend::Keyring => {
                if let Ok(e) = keyring::Entry::new(SERVICE, key) {
                    let _ = e.delete_credential();
                }
                Ok(())
            }
            Backend::File => self.save_file(&c),
            _ => Ok(()),
        }
    }

    /// Todos os segredos conhecidos (para backup protegido por senha).
    pub fn export(&self, keys: &[String]) -> HashMap<String, String> {
        keys.iter().filter_map(|k| self.get(k).map(|v| (k.clone(), v))).collect()
    }
}

pub fn b64(data: &[u8]) -> String {
    base64::engine::general_purpose::STANDARD.encode(data)
}

#[cfg(unix)]
fn restrict(path: &std::path::Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600));
}
#[cfg(not(unix))]
fn restrict(_path: &std::path::Path) {}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn file_backend_roundtrip() {
        std::env::set_var("GCP_MAIL_NO_KEYRING", "1");
        let dir = std::env::temp_dir().join(format!("gcp-sec-{}", uuid::Uuid::new_v4()));
        let s = Secrets::open(dir.clone());
        assert_eq!(s.backend(), Backend::File);
        s.set("acc:1", "senha secreta").unwrap();
        let s2 = Secrets::open(dir.clone());
        assert_eq!(s2.get("acc:1").as_deref(), Some("senha secreta"));
        let raw = std::fs::read(dir.join("secrets.bin")).unwrap();
        assert!(!String::from_utf8_lossy(&raw).contains("senha secreta"));
        s2.delete("acc:1").unwrap();
        assert!(Secrets::open(dir).get("acc:1").is_none());
    }
}
