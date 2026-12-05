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

#[cfg(all(desktop, not(target_os = "linux")))]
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


/// Linux (WebKitGTK): o Tauri empilha webviews filhas numa caixa vertical — o site acabava embaixo do app,
/// ocupando a largura toda ("janelas cruzadas"). Aqui a página principal fica dentro de um `GtkOverlay` e cada
/// WebApp é uma WebKitWebView própria sobreposta exatamente no retângulo do painel.
#[cfg(target_os = "linux")]
pub mod imp {
    use super::*;
    use gtk::prelude::*;
    use std::{cell::RefCell, collections::HashMap};
    use tauri::Manager;
    use webkit2gtk::{CookieManagerExt, PermissionRequestExt, URIRequestExt, SettingsExt, WebContextExt, WebViewExt, WebsiteDataManagerExt};

    thread_local! {
        static OVERLAY: RefCell<Option<gtk::Overlay>> = const { RefCell::new(None) };
        static VIEWS: RefCell<HashMap<String, webkit2gtk::WebView>> = RefCell::new(HashMap::new());
        static CTX: RefCell<Option<webkit2gtk::WebContext>> = const { RefCell::new(None) };
        /// Retângulo exato (x, y, largura, altura) de cada painel: o site não pode crescer além dele
        static RECTS: RefCell<HashMap<String, (i32, i32, i32, i32)>> = RefCell::new(HashMap::new());
    }

    // ---------- Soltar arquivos (gerenciador de arquivos ou anexos arrastados do e-mail) ----------
    thread_local! {
        static DROPPING: RefCell<Option<(i32, i32)>> = const { RefCell::new(None) };
    }

    fn file_paths(uris: &[gtk::glib::GString]) -> Vec<String> {
        uris.iter()
            .filter_map(|u| gtk::glib::filename_from_uri(u.as_str()).ok().map(|(p, _)| p.to_string_lossy().into_owned()))
            .filter(|p| std::path::Path::new(p).is_file())
            .collect()
    }

    /// Intercepta o soltar de arquivos no nível do GTK. `only_external`: deixa arrastes internos com o WebKit.
    /// `deliver` recebe a webview, os caminhos e a posição do soltar.
    pub fn install_file_drop(view: &webkit2gtk::WebView, only_external: bool, deliver: impl Fn(&webkit2gtk::WebView, Vec<String>, i32, i32) + 'static) {
        let uri_list = gtk::gdk::Atom::intern("text/uri-list");
        let wants = move |w: &webkit2gtk::WebView, ctx: &gtk::gdk::DragContext| -> bool {
            if only_external && ctx.drag_get_source_widget().is_some() {
                return false;
            }
            let _ = w;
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
            let paths = file_paths(&data.uris());
            ctx.drag_finish(!paths.is_empty(), false, time);
            if !paths.is_empty() {
                deliver(w, paths, x, y);
            }
        });
    }

    /// Entrega os arquivos à página do WebApp como se tivessem sido soltos nela (WhatsApp, Drive, Telegram…).
    fn drop_into_page(v: &webkit2gtk::WebView, paths: Vec<String>, x: i32, y: i32) {
        use base64::Engine;
        let mut files = vec![];
        for p in paths.iter().take(10) {
            let path = std::path::Path::new(p);
            let Ok(meta) = std::fs::metadata(path) else { continue };
            if meta.len() > 64 * 1024 * 1024 {
                continue;
            }
            let Ok(bytes) = std::fs::read(path) else { continue };
            let name = path.file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_else(|| "arquivo".into());
            let mime = crate::commands::mime_for(path);
            files.push(serde_json::json!({ "name": name, "mime": mime, "data": base64::engine::general_purpose::STANDARD.encode(bytes) }));
        }
        if files.is_empty() {
            return;
        }
        let js = format!(
            // Sites como o WhatsApp Web só mostram a área "solte aqui" depois do dragenter (renderização assíncrona):
            // entra, espera a área aparecer e solta no elemento que estiver sob o cursor nesse momento.
            r#"(function(files,x,y){{try{{var dt=new DataTransfer();files.forEach(function(f){{var b=atob(f.data),u=new Uint8Array(b.length);for(var i=0;i<b.length;i++)u[i]=b.charCodeAt(i);dt.items.add(new File([u],f.name,{{type:f.mime}}));}});
var fire=function(el,t){{return el.dispatchEvent(new DragEvent(t,{{bubbles:true,cancelable:true,composed:true,dataTransfer:dt,clientX:x,clientY:y,screenX:x,screenY:y}}));}};
var at=function(){{return document.elementFromPoint(x,y)||document.body;}};
var el=at();fire(document.documentElement,'dragenter');fire(el,'dragenter');fire(el,'dragover');
setTimeout(function(){{var e2=at();if(e2!==el){{fire(e2,'dragenter');}}fire(e2,'dragover');
setTimeout(function(){{var e3=at();fire(e3,'dragover');fire(e3,'drop');}},160);}},220);
}}catch(e){{console.error('gcp drop',e);}}}})({},{},{});"#,
            serde_json::Value::Array(files),
            x,
            y
        );
        #[allow(deprecated)]
        v.run_javascript(&js, None::<&gtk::gio::Cancellable>, |_| {});
    }

    /// Envolve a webview principal num GtkOverlay (chamado uma vez, na thread da interface).
    pub fn init(main: &webkit2gtk::WebView) {
        if OVERLAY.with(|o| o.borrow().is_some()) {
            return;
        }
        let Some(parent) = main.parent() else { return };
        let Ok(bx) = parent.downcast::<gtk::Box>() else { return };
        let pos = bx.children().iter().position(|c| c == main.upcast_ref::<gtk::Widget>()).unwrap_or(0);
        let overlay = gtk::Overlay::new();
        bx.remove(main);
        overlay.add(main);
        bx.pack_start(&overlay, true, true, 0);
        bx.reorder_child(&overlay, pos as i32);
        // Cada WebApp ocupa exatamente o retângulo do painel (sites com largura mínima maior não vazam
        // por cima da barra de ícones)
        overlay.connect_get_child_position(|_, child| {
            let name = child.widget_name();
            RECTS.with(|r| r.borrow().get(name.as_str()).map(|&(x, y, w, h)| gtk::gdk::Rectangle::new(x, y, w, h)))
        });
        overlay.show_all();
        OVERLAY.with(|o| *o.borrow_mut() = Some(overlay));
        // Arquivos soltos de fora (gerenciador de arquivos) na janela principal: o app lê e anexa,
        // em vez de o WebKit navegar para o arquivo.
        install_file_drop(main, true, |v, paths, x, y| {
            let js = format!("window.__gcpExternalDrop && window.__gcpExternalDrop({}, {}, {});", serde_json::json!(paths), x, y);
            #[allow(deprecated)]
            v.run_javascript(&js, None::<&gtk::gio::Cancellable>, |_| {});
        });
    }

    fn context(dir: &std::path::Path) -> webkit2gtk::WebContext {
        CTX.with(|c| {
            if let Some(ctx) = c.borrow().as_ref() {
                return ctx.clone();
            }
            let data = dir.join("webapps");
            let _ = std::fs::create_dir_all(&data);
            let mgr = webkit2gtk::WebsiteDataManager::builder()
                .base_data_directory(data.join("data").to_string_lossy().as_ref())
                .base_cache_directory(data.join("cache").to_string_lossy().as_ref())
                .build();
            if let Some(cm) = mgr.cookie_manager() {
                // sessões (Google, WhatsApp…) continuam logadas entre aberturas
                cm.set_persistent_storage(&data.join("cookies.sqlite").to_string_lossy(), webkit2gtk::CookiePersistentStorage::Sqlite);
                cm.set_accept_policy(webkit2gtk::CookieAcceptPolicy::NoThirdParty);
            }
            // Sites pesados (WhatsApp Web, Teams…) não podem tomar toda a RAM: o processo dos WebApps tem um teto
            // de memória; acima de 1/3 dele o WebKit já libera caches e, perto do teto, faz a limpeza agressiva.
            let mut pressure = webkit2gtk::MemoryPressureSettings::new();
            pressure.set_memory_limit(768);
            pressure.set_conservative_threshold(0.33);
            pressure.set_strict_threshold(0.6);
            pressure.set_poll_interval(15.0);
            let ctx = webkit2gtk::WebContext::builder().website_data_manager(&mgr).memory_pressure_settings(&pressure).build();
            // cache de documento (não de navegador completo): menos memória presa em páginas já visitadas
            ctx.set_cache_model(webkit2gtk::CacheModel::DocumentBrowser);
            *c.borrow_mut() = Some(ctx.clone());
            ctx
        })
    }

    fn place(v: &webkit2gtk::WebView, x: f64, y: f64, w: f64, h: f64) {
        let rect = (x.max(0.0).round() as i32, y.max(0.0).round() as i32, w.max(1.0).round() as i32, h.max(1.0).round() as i32);
        RECTS.with(|r| r.borrow_mut().insert(v.widget_name().to_string(), rect));
        v.queue_resize();
        if let Some(o) = OVERLAY.with(|o| o.borrow().clone()) {
            o.queue_resize();
        }
    }

    fn create<R: Runtime>(app: AppHandle<R>, id: String, dir: &std::path::Path, url: &str) -> webkit2gtk::WebView {
        let ctx = context(dir);
        let v = webkit2gtk::WebView::with_context(&ctx);
        if let Some(st) = WebViewExt::settings(&v) {
            st.set_user_agent(Some(CHROME_UA));
            st.set_enable_media_stream(true);
            st.set_enable_mediasource(true);
            st.set_enable_webrtc(true);
            st.set_javascript_can_open_windows_automatically(true);
            st.set_enable_developer_extras(false);
        }
        v.connect_permission_request(|_, req| {
            if req.is::<webkit2gtk::UserMediaPermissionRequest>() || req.is::<webkit2gtk::NotificationPermissionRequest>() {
                req.allow();
                return true;
            }
            false
        });
        // Links que pedem janela nova (login do Google, "abrir em nova aba") abrem no próprio painel
        v.connect_create(|view, action| {
            let a = action.clone();
            if let Some(uri) = a.request().and_then(|r| r.uri()).map(|u| u.to_string()) {
                view.load_uri(&uri);
            }
            None
        });
        // Falha de rede: página amigável em vez de tela branca
        v.connect_load_failed(|v, _, uri, err| {
            // cancelamentos e redirecionamentos (login do Google etc.) não são erro
            if err.matches(webkit2gtk::NetworkError::Cancelled) || err.matches(webkit2gtk::PolicyError::FrameLoadInterruptedByPolicyChange) || err.matches(webkit2gtk::PluginError::WillHandleLoad) {
                return false;
            }
            let esc = |s: &str| s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;").replace('"', "&quot;").replace('\'', "&#39;");
            let html = format!(
                "<html><body style=\"font-family:system-ui,sans-serif;display:grid;place-items:center;height:100vh;margin:0;background:#f6f5fb;color:#1e1b2e\"><div style=\"text-align:center;max-width:360px\"><div style=\"font-size:40px\">&#x1F310;</div><h2 style=\"margin:8px 0\">N\u{e3}o foi poss\u{ed}vel carregar</h2><p style=\"color:#6b6880\">{}</p><p style=\"color:#6b6880;font-size:13px;word-break:break-all\">{}</p><a href=\"{}\" style=\"display:inline-block;margin-top:10px;padding:10px 18px;border-radius:10px;background:#5b3df5;color:#fff;font-weight:700;text-decoration:none\">Tentar de novo</a></div></body></html>",
                esc(&err.to_string()), esc(uri), esc(uri)
            );
            v.load_alternate_html(&html, uri, None);
            true
        });
        // Progresso de carregamento para a barra do painel
        {
            use tauri::Emitter;
            let (a1, id1) = (app.clone(), id.clone());
            v.connect_estimated_load_progress_notify(move |v| {
                let _ = a1.emit("webapp-progress", serde_json::json!({ "id": id1, "progress": v.estimated_load_progress(), "loading": v.is_loading(), "canBack": v.can_go_back(), "canForward": v.can_go_forward(), "url": v.uri().map(|u| u.to_string()) }));
            });
            v.connect_load_changed(move |v, _| {
                let _ = app.emit("webapp-progress", serde_json::json!({ "id": id, "progress": v.estimated_load_progress(), "loading": v.is_loading(), "canBack": v.can_go_back(), "canForward": v.can_go_forward(), "url": v.uri().map(|u| u.to_string()) }));
            });
        }
        crate::guard_webkit(&v);
        install_file_drop(&v, false, drop_into_page);
        v.load_uri(url);
        v
    }

    pub fn open<R: Runtime>(app: &AppHandle<R>, id: &str, url: &str, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
        let label = label_for(id);
        let u = check_url(url)?.to_string();
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        let handle = app.clone();
        let raw_id = id.to_string();
        app.run_on_main_thread(move || {
            let Some(overlay) = OVERLAY.with(|o| o.borrow().clone()) else { return };
            VIEWS.with(|vs| {
                let mut vs = vs.borrow_mut();
                for (l, v) in vs.iter() {
                    if *l != label { v.hide(); }
                }
                let key = label.clone();
                let v = vs.entry(key).or_insert_with(|| {
                    let v = create(handle.clone(), raw_id.clone(), &dir, &u);
                    v.set_widget_name(&label);
                    overlay.add_overlay(&v);
                    v
                });
                place(v, x, y, w, h);
                v.show();
                v.grab_focus();
            });
        })
        .map_err(|e| e.to_string())
    }

    pub fn bounds<R: Runtime>(app: &AppHandle<R>, id: &str, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
        let label = label_for(id);
        app.run_on_main_thread(move || {
            VIEWS.with(|vs| if let Some(v) = vs.borrow().get(&label) { place(v, x, y, w, h) });
        })
        .map_err(|e| e.to_string())
    }

    pub fn act<R: Runtime>(app: &AppHandle<R>, id: &str, action: &str) -> Result<(), String> {
        if !["hide", "show", "close", "reload", "back", "forward"].contains(&action) {
            return Err("Ação desconhecida".into());
        }
        let label = label_for(id);
        let action = action.to_string();
        app.run_on_main_thread(move || {
            VIEWS.with(|vs| {
                let mut vs = vs.borrow_mut();
                if action == "close" {
                    if let Some(v) = vs.remove(&label) {
                        v.stop_loading();
                        if let Some(o) = OVERLAY.with(|o| o.borrow().clone()) { o.remove(&v); }
                        RECTS.with(|r| r.borrow_mut().remove(&label));
                        // O perfil fica no disco. Sem painéis, o contexto exclusivo
                        // dos WebApps pode liberar seus processos sem afetar o e-mail.
                        if vs.is_empty() {
                            CTX.with(|c| c.borrow_mut().take());
                        }
                    }
                    return;
                }
                let Some(v) = vs.get(&label) else { return };
                match action.as_str() {
                    "hide" => v.hide(),
                    "show" => v.show(),
                    "reload" => v.reload(),
                    "back" => v.go_back(),
                    "forward" => v.go_forward(),
                    _ => {}
                }
            });
        })
        .map_err(|e| e.to_string())
    }

    pub fn hide_all<R: Runtime>(app: &AppHandle<R>) {
        let _ = app.run_on_main_thread(|| VIEWS.with(|vs| vs.borrow().values().for_each(|v| v.hide())));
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
