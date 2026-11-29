//! Painel integrado de WebApps (estilo Opera): sites externos abertos como webviews filhas
//! dentro da janela principal, ao lado da barra de WebApps.
//!
//! Segurança: as permissões do aplicativo (capabilities) valem apenas para a webview "main".
//! Os painéis carregam origens remotas, que o Tauri nunca deixa usar o IPC sem `remote.urls`.

use tauri::{AppHandle, Runtime};

const CHROME_UA: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36";

fn label_for(id: &str) -> String {
    let clean: String = id.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_').take(48).collect();
    format!("wapanel-{clean}")
}

fn check_url(url: &str) -> Result<tauri::Url, String> {
    let u: tauri::Url = url.parse().map_err(|_| "Endereço inválido".to_string())?;
    match u.scheme() {
        "https" => Ok(u),
        "http" if matches!(u.host_str(), Some("localhost") | Some("127.0.0.1")) => Ok(u),
        _ => Err("Somente endereços https são permitidos".into()),
    }
}

#[cfg(desktop)]
mod imp {
    use super::*;
    use tauri::{webview::WebviewBuilder, LogicalPosition, LogicalSize, Manager, WebviewUrl};

    pub fn open<R: Runtime>(app: &AppHandle<R>, id: &str, url: &str, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
        let label = label_for(id);
        // Esconde os outros painéis: só um visível por vez
        for (l, wv) in app.webviews() {
            if l.starts_with("wapanel-") && l != label { let _ = wv.hide(); }
        }
        if let Some(wv) = app.get_webview(&label) {
            wv.set_position(LogicalPosition::new(x, y)).map_err(|e| e.to_string())?;
            wv.set_size(LogicalSize::new(w.max(1.0), h.max(1.0))).map_err(|e| e.to_string())?;
            wv.show().map_err(|e| e.to_string())?;
            let _ = wv.set_focus();
            return Ok(());
        }
        let u = check_url(url)?;
        let window = app.get_window("main").ok_or("Janela principal indisponível")?;
        window
            .add_child(
                WebviewBuilder::new(&label, WebviewUrl::External(u)).user_agent(CHROME_UA),
                LogicalPosition::new(x, y),
                LogicalSize::new(w.max(1.0), h.max(1.0)),
            )
            .map_err(|e| e.to_string())?;
        #[cfg(target_os = "linux")]
        if let Some(wv) = app.get_webview(&label) {
            let _ = wv.with_webview(|w| crate::guard_webkit(&w.inner()));
        }
        Ok(())
    }

    pub fn bounds<R: Runtime>(app: &AppHandle<R>, id: &str, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
        if let Some(wv) = app.get_webview(&label_for(id)) {
            wv.set_position(LogicalPosition::new(x, y)).map_err(|e| e.to_string())?;
            wv.set_size(LogicalSize::new(w.max(1.0), h.max(1.0))).map_err(|e| e.to_string())?;
        }
        Ok(())
    }

    pub fn act<R: Runtime>(app: &AppHandle<R>, id: &str, action: &str) -> Result<(), String> {
        let Some(wv) = app.get_webview(&label_for(id)) else { return Ok(()) };
        match action {
            "hide" => wv.hide(),
            "show" => wv.show(),
            "close" => wv.close(),
            "reload" => wv.reload(),
            "back" => wv.eval("history.back()"),
            "forward" => wv.eval("history.forward()"),
            _ => return Err("Ação desconhecida".into()),
        }
        .map_err(|e| e.to_string())
    }

    pub fn hide_all<R: Runtime>(app: &AppHandle<R>) {
        for (l, wv) in app.webviews() {
            if l.starts_with("wapanel-") { let _ = wv.hide(); }
        }
    }
}

#[cfg(mobile)]
mod imp {
    use super::*;
    pub fn open<R: Runtime>(_: &AppHandle<R>, _: &str, _: &str, _: f64, _: f64, _: f64, _: f64) -> Result<(), String> { Err("unsupported".into()) }
    pub fn bounds<R: Runtime>(_: &AppHandle<R>, _: &str, _: f64, _: f64, _: f64, _: f64) -> Result<(), String> { Ok(()) }
    pub fn act<R: Runtime>(_: &AppHandle<R>, _: &str, _: &str) -> Result<(), String> { Ok(()) }
    pub fn hide_all<R: Runtime>(_: &AppHandle<R>) {}
}

/// Abre (ou mostra) o painel do WebApp no retângulo informado, em pixels lógicos da janela.
#[tauri::command]
pub fn webapp_panel_open<R: Runtime>(app: AppHandle<R>, id: String, url: String, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    imp::open(&app, &id, &url, x, y, w, h)
}

#[tauri::command]
pub fn webapp_panel_set_bounds<R: Runtime>(app: AppHandle<R>, id: String, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    imp::bounds(&app, &id, x, y, w, h)
}

/// Ações: hide, show, close, reload, back, forward.
#[tauri::command]
pub fn webapp_panel_action<R: Runtime>(app: AppHandle<R>, id: String, action: String) -> Result<(), String> {
    imp::act(&app, &id, &action)
}

#[tauri::command]
pub fn webapp_panel_hide_all<R: Runtime>(app: AppHandle<R>) {
    imp::hide_all(&app)
}
