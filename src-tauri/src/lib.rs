//! GCP-Mail — núcleo nativo.
pub mod commands;
pub mod core;
pub mod updater;

use std::sync::Arc;

use tauri::{Emitter, Manager};

use crate::core::db::Db;
use crate::core::engine::Core;
use crate::core::secrets::Secrets;

pub struct AppState {
    pub core: Arc<Core>,
}

/// Mantém o app espelhado com o servidor quase em tempo real: a cada 45 s confere só a caixa de entrada
/// (novas mensagens, lidas/não lidas, favoritas e removidas em outro aparelho ou no webmail) e, no intervalo
/// escolhido nas configurações (mínimo de 2 min), faz a sincronização completa (Enviados, Arquivados,
/// adiados do Gmail etc.).
fn start_background_sync(core: Arc<Core>) {
    tauri::async_runtime::spawn(async move {
        let mut last_full = std::time::Instant::now();
        loop {
            tokio::time::sleep(std::time::Duration::from_secs(45)).await;
            let minutes = core
                .db
                .doc_get("settings", "app")
                .ok()
                .flatten()
                .and_then(|v| v.get("syncIntervalMinutes").and_then(|m| m.as_u64()))
                .unwrap_or(5)
                .clamp(2, 240);
            let full = last_full.elapsed().as_secs() >= minutes * 60;
            if full {
                last_full = std::time::Instant::now();
            }
            use futures::StreamExt;
            let ids = core.account_ids();
            futures::stream::iter(ids)
                .map(|id| {
                    let core = core.clone();
                    async move {
                        let folder = if full { None } else { core.db.folder_by_role(&id, "inbox") };
                        let _ = core.sync_account(&id, folder, 100).await;
                    }
                })
                .buffer_unordered(3)
                .collect::<Vec<()>>()
                .await;
        }
    });
}

/// Se o processo web do WebKit cair (falta de GPU/memória, site pesado), recarrega em vez de deixar a tela branca.
#[cfg(target_os = "linux")]
pub fn guard_webkit(view: &webkit2gtk::WebView) {
    use webkit2gtk::WebViewExt;
    let last = std::cell::Cell::new(None::<std::time::Instant>);
    view.connect_web_process_terminated(move |v, reason| {
        eprintln!("[gcp-mail] WebKitWebProcess terminou ({reason:?}); recarregando");
        let now = std::time::Instant::now();
        // evita laço: no máximo uma recarga a cada 10 s
        if last.get().map_or(true, |t| now.duration_since(t).as_secs() >= 10) {
            last.set(Some(now));
            v.reload();
        }
    });
}

/// Janela principal: links que pedem janela nova (target="_blank" no corpo dos e-mails, que roda isolado e
/// sem scripts — o WebKit não deixa o app tratar o clique ali dentro) abrem no navegador padrão do sistema.
#[cfg(target_os = "linux")]
pub fn open_new_windows_externally(view: &webkit2gtk::WebView, app: tauri::AppHandle) {
    use tauri::Emitter;
    use webkit2gtk::WebViewExt;
    view.connect_decide_policy(move |_, decision, kind| {
        use webkit2gtk::{glib::prelude::*, NavigationPolicyDecisionExt, PolicyDecisionExt, URIRequestExt};
        if kind != webkit2gtk::PolicyDecisionType::NewWindowAction {
            return false;
        }
        let uri = decision
            .downcast_ref::<webkit2gtk::NavigationPolicyDecision>()
            .and_then(|d| d.navigation_action())
            .and_then(|a| a.request())
            .and_then(|r| r.uri())
            .map(|u| u.to_string())
            .unwrap_or_default();
        let lower = uri.to_ascii_lowercase();
        if lower.starts_with("mailto:") {
            // mailto abre o editor do próprio GCP-Mail
            let _ = app.emit("open-mailto", uri.clone());
        } else if lower.starts_with("http://") || lower.starts_with("https://") {
            let _ = tauri_plugin_opener::open_url(uri.as_str(), None::<&str>);
        }
        decision.ignore();
        true
    });
}

/// Linux (WebKitGTK): arquivos soltos de fora (gerenciador de arquivos) na janela principal viram anexos
/// em vez de o WebKit navegar para o arquivo.
#[cfg(target_os = "linux")]
pub fn install_external_file_drop(view: &webkit2gtk::WebView) {
    use gtk::prelude::*;
    use std::cell::RefCell;
    use webkit2gtk::WebViewExt;
    thread_local! {
        static DROPPING: RefCell<Option<(i32, i32)>> = const { RefCell::new(None) };
    }
    let uri_list = gtk::gdk::Atom::intern("text/uri-list");
    let wants = move |_w: &webkit2gtk::WebView, ctx: &gtk::gdk::DragContext| -> bool {
        if ctx.drag_get_source_widget().is_some() {
            return false;
        }
        ctx.list_targets().contains(&uri_list)
    };
    let w1 = wants.clone();
    view.connect_drag_motion(move |w, ctx, _x, _y, time| {
        if !w1(w, ctx) {
            return false;
        }
        ctx.drag_status(gtk::gdk::DragAction::COPY, time);
        true
    });
    let w2 = wants.clone();
    view.connect_drag_drop(move |w, ctx, x, y, time| {
        if !w2(w, ctx) {
            return false;
        }
        DROPPING.with(|d| *d.borrow_mut() = Some((x, y)));
        w.drag_get_data(ctx, &uri_list, time);
        true
    });
    view.connect_drag_data_received(move |w, ctx, _x, _y, data, _info, time| {
        let Some((x, y)) = DROPPING.with(|d| d.borrow_mut().take()) else { return };
        w.stop_signal_emission_by_name("drag-data-received");
        let paths: Vec<String> = data
            .uris()
            .iter()
            .filter_map(|u| gtk::glib::filename_from_uri(u.as_str()).ok().map(|(p, _)| p.to_string_lossy().into_owned()))
            .filter(|p| std::path::Path::new(p).is_file())
            .collect();
        ctx.drag_finish(!paths.is_empty(), false, time);
        if !paths.is_empty() {
            let js = format!("window.__gcpExternalDrop && window.__gcpExternalDrop({}, {}, {});", serde_json::json!(paths), x, y);
            #[allow(deprecated)]
            w.run_javascript(&js, None::<&gtk::gio::Cancellable>, |_| {});
        }
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // WebKitGTK em Wayland/Hyprland (Omarchy) e GPUs NVIDIA: o renderizador DMA-BUF derruba o
    // WebKitWebProcess com frequência. Desliga-o por padrão (o usuário pode reativar com =0).
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_os::init());
    // A janela principal nunca sai do app: arquivo solto vira anexo (tratado na interface) e link externo
    // abre no navegador — antes, soltar um PDF fazia a janela inteira mostrar o arquivo.
    let builder = builder.plugin(
        tauri::plugin::Builder::<tauri::Wry, ()>::new("nav-guard")
            .on_navigation(|webview, url| {
                if webview.label() != "main" {
                    return true;
                }
                let local = matches!(url.host_str(), Some("localhost") | Some("127.0.0.1") | Some("tauri.localhost"));
                match url.scheme() {
                    "tauri" | "asset" | "ipc" | "data" | "blob" | "about" => true,
                    "http" | "https" if local => true,
                    "http" | "https" | "mailto" => {
                        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
                        false
                    }
                    _ => false,
                }
            })
            .build(),
    );
    #[cfg(any(target_os = "android", target_os = "ios"))]
    let builder = builder.plugin(tauri_plugin_biometric::init());
    // Lembra tamanho, posição e estado (maximizada) da janela entre aberturas.
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder.plugin(tauri_plugin_window_state::Builder::default().build());
    builder
        .setup(|app| {
            let dir = app.path().app_data_dir().expect("app data dir");
            std::fs::create_dir_all(&dir).ok();
            let db = Db::open(&dir.join("gcp-mail.db")).map_err(Box::<dyn std::error::Error>::from)?;
            let secrets = Secrets::open(dir.clone());
            let handle = app.handle().clone();
            let sink: crate::core::engine::EventSink = Arc::new(move |name: &str, payload: serde_json::Value| {
                let _ = handle.emit(name, payload);
            });
            commands::load_oauth_clients(&db);
            let core = Arc::new(Core::new(db, secrets, sink));
            // Linux (WebKitGTK): libera microfone e câmera para gravar áudio/vídeo no editor.
            #[cfg(target_os = "linux")]
            if let Some(w) = app.get_webview_window("main") {
                let app_handle = app.handle().clone();
                let _ = w.with_webview(move |wv| {
                    use webkit2gtk::{glib::prelude::*, PermissionRequestExt, SettingsExt, WebContextExt, WebViewExt};
                    let view = wv.inner();
                    crate::guard_webkit(&view);
                    if let Some(context) = view.context() {
                        context.set_spell_checking_enabled(true);
                    }
                    crate::open_new_windows_externally(&view, app_handle.clone());
                    crate::install_external_file_drop(&view);
                    if let Some(settings) = WebViewExt::settings(&view) {
                        settings.set_enable_media_stream(true);
                        settings.set_enable_mediasource(true);
                    }
                    view.connect_permission_request(|_, req| {
                        if req.is::<webkit2gtk::UserMediaPermissionRequest>() {
                            req.allow();
                            return true;
                        }
                        false
                    });
                });
            }
            start_background_sync(core.clone());
            app.manage(AppState { core });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_info,
            commands::providers_list,
            commands::provider_autoconfig,
            commands::account_test,
            commands::account_add,
            commands::account_update,
            commands::account_remove,
            commands::accounts_list,
            commands::sync_account,
            commands::sync_account_priority,
            commands::folders_list,
            commands::messages_query,
            commands::messages_count,
            commands::message_get,
            commands::message_set_flags,
            commands::message_move,
            commands::message_update_local,
            commands::cloud_sync,
            commands::accounts_reorder,
            commands::cloud_state_items,
            commands::cloud_state_apply,
            commands::server_search,
            commands::send_mail,
            commands::attachment_save,
            commands::attachments_zip,
            commands::attachment_data,
            commands::store_list,
            commands::store_get,
            commands::store_put,
            commands::store_delete,
            commands::secret_set,
            commands::secret_has,
            commands::secret_delete,
            commands::ai_chat,
            commands::ai_test,
            commands::http_get_text,
            commands::backup_export,
            commands::backup_import,
            commands::drive_backup_upload,
            commands::file_write_base64,
            commands::messages_fetch_older,
            commands::message_save_eml,
            commands::message_raw_base64,
            commands::http_image_data_url,
            commands::drive_backup_restore,
            commands::lock_set,
            commands::lock_enabled,
            commands::lock_verify,
            commands::open_url,
            commands::rules_reapply,
            commands::file_read_dropped,
            commands::oauth_set_client,
            commands::attachment_temp,
            updater::update_install_kind,
            updater::update_install,
            updater::app_restart,
            updater::app_exit,
            commands::messages_mark_all_read,
            commands::oauth_status,
            commands::oauth_sign_in,
            commands::oauth_sign_out,
            commands::oauth_fetch,
            commands::http_request,
            commands::file_write_text,
            commands::file_read_text,
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o GCP-Mail");
}
