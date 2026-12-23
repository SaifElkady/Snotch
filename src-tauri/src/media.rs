use std::collections::HashMap;
use std::ffi::c_void;
use std::thread;
use std::time::{Duration, Instant};

use base64::Engine;
use serde_json::{Map, Value};
use tauri::{AppHandle, Emitter, Manager};
use windows::core::PWSTR;
use windows::Media::Control::{
    GlobalSystemMediaTransportControlsSession, GlobalSystemMediaTransportControlsSessionManager,
};
use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};
use windows::Win32::Foundation::{CloseHandle, HWND, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
use windows::Win32::Graphics::Gdi::{
    GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetForegroundWindow, GetTopWindow, GetWindow, GetWindowLongPtrW, GetWindowRect,
    GetWindowThreadProcessId, IsIconic, IsWindowVisible, IsZoomed, GWL_EXSTYLE, GW_HWNDNEXT,
};

use crate::media_logic::{is_desktop_class, mime_of};
use crate::state::AppState;
use crate::window::set_fullscreen_hidden;

#[derive(Clone)]
struct WinCache {
    kind: &'static str,
    exe: String,
    full: bool,
    full_at: Option<Instant>,
}

struct FgInfo {
    kind: &'static str,
    exe: String,
    full: bool,
}

fn null_hwnd() -> HWND {
    HWND(std::ptr::null_mut())
}

fn is_cloaked(hwnd: HWND) -> bool {
    let mut cloaked: u32 = 0;
    unsafe {
        DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut _ as *mut c_void,
            std::mem::size_of::<u32>() as u32,
        )
        .is_ok()
            && cloaked != 0
    }
}

fn window_class(hwnd: HWND) -> String {
    let mut buf = [0u16; 64];
    let n = unsafe { GetClassNameW(hwnd, &mut buf) };
    if n <= 0 {
        return String::new();
    }
    String::from_utf16_lossy(&buf[..n as usize])
}

fn process_name(pid: u32) -> String {
    if pid == 0 {
        return String::new();
    }
    unsafe {
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return String::new();
        };
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut len,
        )
        .is_ok();
        let _ = CloseHandle(handle);
        if !ok || len == 0 {
            return String::new();
        }
        let full = String::from_utf16_lossy(&buf[..len as usize]);
        let stem = full.rsplit(['\\', '/']).next().unwrap_or(full.as_str());
        if stem.len() > 4 && stem[stem.len() - 4..].eq_ignore_ascii_case(".exe") {
            stem[..stem.len() - 4].to_string()
        } else {
            stem.to_string()
        }
    }
}

fn window_info(hwnd: HWND, own_pid: u32, cache: &mut HashMap<isize, WinCache>) -> WinCache {
    let key = hwnd.0 as isize;
    if let Some(found) = cache.get(&key) {
        return found.clone();
    }
    let class = window_class(hwnd);
    let mut pid = 0u32;
    unsafe {
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
    }
    let kind = if pid == own_pid {
        "self"
    } else if is_desktop_class(&class) {
        "desktop"
    } else {
        "app"
    };
    let info = WinCache {
        kind,
        exe: process_name(pid),
        full: false,
        full_at: None,
    };
    if cache.len() > 400 {
        cache.clear();
    }
    cache.insert(key, info.clone());
    info
}

fn find_active_app(own_pid: u32) -> HWND {
    unsafe {
        let Ok(mut w) = GetTopWindow(None) else {
            return null_hwnd();
        };
        let mut guard = 0;
        while !w.0.is_null() && guard < 1024 {
            guard += 1;
            if IsWindowVisible(w).as_bool() && !IsIconic(w).as_bool() && !is_cloaked(w) {
                let mut pid = 0u32;
                GetWindowThreadProcessId(w, Some(&mut pid));
                if pid != own_pid {
                    let ex = GetWindowLongPtrW(w, GWL_EXSTYLE);
                    if (ex & 0x80) == 0 && (ex & 0x0800_0000) == 0 {
                        let cls = window_class(w);
                        if !is_desktop_class(&cls) {
                            let mut r = RECT::default();
                            if GetWindowRect(w, &mut r).is_ok()
                                && (r.right - r.left) > 0
                                && (r.bottom - r.top) > 0
                            {
                                return w;
                            }
                        }
                    }
                }
            }
            w = match GetWindow(w, GW_HWNDNEXT) {
                Ok(next) => next,
                Err(_) => break,
            };
        }
        null_hwnd()
    }
}

fn fg_info(own_pid: u32, cache: &mut HashMap<isize, WinCache>) -> FgInfo {
    let fg = unsafe { GetForegroundWindow() };
    if fg.0.is_null() {
        return FgInfo {
            kind: "desktop",
            exe: String::new(),
            full: false,
        };
    }
    let initial = window_info(fg, own_pid, cache);
    let stale = initial.kind == "app"
        && (unsafe { IsIconic(fg) }.as_bool()
            || !unsafe { IsWindowVisible(fg) }.as_bool()
            || is_cloaked(fg));
    let mut active = fg;
    let mut selected = initial;
    if selected.kind == "self" || stale {
        let app_hwnd = find_active_app(own_pid);
        if app_hwnd.0.is_null() {
            return FgInfo {
                kind: "desktop",
                exe: String::new(),
                full: false,
            };
        }
        active = app_hwnd;
        selected = window_info(app_hwnd, own_pid, cache);
    }
    if selected.kind == "app" {
        let now = Instant::now();
        let needs_check = match selected.full_at {
            None => true,
            Some(at) => now.duration_since(at) >= Duration::from_millis(450),
        };
        if needs_check {
            let mut full = false;
            if !unsafe { IsZoomed(active) }.as_bool()
                && unsafe { IsWindowVisible(active) }.as_bool()
            {
                let mut r = RECT::default();
                if unsafe { GetWindowRect(active, &mut r) }.is_ok() {
                    let mut mi = MONITORINFO {
                        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                        ..Default::default()
                    };
                    let mon = unsafe { MonitorFromWindow(active, MONITOR_DEFAULTTONEAREST) };
                    if unsafe { GetMonitorInfoW(mon, &mut mi) }.as_bool() {
                        let m = mi.rcMonitor;
                        full = (r.left - m.left).abs() <= 2
                            && (r.top - m.top).abs() <= 2
                            && (r.right - m.right).abs() <= 2
                            && (r.bottom - m.bottom).abs() <= 2;
                    }
                }
            }
            selected.full = full;
            selected.full_at = Some(now);
            cache.insert(active.0 as isize, selected.clone());
        }
    }
    FgInfo {
        kind: selected.kind,
        exe: selected.exe,
        full: selected.full,
    }
}

fn round2(v: f64) -> f64 {
    if v.is_finite() {
        (v * 100.0).round() / 100.0
    } else {
        0.0
    }
}

fn playback_status_name(code: i32) -> &'static str {
    match code {
        0 => "Closed",
        1 => "Opened",
        2 => "Changing",
        3 => "Stopped",
        4 => "Playing",
        5 => "Paused",
        _ => "Closed",
    }
}

fn thumb_bytes(reference: &IRandomAccessStreamReference) -> Option<Vec<u8>> {
    let stream = reference.OpenReadAsync().ok()?.join().ok()?;
    let size = stream.Size().ok()? as usize;
    if size == 0 || size > 2_097_152 {
        return None;
    }
    let input = stream.GetInputStreamAt(0).ok()?;
    let reader = DataReader::CreateDataReader(&input).ok()?;
    let loaded = reader.LoadAsync(size as u32).ok()?.join().ok()? as usize;
    if loaded == 0 {
        return None;
    }
    let mut buf = vec![0u8; loaded];
    reader.ReadBytes(&mut buf).ok()?;
    if buf.is_empty() {
        None
    } else {
        Some(buf)
    }
}

fn build_media(
    session: &GlobalSystemMediaTransportControlsSession,
    last_key: &mut Option<String>,
    thumb: &mut String,
    mime: &mut &'static str,
    tries: &mut u32,
    sent: &mut bool,
) -> Map<String, Value> {
    let mut obj = Map::new();
    let props = session
        .TryGetMediaPropertiesAsync()
        .ok()
        .and_then(|op| op.join().ok());
    let title = props
        .as_ref()
        .and_then(|p| p.Title().ok())
        .map(|h| h.to_string_lossy())
        .unwrap_or_default();
    let artist = props
        .as_ref()
        .and_then(|p| p.Artist().ok())
        .map(|h| h.to_string_lossy())
        .unwrap_or_default();
    let album = props
        .as_ref()
        .and_then(|p| p.AlbumTitle().ok())
        .map(|h| h.to_string_lossy())
        .unwrap_or_default();
    let status_code = session
        .GetPlaybackInfo()
        .ok()
        .and_then(|i| i.PlaybackStatus().ok())
        .map(|s| s.0)
        .unwrap_or(3);
    let (pos, dur) = match session.GetTimelineProperties().ok() {
        Some(tl) => {
            let pos = tl
                .Position()
                .map(|ts| ts.Duration as f64 / 1e7)
                .unwrap_or(0.0);
            let start = tl
                .StartTime()
                .map(|ts| ts.Duration as f64 / 1e7)
                .unwrap_or(0.0);
            let end = tl
                .EndTime()
                .map(|ts| ts.Duration as f64 / 1e7)
                .unwrap_or(0.0);
            (round2(pos), round2(end - start))
        }
        None => (0.0, 0.0),
    };
    let app_id = session
        .SourceAppUserModelId()
        .map(|h| h.to_string_lossy())
        .unwrap_or_default();
    let key = format!("{}|{}|{}", app_id, title, artist);
    let is_new = last_key.as_deref() != Some(key.as_str());
    if is_new {
        *last_key = Some(key);
        thumb.clear();
        *mime = "";
        *tries = 0;
        *sent = false;
    }

    obj.insert("title".into(), Value::String(title));
    obj.insert("artist".into(), Value::String(artist));
    obj.insert("album".into(), Value::String(album));
    obj.insert("app".into(), Value::String(app_id));
    obj.insert(
        "status".into(),
        Value::String(playback_status_name(status_code).to_string()),
    );
    obj.insert("pos".into(), Value::from(pos));
    obj.insert("dur".into(), Value::from(dur));
    if is_new {
        obj.insert("new".into(), Value::Bool(true));
    }

    if thumb.is_empty() && *tries < 15 {
        if let Some(p) = props.as_ref() {
            if let Ok(reference) = p.Thumbnail() {
                *tries += 1;
                if let Some(bytes) = thumb_bytes(&reference) {
                    *mime = mime_of(&bytes);
                    *thumb = base64::engine::general_purpose::STANDARD.encode(&bytes);
                }
            }
        }
    }
    if !thumb.is_empty() && !*sent {
        *sent = true;
        obj.insert("thumb".into(), Value::String(thumb.clone()));
        obj.insert("mime".into(), Value::String((*mime).to_string()));
    }
    obj.insert("tries".into(), Value::from(*tries));
    obj
}

fn apply_fg_side_effects(app: &AppHandle, fg: &FgInfo) {
    if !fg.exe.is_empty() {
        let lower = fg.exe.to_ascii_lowercase();
        let stem = if lower.ends_with(".exe") {
            &lower[..lower.len() - 4]
        } else {
            lower.as_str()
        };
        let state = app.state::<AppState>();
        *state.fg_exe.lock().unwrap_or_else(|e| e.into_inner()) = stem.to_string();
    }
    set_fullscreen_hidden(app, fg.full);
}

/// Seeks the current media session to `position` seconds.
/// Returns false when there is no session or the app rejects the seek.
pub fn seek_current_session(position: f64) -> bool {
    if !position.is_finite() || position < 0.0 {
        return false;
    }
    let manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
        .ok()
        .and_then(|op| op.join().ok());
    let Some(manager) = manager else {
        return false;
    };
    let Ok(session) = manager.GetCurrentSession() else {
        return false;
    };
    let ticks = (position * 10_000_000.0).round() as i64;
    session
        .TryChangePlaybackPositionAsync(ticks)
        .ok()
        .and_then(|op| op.join().ok())
        .unwrap_or(false)
}

pub fn spawn_media_worker(app: AppHandle) {
    thread::spawn(move || {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let own_pid = std::process::id();
        let mut cache: HashMap<isize, WinCache> = HashMap::new();
        let mut manager: Option<GlobalSystemMediaTransportControlsSessionManager> = None;
        let mut last_key: Option<String> = None;
        let mut thumb = String::new();
        let mut mime: &'static str = "";
        let mut tries: u32 = 0;
        let mut sent = false;
        let mut last_fg_key = String::new();
        let mut last_refresh: Option<Instant> = None;

        loop {
            let state = app.state::<AppState>();
            if state.is_quitting() {
                break;
            }
            let fg = fg_info(own_pid, &mut cache);
            let fg_key = format!("{}|{}|{}", fg.kind, fg.exe, fg.full);
            let now = Instant::now();
            let refresh = last_refresh
                .map(|at| now.duration_since(at) >= Duration::from_millis(380))
                .unwrap_or(true);

            if refresh {
                last_refresh = Some(now);
                if manager.is_none() {
                    manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
                        .ok()
                        .and_then(|op| op.join().ok());
                }
                let session = manager
                    .as_ref()
                    .and_then(|mgr| mgr.GetCurrentSession().ok());
                let mut msg = match session.as_ref() {
                    Some(session) => build_media(
                        session,
                        &mut last_key,
                        &mut thumb,
                        &mut mime,
                        &mut tries,
                        &mut sent,
                    ),
                    None => {
                        last_key = None;
                        let mut obj = Map::new();
                        obj.insert("none".into(), Value::Bool(true));
                        obj
                    }
                };
                msg.insert("fg".into(), Value::String(fg.kind.to_string()));
                msg.insert("exe".into(), Value::String(fg.exe.clone()));
                msg.insert("full".into(), Value::Bool(fg.full));
                apply_fg_side_effects(&app, &fg);
                let _ = app.emit("media-state", Value::Object(msg));
                last_fg_key = fg_key;
            } else if fg_key != last_fg_key {
                apply_fg_side_effects(&app, &fg);
                let _ = app.emit(
                    "media-state",
                    serde_json::json!({
                        "fgOnly": true,
                        "fg": fg.kind,
                        "exe": fg.exe,
                        "full": fg.full,
                    }),
                );
                last_fg_key = fg_key;
            }
            thread::sleep(Duration::from_millis(140));
        }
    });
}
