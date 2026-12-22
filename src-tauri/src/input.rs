use std::sync::atomic::Ordering;
use std::thread;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager};
use windows::core::{w, PCWSTR};
use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
use windows::Win32::Media::Audio::{eMultimedia, eRender, IMMDeviceEnumerator, MMDeviceEnumerator};
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CLSCTX_ALL, COINIT_MULTITHREADED,
};
use windows::Win32::System::Power::{SetThreadExecutionState, ES_CONTINUOUS, ES_DISPLAY_REQUIRED};
use windows::Win32::System::Shutdown::LockWorkStation;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP,
    VIRTUAL_KEY,
};
use windows::Win32::UI::Shell::ShellExecuteW;
use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

use crate::state::AppState;

fn key_input(vk: u16, up: bool) -> INPUT {
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: VIRTUAL_KEY(vk),
                wScan: 0,
                dwFlags: if up {
                    KEYEVENTF_KEYUP
                } else {
                    KEYBD_EVENT_FLAGS(0)
                },
                time: 0,
                dwExtraInfo: 0,
            },
        },
    }
}

pub fn press_keys(vks: &[u16]) {
    let list: Vec<u16> = vks.iter().copied().filter(|v| *v > 0 && *v < 256).collect();
    if list.is_empty() {
        return;
    }
    let mut inputs: Vec<INPUT> = Vec::with_capacity(list.len() * 2);
    for vk in &list {
        inputs.push(key_input(*vk, false));
    }
    for vk in list.iter().rev() {
        inputs.push(key_input(*vk, true));
    }
    unsafe {
        SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
    }
}

pub fn press_key_repeat(vk: u16, count: i32) {
    let n = count.clamp(1, 25) as usize;
    press_keys(&vec![vk; n]);
}

pub fn media_key(key: &str) {
    match key {
        "play" => press_keys(&[0xB3]),
        "next" => press_keys(&[0xB0]),
        "prev" => press_keys(&[0xB1]),
        _ => {}
    }
}

pub fn read_volume() -> Option<u32> {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .ok()?;
        let volume: IAudioEndpointVolume = device.Activate(CLSCTX_ALL, None).ok()?;
        let scalar = volume.GetMasterVolumeLevelScalar().ok()?;
        Some(((scalar * 100.0).round() as i32).clamp(0, 100) as u32)
    }
}

pub fn queue_volume(app: AppHandle, dir: i32) {
    let state = app.state::<AppState>();
    {
        let mut pending = state
            .volume_pending
            .lock()
            .unwrap_or_else(|e| e.into_inner());
        *pending += if dir > 0 { 1 } else { -1 };
    }
    let generation = state.volume_gen.fetch_add(1, Ordering::SeqCst) + 1;
    thread::spawn(move || {
        thread::sleep(Duration::from_millis(70));
        let state = app.state::<AppState>();
        if state.volume_gen.load(Ordering::SeqCst) != generation {
            return;
        }
        let pending = {
            let mut slot = state
                .volume_pending
                .lock()
                .unwrap_or_else(|e| e.into_inner());
            let value = *slot;
            *slot = 0;
            value
        };
        if pending != 0 {
            let (vk, count) = if pending > 0 {
                (0xAFu16, pending)
            } else {
                (0xAEu16, -pending)
            };
            press_key_repeat(vk, count);
        }
        thread::sleep(Duration::from_millis(260));
        if state.volume_gen.load(Ordering::SeqCst) != generation {
            return;
        }
        if let Some(level) = read_volume() {
            let _ = app.emit("volume", level);
        }
    });
}

/// Keeps SetThreadExecutionState on one long-lived thread while the user toggles "awake".
pub fn spawn_awake_keeper(app: AppHandle) {
    thread::spawn(move || {
        let mut active = false;
        loop {
            thread::sleep(Duration::from_millis(500));
            let state = app.state::<AppState>();
            if state.is_quitting() {
                if active {
                    unsafe {
                        SetThreadExecutionState(ES_CONTINUOUS);
                    }
                }
                break;
            }
            let want = state.awake.load(Ordering::SeqCst);
            if want != active {
                active = want;
                unsafe {
                    if active {
                        SetThreadExecutionState(ES_CONTINUOUS | ES_DISPLAY_REQUIRED);
                    } else {
                        SetThreadExecutionState(ES_CONTINUOUS);
                    }
                }
            } else if active {
                unsafe {
                    SetThreadExecutionState(ES_CONTINUOUS | ES_DISPLAY_REQUIRED);
                }
            }
        }
    });
}

fn shell_open(file: PCWSTR) {
    unsafe {
        ShellExecuteW(None, w!("open"), file, None, None, SW_SHOWNORMAL);
    }
}

pub fn open_url(url: &str) {
    let wide = windows::core::HSTRING::from(url);
    unsafe {
        ShellExecuteW(
            None,
            w!("open"),
            windows::core::PCWSTR::from_raw(wide.as_ptr()),
            None,
            None,
            SW_SHOWNORMAL,
        );
    }
}

pub fn open_screen_clip() {
    shell_open(w!("ms-screenclip:"));
}

pub fn open_calc() {
    shell_open(w!("calc.exe"));
}

pub fn open_task_manager() {
    shell_open(w!("taskmgr.exe"));
}

pub fn lock_workstation() {
    unsafe {
        let _ = LockWorkStation();
    }
}
