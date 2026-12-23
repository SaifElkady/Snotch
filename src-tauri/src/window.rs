use std::sync::atomic::Ordering;
use std::thread;
use std::time::Duration;

use webview2_com::Microsoft::Web::WebView2::Win32::{
    ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
};
use windows::core::Interface;

use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewWindow};
use windows::Win32::Foundation::{HWND, POINT};
use windows::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE,
    SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOOWNERZORDER, SWP_NOSIZE, SWP_NOZORDER,
    SW_HIDE, SW_SHOWNOACTIVATE, WS_EX_LAYERED, WS_EX_TRANSPARENT,
};

use crate::bounds::{self, DisplayInfo};
use crate::state::AppState;

struct MonSnap {
    info: DisplayInfo,
    phys_x: i32,
    phys_y: i32,
    phys_w: i32,
    phys_h: i32,
    scale: f64,
}

fn snapshot(win: &WebviewWindow) -> Vec<MonSnap> {
    let monitors = match win.available_monitors() {
        Ok(list) => list,
        Err(_) => return Vec::new(),
    };
    let primary = win.primary_monitor().ok().flatten();
    let mut out = Vec::with_capacity(monitors.len());
    for (index, m) in monitors.iter().enumerate() {
        let pos = m.position();
        let size = m.size();
        let scale = {
            let s = m.scale_factor();
            if s.is_finite() && s > 0.0 {
                s
            } else {
                1.0
            }
        };
        let raw_name = m.name().cloned().unwrap_or_default();
        let clean = raw_name.trim_start_matches("\\\\.\\").to_string();
        let label = if clean.is_empty() {
            format!("Display {}", index + 1)
        } else {
            clean.clone()
        };
        let is_primary = match primary.as_ref() {
            Some(p) => p.position() == pos && p.size() == size,
            None => index == 0,
        };
        let id = format!(
            "{}:{}:{}:{}x{}",
            raw_name, pos.x, pos.y, size.width, size.height
        );
        let logical_w = (size.width as f64 / scale).round().max(1.0) as i32;
        let logical_h = (size.height as f64 / scale).round().max(1.0) as i32;
        out.push(MonSnap {
            info: DisplayInfo {
                id,
                name: clean,
                index,
                width: logical_w,
                height: logical_h,
                scale_factor: scale,
                primary: is_primary,
                label,
            },
            phys_x: pos.x,
            phys_y: pos.y,
            phys_w: size.width as i32,
            phys_h: size.height as i32,
            scale,
        });
    }
    out
}

pub fn list_displays(win: &WebviewWindow) -> Vec<DisplayInfo> {
    snapshot(win).into_iter().map(|m| m.info).collect()
}

/// Shows without activating, mirroring Electron's `showInactive()`.
///
/// We drive ShowWindow directly instead of Tauri's `show()` because tao's later
/// ApplyDiff calls can re-hide a raw-shown window when its internal VISIBLE flag
/// is unset. We also apply ignore-cursor state natively for the same reason.
pub fn show_inactive(win: &WebviewWindow) {
    if let Ok(hwnd) = win.hwnd() {
        unsafe {
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        }
    }
}

/// Asks WebView2 to trim its memory while the island is idle. Scripts and timers
/// keep running. Ignored on WebView2 runtimes without `ICoreWebView2_19`.
fn set_low_memory(win: &WebviewWindow, low: bool) {
    let _ = win.with_webview(move |webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else {
            return;
        };
        if let Ok(core) = core.cast::<ICoreWebView2_19>() {
            let level = if low {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
            } else {
                COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
            };
            let _ = core.SetMemoryUsageTargetLevel(level);
        }
    });
}

pub fn hide_window(win: &WebviewWindow) {
    set_low_memory(win, true);
    if let Ok(hwnd) = win.hwnd() {
        unsafe {
            let _ = ShowWindow(hwnd, SW_HIDE);
        }
    }
}

pub(crate) fn cursor_ex_style(ex: isize, ignore: bool) -> isize {
    let layered = WS_EX_LAYERED.0 as isize;
    let transparent = WS_EX_TRANSPARENT.0 as isize;
    if ignore {
        ex | layered | transparent
    } else {
        (ex | layered) & !transparent
    }
}

/// Recomputes the layered window hit-test area for the current window rectangle.
///
/// USER32 caches the hit-test bounds of a `WS_EX_LAYERED` window and does not
/// refresh them on a resize (even with `SWP_FRAMECHANGED`). That leaves
/// `WindowFromPoint`—and therefore WebView pointer events—clipped to an old
/// window size, so hovering the enlarged island fires a spurious mouseleave.
/// Toggling `WS_EX_LAYERED` off and on recomputes the region.
pub(crate) fn refresh_layered_region(hwnd: HWND) {
    unsafe {
        let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        let layered = WS_EX_LAYERED.0 as isize;
        if ex & layered == 0 {
            return;
        }
        let flags = SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED;
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex & !layered);
        let _ = SetWindowPos(hwnd, None, 0, 0, 0, 0, flags);
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex);
        let _ = SetWindowPos(hwnd, None, 0, 0, 0, 0, flags);
    }
}

pub fn set_ignore_cursor(win: &WebviewWindow, ignore: bool) {
    // Click-through means the pointer is off the island.
    set_low_memory(win, ignore);
    let Ok(hwnd) = win.hwnd() else {
        return;
    };
    unsafe {
        let ex = cursor_ex_style(GetWindowLongPtrW(hwnd, GWL_EXSTYLE), ignore);
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex);
        let _ = SetWindowPos(
            hwnd,
            None,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
        );
    }
    if !ignore {
        refresh_layered_region(hwnd);
    }
}

pub fn apply_bounds(app: &AppHandle) {
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    let state = app.state::<AppState>();
    let snaps = snapshot(&win);
    if snaps.is_empty() {
        return;
    }
    let infos: Vec<DisplayInfo> = snaps.iter().map(|s| s.info.clone()).collect();
    let pref = state
        .selected_display
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();
    let chosen = bounds::select_display(&pref, &infos)
        .map(|d| d.id.clone())
        .unwrap_or_else(|| infos[0].id.clone());
    let Some(mon) = snaps.iter().find(|s| s.info.id == chosen) else {
        return;
    };

    let island_w = *state.island_w.lock().unwrap_or_else(|e| e.into_inner());
    let island_h = *state.island_h.lock().unwrap_or_else(|e| e.into_inner());
    let mon_logical_w = (mon.phys_w as f64 / mon.scale).round().max(1.0) as i32;
    let mon_logical_h = (mon.phys_h as f64 / mon.scale).round().max(1.0) as i32;
    let (win_logical_w, win_logical_h) =
        bounds::window_size(island_w, island_h, mon_logical_w, mon_logical_h);
    let phys_win_w = ((win_logical_w as f64) * mon.scale).round().max(1.0) as i32;
    let phys_win_h = ((win_logical_h as f64) * mon.scale).round().max(1.0) as i32;
    let (phys_x, phys_y) = bounds::window_position(mon.phys_x, mon.phys_y, mon.phys_w, phys_win_w);

    if let Ok(hwnd) = win.hwnd() {
        unsafe {
            // Drive the resize/position synchronously (tao's set_size uses
            // SWP_ASYNCWINDOWPOS) so the layered hit region can be refreshed
            // for the exact final rectangle before any pointer event arrives.
            let _ = SetWindowPos(
                hwnd,
                None,
                phys_x,
                phys_y,
                phys_win_w,
                phys_win_h,
                SWP_NOZORDER | SWP_NOOWNERZORDER | SWP_NOACTIVATE,
            );
        }
        refresh_layered_region(hwnd);
    } else {
        let _ = win.set_size(PhysicalSize::new(phys_win_w as u32, phys_win_h as u32));
        let _ = win.set_position(PhysicalPosition::new(phys_x, phys_y));
    }
    *state.cursor_rect.lock().unwrap_or_else(|e| e.into_inner()) = (phys_x, phys_y, mon.scale);
}

pub fn set_fullscreen_hidden(app: &AppHandle, on: bool) {
    let state = app.state::<AppState>();
    if state.fs_hidden.load(Ordering::SeqCst) == on {
        return;
    }
    state.fs_hidden.store(on, Ordering::SeqCst);
    let Some(win) = app.get_webview_window("main") else {
        return;
    };
    if on {
        hide_window(&win);
    } else {
        apply_bounds(app);
        set_ignore_cursor(&win, true);
        show_inactive(&win);
        state.ignore.store(true, Ordering::SeqCst);
    }
}

/// Tauri's set_ignore_cursor_events(true) does not forward mouse moves like Electron's
/// { forward: true }, so cursor polling is the hover transport whenever the window is shown.
pub fn spawn_cursor_poll(app: AppHandle) {
    thread::spawn(move || {
        // Emit on movement only (plus a slow keep-alive): idle IPC drops from 20/s to ~0.
        let mut last: Option<(f64, f64, std::time::Instant)> = None;
        loop {
            thread::sleep(Duration::from_millis(50));
            let state = app.state::<AppState>();
            if state.is_quitting() {
                break;
            }
            if state.fs_hidden.load(Ordering::SeqCst) {
                continue;
            }
            let mut pt = POINT::default();
            if unsafe { GetCursorPos(&mut pt) }.is_err() {
                continue;
            }
            let (win_x, win_y, scale) =
                *state.cursor_rect.lock().unwrap_or_else(|e| e.into_inner());
            let (x, y) = bounds::cursor_relative(pt.x, pt.y, win_x, win_y, scale);
            let now = std::time::Instant::now();
            let emit = match last {
                None => true,
                Some((lx, ly, at)) => {
                    (x - lx).abs() > 0.4
                        || (y - ly).abs() > 0.4
                        || now.duration_since(at) >= Duration::from_millis(500)
                }
            };
            if emit {
                last = Some((x, y, now));
                let _ = app.emit("cursor-position", serde_json::json!({ "x": x, "y": y }));
            }
        }
    });
}

pub fn spawn_monitor_watch(app: AppHandle) {
    thread::spawn(move || loop {
        thread::sleep(Duration::from_millis(2000));
        let state = app.state::<AppState>();
        if state.is_quitting() {
            break;
        }
        let Some(win) = app.get_webview_window("main") else {
            continue;
        };
        let infos = list_displays(&win);
        if infos.is_empty() {
            continue;
        }
        let sig = infos
            .iter()
            .map(|d| {
                format!(
                    "{}:{}:{}x{}:{}:{}",
                    d.id, d.index, d.width, d.height, d.primary, d.scale_factor
                )
            })
            .collect::<Vec<_>>()
            .join("|");
        let previous = {
            let mut slot = state.displays_sig.lock().unwrap_or_else(|e| e.into_inner());
            if *slot == sig {
                continue;
            }
            let prev = slot.clone();
            *slot = sig;
            prev
        };

        // If the chosen display vanished, fall back to the primary like the renderer does.
        {
            let mut selected = state
                .selected_display
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            if *selected != "primary" && !infos.iter().any(|d| d.id == *selected) {
                *selected = "primary".to_string();
            }
        }

        if !previous.is_empty() {
            apply_bounds(&app);
            let _ = app.emit("displays-changed", &infos);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cursor_ex_style_keeps_layered_and_toggles_transparent() {
        let layered = WS_EX_LAYERED.0 as isize;
        let transparent = WS_EX_TRANSPARENT.0 as isize;
        let ignored = cursor_ex_style(0, true);
        assert_ne!(ignored & layered, 0);
        assert_ne!(ignored & transparent, 0);
        let interactive = cursor_ex_style(ignored, false);
        assert_ne!(interactive & layered, 0);
        assert_eq!(interactive & transparent, 0);
    }
}
