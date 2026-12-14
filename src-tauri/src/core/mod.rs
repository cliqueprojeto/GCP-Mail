//! Núcleo independente do Tauri (testável isoladamente).
pub mod ai;
pub mod att_text;
pub mod backup;
pub mod cloud;
pub mod db;
pub mod drive;
pub mod engine;
pub mod http;
pub mod imap;
pub mod net;
pub mod oauth;
pub mod oauth_config;
pub mod parse;
pub mod pop3;
pub mod providers;
pub mod secrets;
pub mod smtp;
pub mod types;

/// Hash Argon2 (formato PHC) para a senha de abertura.
pub fn hash_password(pw: &str) -> Result<String, String> {
    use argon2::password_hash::{rand_core::OsRng, PasswordHasher, SaltString};
    let salt = SaltString::generate(&mut OsRng);
    argon2::Argon2::default().hash_password(pw.as_bytes(), &salt).map(|h| h.to_string()).map_err(|e| e.to_string())
}

pub fn verify_password(pw: &str, hash: &str) -> bool {
    use argon2::password_hash::{PasswordHash, PasswordVerifier};
    PasswordHash::new(hash).map(|h| argon2::Argon2::default().verify_password(pw.as_bytes(), &h).is_ok()).unwrap_or(false)
}
