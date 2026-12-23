pub mod bounds;
pub mod clip_filter;
pub mod clipboard;
pub mod input;
pub mod location;
pub mod media;
pub mod media_logic;
pub mod recorder;
pub mod state;
pub mod stats;
pub mod tray;
pub mod window;

use serde_json::{json, Value};
use std::sync::atomic::Ordering;
use std::thread;
use std::time::Duration;
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Emitter, Manager, RunEvent, WindowEvent};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_notification::NotificationExt;

use bounds::DisplayInfo;
use recorder::{RecorderEvent, RecorderPhase};
use state::AppState;

fn update_selected_display(app: &AppHandle, id: &str) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    let list = window::list_displays(&win);
    let chosen = if id != "primary" && list.iter().any(|d| d.id == id) {
        id.to_string()
    } else {
        "primary".to_string()
    };
    let state = app.state::<AppState>();
    *state
        .selected_display
        .lock()
        .unwrap_or_else(|e| e.into_inner()) = chosen;
}

#[tauri::command]
fn ignore_mouse(app: AppHandle, ignore: bool) {
    let state = app.state::<AppState>();
    state.ignore.store(ignore, Ordering::SeqCst);
    if let Some(win) = app.get_webview_window("main") {
        window::set_ignore_cursor(&win, ignore);
    }
}

#[tauri::command]
fn watch_cursor(app: AppHandle, on: bool) {
    let state = app.state::<AppState>();
    state.watch_on.store(on, Ordering::SeqCst);
}

#[tauri::command]
fn media_key(key: String) {
    input::media_key(&key);
}

#[tauri::command]
fn media_seek(pos: f64) -> bool {
    media::seek_current_session(pos)
}

#[tauri::command]
fn copy_text(app: AppHandle, text: String) {
    clipboard::write_clipboard(&app, &text);
}

/// Stops an active recording (finalizing its MP4) and emits the stopped event.
fn stop_recording(app: &AppHandle) {
    let state = app.state::<AppState>();
    if let Some(file) = state.recorder_stop() {
        let _ = app.emit("stopped", RecorderEvent::stopped(file));
    }
}

/// Single exit path for the UI, tray, and window close: finalizes any active
/// recording before the process exits.
pub(crate) fn shutdown(app: &AppHandle) {
    stop_recording(app);
    let state = app.state::<AppState>();
    state.quitting.store(true, Ordering::SeqCst);
    app.exit(0);
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    shutdown(&app);
}

#[tauri::command]
fn notify(app: AppHandle, title: String, body: String) {
    let _ = app.notification().builder().title(title).body(body).show();
}

#[tauri::command]
fn tool(app: AppHandle, name: String) -> bool {
    let state = app.state::<AppState>();
    match name.as_str() {
        "shot" => input::open_screen_clip(),
        "rec" => input::press_keys(&[0x5b, 0x10, 0x52]),
        "awake" => {
            let next = !state.awake.load(Ordering::SeqCst);
            state.awake.store(next, Ordering::SeqCst);
        }
        "lock" => input::lock_workstation(),
        "calc" => input::open_calc(),
        "task" => input::open_task_manager(),
        _ => {}
    }
    state.awake.load(Ordering::SeqCst)
}

#[tauri::command]
fn stats_sub(app: AppHandle, on: bool) {
    let state = app.state::<AppState>();
    state.stats_on.store(on, Ordering::SeqCst);
}

#[tauri::command]
fn startup_get(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
fn startup_set(app: AppHandle, enabled: bool) {
    let result = if enabled {
        app.autolaunch().enable()
    } else {
        app.autolaunch().disable()
    };
    if result.is_ok() {
        tray::rebuild_tray(&app);
    }
}

#[tauri::command]
fn set_lang(app: AppHandle, lang: String) {
    let normalized = state::normalize_lang(&lang).to_string();
    let state = app.state::<AppState>();
    *state.lang.lock().unwrap_or_else(|e| e.into_inner()) = normalized;
    state.save_state();
    tray::rebuild_tray(&app);
}

#[tauri::command]
fn position_set(app: AppHandle) {
    window::apply_bounds(&app);
}

#[tauri::command]
fn displays_get(app: AppHandle) -> Vec<DisplayInfo> {
    match app.get_webview_window("main") {
        Some(win) => window::list_displays(&win),
        None => Vec::new(),
    }
}

#[tauri::command]
fn set_display(app: AppHandle, id: String) -> Vec<DisplayInfo> {
    update_selected_display(&app, &id);
    window::apply_bounds(&app);
    let list = displays_get(app.clone());
    let _ = app.emit("displays-changed", &list);
    list
}

#[tauri::command]
fn island_size(app: AppHandle, w: f64, h: f64) {
    let state = app.state::<AppState>();
    let width = if w.is_finite() && w > 0.0 {
        w.round() as i32
    } else {
        state::DEFAULT_ISLAND_W
    };
    let height = if h.is_finite() && h > 0.0 {
        h.round() as i32
    } else {
        state::DEFAULT_ISLAND_H
    };
    *state.island_w.lock().unwrap_or_else(|e| e.into_inner()) = width;
    *state.island_h.lock().unwrap_or_else(|e| e.into_inner()) = height;
    window::apply_bounds(&app);
}

#[tauri::command]
fn clip_pause(app: AppHandle, paused: bool) {
    let state = app.state::<AppState>();
    state.clip_paused.store(paused, Ordering::SeqCst);
    clipboard::reset_last_clip(&app);
}

/// Monitor hosting the island window (falls back to the primary monitor).
fn capture_monitor(app: &AppHandle) -> Option<windows_capture::monitor::Monitor> {
    if let Some(win) = app.get_webview_window("main") {
        if let Ok(pos) = win.outer_position() {
            let point = windows::Win32::Foundation::POINT { x: pos.x, y: pos.y };
            let monitor = unsafe {
                windows::Win32::Graphics::Gdi::MonitorFromPoint(
                    point,
                    windows::Win32::Graphics::Gdi::MONITOR_DEFAULTTONEAREST,
                )
            };
            return Some(windows_capture::monitor::Monitor::from_raw_hmonitor(
                monitor.0,
            ));
        }
    }
    windows_capture::monitor::Monitor::primary().ok()
}

fn recorder_error(app: &AppHandle, message: impl Into<String>) -> bool {
    let state = app.state::<AppState>();
    *state.rec_phase.lock().unwrap_or_else(|e| e.into_inner()) = RecorderPhase::Error;
    let _ = app.emit("error", RecorderEvent::error(message));
    false
}

#[tauri::command]
fn rec_start(app: AppHandle) -> bool {
    let state = app.state::<AppState>();
    {
        let phase = state.rec_phase.lock().unwrap_or_else(|e| e.into_inner());
        if !phase.can_start() {
            return false;
        }
    }

    if let Err(message) = recorder::capture_preflight() {
        return recorder_error(&app, message);
    }

    let dir = app
        .path()
        .video_dir()
        .map(|v| v.join("Snotch"))
        .unwrap_or_else(|_| std::path::PathBuf::from(recorder::RECORDINGS_DIR));
    let file = recorder::recording_file_name_in(&dir, std::time::SystemTime::now());
    let Some(monitor) = capture_monitor(&app) else {
        return recorder_error(&app, "No display available for recording");
    };

    match recorder::CaptureSession::start(&file, monitor) {
        Ok(session) => {
            let mut phase = state.rec_phase.lock().unwrap_or_else(|e| e.into_inner());
            *state.rec_session.lock().unwrap_or_else(|e| e.into_inner()) = Some(session);
            *state.rec_file.lock().unwrap_or_else(|e| e.into_inner()) =
                Some(file.to_string_lossy().to_string());
            *phase = RecorderPhase::Recording;
            drop(phase);
            let _ = app.emit("recording", RecorderEvent::recording());

            // Surface encoder/capture-thread failures that happen after start.
            let watch_app = app.clone();
            thread::spawn(move || loop {
                thread::sleep(Duration::from_millis(500));
                let state = watch_app.state::<AppState>();
                let recording = *state.rec_phase.lock().unwrap_or_else(|e| e.into_inner())
                    == RecorderPhase::Recording;
                if !recording {
                    break;
                }
                let finished = state
                    .rec_session
                    .lock()
                    .unwrap_or_else(|e| e.into_inner())
                    .as_ref()
                    .is_some_and(|session| session.is_finished());
                if finished {
                    if state.recorder_fail() {
                        let _ = watch_app.emit(
                            "error",
                            RecorderEvent::error("Screen capture stopped unexpectedly"),
                        );
                    }
                    break;
                }
            });
            true
        }
        Err(message) => recorder_error(&app, message),
    }
}

#[tauri::command]
fn rec_stop(app: AppHandle) -> bool {
    let state = app.state::<AppState>();
    match state.recorder_stop() {
        Some(file) => {
            let _ = app.emit("stopped", RecorderEvent::stopped(file));
            true
        }
        None => false,
    }
}

#[tauri::command]
fn rec_fail(app: AppHandle, message: String) -> bool {
    let state = app.state::<AppState>();
    if !state.recorder_fail() {
        return false;
    }
    let _ = app.emit("error", RecorderEvent::error(message));
    true
}

/// Percentage of a download completed, rounded down; `None` when the total is unknown.
fn progress_pct(downloaded: u64, total: Option<u64>) -> Option<u8> {
    total
        .filter(|t| *t > 0)
        .map(|t| ((downloaded.min(t) * 100) / t) as u8)
}

#[derive(serde::Serialize)]
struct UpdateStatus {
    current: String,
    available: Option<String>,
}

#[tauri::command]
async fn app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
async fn update_check(app: AppHandle) -> Result<UpdateStatus, String> {
    use tauri_plugin_updater::UpdaterExt;
    let updater = app.updater().map_err(|e| e.to_string())?;
    let update = updater.check().await.map_err(|e| e.to_string())?;
    Ok(UpdateStatus {
        current: app.package_info().version.to_string(),
        available: update.map(|u| u.version),
    })
}

/// Downloads and verifies an update, then keeps the payload in memory until
/// the user chooses to restart and install it.
#[tauri::command]
async fn update_install(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    let updater = app.updater().map_err(|e| e.to_string())?;
    let update = updater
        .check()
        .await
        .map_err(|e| e.to_string())?
        .ok_or_else(|| "No update available".to_string())?;

    let mut downloaded = 0u64;
    let emitter = app.clone();
    let bytes = update
        .download(
            move |chunk, total| {
                downloaded += chunk as u64;
                let _ = emitter.emit(
                    "update-progress",
                    json!({
                        "downloaded": downloaded,
                        "total": total,
                        "pct": progress_pct(downloaded, total),
                    }),
                );
            },
            || {},
        )
        .await
        .map_err(|e| e.to_string())?;

    let state = app.state::<AppState>();
    *state
        .pending_update
        .lock()
        .unwrap_or_else(|e| e.into_inner()) = Some(bytes);
    let _ = app.emit("update-ready", ());
    Ok(())
}

/// Installs the verified update staged by `update_install` and restarts the app.
#[tauri::command]
async fn restart_app(app: AppHandle) -> Result<(), String> {
    use tauri_plugin_updater::UpdaterExt;
    let state = app.state::<AppState>();
    let bytes = state
        .pending_update
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .take()
        .ok_or_else(|| "No update is ready to install".to_string())?;
    let updater = app.updater().map_err(|e| e.to_string())?;
    let result = async {
        let update = updater
            .check()
            .await
            .map_err(|e| e.to_string())?
            .ok_or_else(|| "Update is no longer available".to_string())?;
        update.install(&bytes).map_err(|e| e.to_string())
    }
    .await;
    if let Err(error) = result {
        *state
            .pending_update
            .lock()
            .unwrap_or_else(|e| e.into_inner()) = Some(bytes);
        return Err(error);
    }
    app.restart();
}

#[tauri::command]
fn open_url(url: String) -> bool {
    // Only the app's own links can be opened from the renderer.
    const ALLOWED: [&str; 2] = [
        "https://saifelkady.pages.dev",
        "https://github.com/SaifElkady/Snotch",
    ];
    if !ALLOWED.contains(&url.as_str()) {
        return false;
    }
    input::open_url(&url);
    true
}

#[tauri::command]
fn volume(app: AppHandle, dir: i32) {
    if dir != 0 {
        input::queue_volume(app, dir);
    }
}

#[tauri::command]
async fn volume_get() -> Option<u32> {
    tauri::async_runtime::spawn_blocking(input::read_volume)
        .await
        .ok()
        .flatten()
}

#[tauri::command]
async fn detect_location() -> Value {
    tauri::async_runtime::spawn_blocking(location::detect_location_blocking)
        .await
        .unwrap_or_else(|_| json!({ "ok": false }))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let state = app.state::<AppState>();
            if !state.fs_hidden.load(Ordering::SeqCst) {
                if let Some(win) = app.get_webview_window("main") {
                    window::show_inactive(&win);
                }
            }
        }))
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .app_name("Snotch")
                .build(),
        )
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let handle = app.handle().clone();
            let config_dir = app
                .path()
                .app_config_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("com.saif.snotch"));
            let lang = state::load_state_lang(&config_dir);
            app.manage(AppState::new(config_dir.join("state.json"), lang));

            tray::init(&handle)?;
            window::apply_bounds(&handle);

            window::spawn_cursor_poll(handle.clone());
            window::spawn_monitor_watch(handle.clone());
            media::spawn_media_worker(handle.clone());
            clipboard::spawn_clipboard_poll(handle.clone());
            stats::spawn_stats_worker(handle.clone());
            input::spawn_awake_keeper(handle.clone());

            // Defensive initial show in case page-load notification is missed.
            let fallback = handle.clone();
            thread::spawn(move || {
                thread::sleep(Duration::from_millis(400));
                let state = fallback.state::<AppState>();
                if state.is_quitting() || state.fs_hidden.load(Ordering::SeqCst) {
                    return;
                }
                if let Some(win) = fallback.get_webview_window("main") {
                    window::apply_bounds(&fallback);
                    window::set_ignore_cursor(&win, true);
                    window::show_inactive(&win);
                }
            });
            Ok(())
        })
        .on_page_load(|webview, payload| {
            if webview.label() != "main" || payload.event() != PageLoadEvent::Finished {
                return;
            }
            let app = webview.app_handle().clone();
            let state = app.state::<AppState>();
            if state.is_quitting() || state.fs_hidden.load(Ordering::SeqCst) {
                return;
            }
            if let Some(win) = app.get_webview_window("main") {
                window::apply_bounds(&app);
                window::set_ignore_cursor(&win, true);
                window::show_inactive(&win);
            }
        })
        .on_window_event(|win, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                let app = win.app_handle().clone();
                shutdown(&app);
            }
        })
        .invoke_handler(tauri::generate_handler![
            ignore_mouse,
            watch_cursor,
            media_key,
            media_seek,
            copy_text,
            quit_app,
            notify,
            tool,
            stats_sub,
            startup_get,
            startup_set,
            set_lang,
            position_set,
            displays_get,
            set_display,
            island_size,
            clip_pause,
            volume,
            volume_get,
            detect_location,
            rec_start,
            rec_stop,
            rec_fail,
            app_version,
            update_check,
            update_install,
            restart_app,
            open_url,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Snotch")
        .run(|app, event| {
            if let RunEvent::ExitRequested { .. } | RunEvent::Exit = event {
                if let Some(state) = app.try_state::<AppState>() {
                    state.quitting.store(true, Ordering::SeqCst);
                }
                if app.try_state::<AppState>().is_some() {
                    stop_recording(app);
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn progress_pct_is_bounded_and_handles_unknown_total() {
        assert_eq!(progress_pct(0, Some(100)), Some(0));
        assert_eq!(progress_pct(25, Some(100)), Some(25));
        assert_eq!(progress_pct(100, Some(100)), Some(100));
        assert_eq!(progress_pct(150, Some(100)), Some(100));
        assert_eq!(progress_pct(10, None), None);
        assert_eq!(progress_pct(10, Some(0)), None);
    }
}
