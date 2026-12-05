//! Atualização direto no app: baixa o instalador da release do GitHub, confere tamanho e SHA-256
//! e instala com o gerenciador de pacotes do sistema (pedindo a senha pela janela do próprio sistema).

use sha2::{Digest, Sha256};
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::{AppHandle, Emitter, Manager, Runtime};

type R<T> = Result<T, String>;

fn has(cmd: &str) -> bool {
    std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).any(|d| d.join(cmd).is_file()))
        .unwrap_or(false)
}

/// Como este app foi instalado: pacman, deb, rpm, appimage, windows, macos, android ou unknown.
#[tauri::command]
pub fn update_install_kind() -> String {
    if cfg!(target_os = "android") {
        return "android".into();
    }
    if cfg!(target_os = "windows") {
        return "windows".into();
    }
    if cfg!(target_os = "macos") {
        return "macos".into();
    }
    if std::env::var_os("APPIMAGE").is_some() {
        return "appimage".into();
    }
    let ok = |c: &str, a: &[&str]| Command::new(c).args(a).output().map(|o| o.status.success()).unwrap_or(false);
    if has("pacman") && ok("pacman", &["-Q", "gcp-mail"]) {
        return "pacman".into();
    }
    if has("dpkg") && ok("dpkg", &["-s", "gcp-mail"]) {
        return "deb".into();
    }
    if has("rpm") && (ok("rpm", &["-q", "gcp-mail"]) || ok("rpm", &["-q", "GCP-Mail"])) {
        return "rpm".into();
    }
    // Instalado à mão: escolhe pelo gerenciador disponível
    if has("pacman") {
        "pacman".into()
    } else if has("dpkg") {
        "deb".into()
    } else if has("rpm") {
        "rpm".into()
    } else {
        "unknown".into()
    }
}

fn allowed(url: &str) -> bool {
    url.parse::<reqwest::Url>()
        .ok()
        .filter(|u| u.scheme() == "https")
        .and_then(|u| u.host_str().map(|h| h == "github.com" || h.ends_with(".githubusercontent.com")))
        .unwrap_or(false)
}

fn run(cmd: &str, args: &[&str]) -> R<()> {
    let out = Command::new(cmd).args(args).output().map_err(|e| format!("{cmd}: {e}"))?;
    if out.status.success() {
        return Ok(());
    }
    let code = out.status.code().unwrap_or(-1);
    // pkexec: 126 = senha cancelada, 127 = não autorizado
    if cmd == "pkexec" && (code == 126 || code == 127) {
        return Err("Instalação cancelada: a senha de administrador não foi confirmada.".into());
    }
    let err = String::from_utf8_lossy(&out.stderr);
    Err(format!("A instalação falhou ({code}): {}", err.trim().lines().last().unwrap_or("")))
}

fn install(kind: &str, file: &Path) -> R<String> {
    let f = file.to_string_lossy().to_string();
    match kind {
        "pacman" | "deb" | "rpm" => {
            if !has("pkexec") {
                return Err("pkexec não encontrado. Instale o arquivo baixado pelo terminal.".into());
            }
            match kind {
                "pacman" => run("pkexec", &["pacman", "-U", "--noconfirm", &f])?,
                "deb" => run("pkexec", &["apt-get", "install", "-y", "--allow-downgrades", &f]).or_else(|_| run("pkexec", &["dpkg", "-i", &f]))?,
                _ => {
                    if has("dnf") {
                        run("pkexec", &["dnf", "install", "-y", &f])?
                    } else if has("zypper") {
                        run("pkexec", &["zypper", "--non-interactive", "install", "--allow-unsigned-rpm", &f])?
                    } else {
                        run("pkexec", &["rpm", "-Uvh", "--replacepkgs", &f])?
                    }
                }
            }
            Ok("restart".into())
        }
        "appimage" => {
            let target = std::env::var_os("APPIMAGE").ok_or("AppImage não identificado")?;
            let tmp = PathBuf::from(&target).with_extension("new");
            std::fs::copy(file, &tmp).map_err(|e| e.to_string())?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string())?;
            }
            std::fs::rename(&tmp, &target).map_err(|e| e.to_string())?;
            Ok("restart".into())
        }
        "windows" => {
            // O instalador assume daqui: o app fecha para os arquivos poderem ser trocados.
            Command::new(file).spawn().map_err(|e| e.to_string())?;
            Ok("exit".into())
        }
        "macos" => {
            // Abre o .dmg no Finder (arrastar para Aplicativos substitui a versão antiga); o app fecha.
            Command::new("open").arg(file).spawn().map_err(|e| e.to_string())?;
            Ok("exit".into())
        }
        _ => Err("Atualização automática indisponível nesta instalação.".into()),
    }
}

/// Baixa e instala. Retorna "restart" (reiniciar o app) ou "exit" (o instalador continua sozinho).
#[tauri::command]
pub async fn update_install<Rt: Runtime>(app: AppHandle<Rt>, url: String, name: String, size: Option<u64>, sha256: Option<String>) -> R<String> {
    if !allowed(&url) {
        return Err("Endereço de download não permitido".into());
    }
    let safe: String = name.chars().filter(|c| c.is_ascii_alphanumeric() || "._-".contains(*c)).collect();
    if safe.is_empty() {
        return Err("Nome de arquivo inválido".into());
    }
    let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("updates");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join(&safe);

    let client = reqwest::Client::builder().user_agent("GCP-Mail-Updater").build().map_err(|e| e.to_string())?;
    let mut resp = client.get(&url).send().await.map_err(|e| e.to_string())?.error_for_status().map_err(|e| e.to_string())?;
    let total = resp.content_length().or(size).unwrap_or(0);
    let mut hasher = Sha256::new();
    let mut buf: Vec<u8> = Vec::with_capacity(total as usize);
    let mut last = 0u64;
    while let Some(chunk) = resp.chunk().await.map_err(|e| e.to_string())? {
        hasher.update(&chunk);
        buf.extend_from_slice(&chunk);
        let done = buf.len() as u64;
        if done - last > 256 * 1024 || done == total {
            last = done;
            let _ = app.emit("update-progress", serde_json::json!({ "done": done, "total": total }));
        }
    }
    if let Some(s) = size {
        if s > 0 && buf.len() as u64 != s {
            return Err("Download incompleto. Tente de novo.".into());
        }
    }
    let got = hex(&hasher.finalize());
    if let Some(want) = sha256.as_deref().map(|s| s.trim_start_matches("sha256:").to_lowercase()).filter(|s| !s.is_empty()) {
        if want != got {
            return Err("O arquivo baixado não confere com a assinatura da release (SHA-256).".into());
        }
    }
    std::fs::write(&file, &buf).map_err(|e| e.to_string())?;
    let kind = update_install_kind();
    // Android: o APK fica pronto; a interface pede ao sistema para instalar (botão "Instalar atualização").
    if kind == "android" {
        return Ok(format!("android-ready:{}", file.to_string_lossy()));
    }
    let _ = app.emit("update-progress", serde_json::json!({ "done": buf.len(), "total": buf.len(), "stage": "installing" }));
    tauri::async_runtime::spawn_blocking(move || install(&kind, &file)).await.map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn app_restart<Rt: Runtime>(app: AppHandle<Rt>) {
    app.restart();
}

#[tauri::command]
pub fn app_exit<Rt: Runtime>(app: AppHandle<Rt>) {
    app.exit(0);
}

fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}
