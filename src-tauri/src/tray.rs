use tauri::menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Manager, Wry};
use tauri_plugin_autostart::ManagerExt;

use crate::state::{normalize_lang, AppState};

const STARTUP_ID: &str = "tray-startup";
const QUIT_ID: &str = "tray-quit";

fn labels(lang: &str) -> (&'static str, &'static str) {
    match normalize_lang(lang) {
        "ar" => ("التشغيل عند بدء التشغيل", "إغلاق Snotch"),
        _ => ("Launch at startup", "Quit"),
    }
}

fn build_menu(app: &AppHandle, lang: &str, startup_checked: bool) -> tauri::Result<Menu<Wry>> {
    let (startup_text, quit_text) = labels(lang);
    let startup = CheckMenuItem::with_id(
        app,
        STARTUP_ID,
        startup_text,
        true,
        startup_checked,
        None::<&str>,
    )?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, QUIT_ID, quit_text, true, None::<&str>)?;
    let items: [&dyn IsMenuItem<Wry>; 3] = [&startup, &separator, &quit];
    Menu::with_items(app, &items)
}

pub fn rebuild_tray(app: &AppHandle) {
    let state = app.state::<AppState>();
    let lang = state.lang.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let enabled = app.autolaunch().is_enabled().unwrap_or(false);
    let Ok(menu) = build_menu(app, &lang, enabled) else {
        return;
    };
    if let Some(tray) = app.tray_by_id("main") {
        let _ = tray.set_menu(Some(menu));
    }
}

pub fn init(app: &AppHandle) -> tauri::Result<()> {
    let state = app.state::<AppState>();
    let lang = state.lang.lock().unwrap_or_else(|e| e.into_inner()).clone();
    let enabled = app.autolaunch().is_enabled().unwrap_or(false);
    let menu = build_menu(app, &lang, enabled)?;
    let mut builder = TrayIconBuilder::with_id("main")
        .tooltip("Snotch")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id().as_ref() {
            STARTUP_ID => {
                let currently = app.autolaunch().is_enabled().unwrap_or(false);
                if currently {
                    let _ = app.autolaunch().disable();
                } else {
                    let _ = app.autolaunch().enable();
                }
                rebuild_tray(app);
            }
            QUIT_ID => {
                let state = app.state::<AppState>();
                state
                    .quitting
                    .store(true, std::sync::atomic::Ordering::SeqCst);
                app.exit(0);
            }
            _ => {}
        });
    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    } else if let Ok(icon) = tauri::image::Image::from_bytes(include_bytes!("../icons/32x32.png")) {
        builder = builder.icon(icon);
    }
    builder.build(app)?;
    Ok(())
}
