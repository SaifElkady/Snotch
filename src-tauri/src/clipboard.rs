use std::sync::atomic::Ordering;
use std::sync::OnceLock;
use std::thread;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_clipboard_manager::ClipboardExt;
use windows::core::w;
use windows::Win32::Foundation::HGLOBAL;
use windows::Win32::System::DataExchange::{
    CloseClipboard, GetClipboardData, IsClipboardFormatAvailable, OpenClipboard,
    RegisterClipboardFormatW,
};
use windows::Win32::System::Memory::{GlobalLock, GlobalUnlock};

use crate::clip_filter::{is_sensitive_text, ClipboardFormats};
use crate::state::AppState;

fn format_ids() -> (u32, u32, u32) {
    static IDS: OnceLock<(u32, u32, u32)> = OnceLock::new();
    *IDS.get_or_init(|| unsafe {
        (
            RegisterClipboardFormatW(w!("ExcludeClipboardContentFromMonitorProcessing")),
            RegisterClipboardFormatW(w!("Clipboard Viewer Ignore")),
            RegisterClipboardFormatW(w!("CanIncludeInClipboardHistory")),
        )
    })
}

fn clipboard_formats() -> ClipboardFormats {
    let mut out = ClipboardFormats::default();
    let (exclude_fmt, ignore_fmt, history_fmt) = format_ids();
    unsafe {
        if OpenClipboard(None).is_err() {
            return out;
        }
        if exclude_fmt != 0 && IsClipboardFormatAvailable(exclude_fmt).is_ok() {
            out.exclude_monitor = true;
        }
        if ignore_fmt != 0 && IsClipboardFormatAvailable(ignore_fmt).is_ok() {
            out.viewer_ignore = true;
        }
        if history_fmt != 0 && IsClipboardFormatAvailable(history_fmt).is_ok() {
            if let Ok(handle) = GetClipboardData(history_fmt) {
                if !handle.0.is_null() {
                    let hglobal = HGLOBAL(handle.0);
                    let ptr = GlobalLock(hglobal);
                    if !ptr.is_null() {
                        let value = (ptr as *const u32).read_unaligned();
                        let _ = GlobalUnlock(hglobal);
                        if value == 0 {
                            out.can_include_history_zero = true;
                        }
                    }
                }
            }
        }
        let _ = CloseClipboard();
    }
    out
}

pub fn read_clipboard_text(app: &AppHandle) -> String {
    app.clipboard().read_text().unwrap_or_default()
}

pub fn write_clipboard(app: &AppHandle, text: &str) {
    let state = app.state::<AppState>();
    *state.last_clip.lock().unwrap_or_else(|e| e.into_inner()) = text.to_string();
    let _ = app.clipboard().write_text(text);
}

pub fn reset_last_clip(app: &AppHandle) {
    let state = app.state::<AppState>();
    let text = read_clipboard_text(app);
    *state.last_clip.lock().unwrap_or_else(|e| e.into_inner()) = text;
}

pub fn spawn_clipboard_poll(app: AppHandle) {
    thread::spawn(move || {
        reset_last_clip(&app);
        loop {
            thread::sleep(Duration::from_millis(700));
            let state = app.state::<AppState>();
            if state.is_quitting() {
                break;
            }
            let text = read_clipboard_text(&app);
            if state.clip_paused.load(Ordering::SeqCst) {
                *state.last_clip.lock().unwrap_or_else(|e| e.into_inner()) = text;
                continue;
            }
            if text.is_empty() {
                continue;
            }
            {
                let mut last = state.last_clip.lock().unwrap_or_else(|e| e.into_inner());
                if *last == text {
                    continue;
                }
                *last = text.clone();
            }
            let fg = state
                .fg_exe
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .clone();
            if is_sensitive_text(&text, clipboard_formats(), &fg) {
                let mut skip_slot = state.last_skip_at.lock().unwrap_or_else(|e| e.into_inner());
                let now = Instant::now();
                let should_emit = match *skip_slot {
                    None => true,
                    Some(prev) => now.duration_since(prev) > Duration::from_millis(8000),
                };
                if should_emit {
                    *skip_slot = Some(now);
                    drop(skip_slot);
                    let _ = app.emit("clip-skip", ());
                }
            } else {
                let _ = app.emit("clip", text);
            }
        }
    });
}
