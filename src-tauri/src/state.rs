use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Instant;

use crate::recorder::{CaptureSession, RecorderPhase};

pub const DEFAULT_ISLAND_W: i32 = 620;
pub const DEFAULT_ISLAND_H: i32 = 380;

pub struct AppState {
    pub state_path: Mutex<PathBuf>,
    pub island_w: Mutex<i32>,
    pub island_h: Mutex<i32>,
    pub selected_display: Mutex<String>,
    pub lang: Mutex<String>,
    pub fs_hidden: AtomicBool,
    pub watch_on: AtomicBool,
    pub ignore: AtomicBool,
    pub stats_on: AtomicBool,
    pub clip_paused: AtomicBool,
    pub last_clip: Mutex<String>,
    pub last_skip_at: Mutex<Option<Instant>>,
    pub fg_exe: Mutex<String>,
    pub awake: AtomicBool,
    pub volume_pending: Mutex<i32>,
    pub volume_gen: AtomicU64,
    /// Physical window origin + monitor scale, used for window-relative cursor events.
    pub cursor_rect: Mutex<(i32, i32, f64)>,
    pub quitting: AtomicBool,
    /// Last observed monitor layout signature (used to detect display changes).
    pub displays_sig: Mutex<String>,
    /// Native recorder lifecycle phase.
    pub rec_phase: Mutex<RecorderPhase>,
    /// Output path of the active recording, if any.
    pub rec_file: Mutex<Option<String>>,
    /// Active capture session (frames → MP4 encoder).
    pub rec_session: Mutex<Option<CaptureSession>>,
    /// Verified updater payload waiting for the user to restart and install.
    pub pending_update: Mutex<Option<Vec<u8>>>,
}

impl AppState {
    pub fn new(state_path: PathBuf, lang: String) -> Self {
        Self {
            state_path: Mutex::new(state_path),
            island_w: Mutex::new(DEFAULT_ISLAND_W),
            island_h: Mutex::new(DEFAULT_ISLAND_H),
            selected_display: Mutex::new("primary".to_string()),
            lang: Mutex::new(lang),
            fs_hidden: AtomicBool::new(false),
            watch_on: AtomicBool::new(false),
            ignore: AtomicBool::new(true),
            stats_on: AtomicBool::new(false),
            clip_paused: AtomicBool::new(false),
            last_clip: Mutex::new(String::new()),
            last_skip_at: Mutex::new(None),
            fg_exe: Mutex::new(String::new()),
            awake: AtomicBool::new(false),
            volume_pending: Mutex::new(0),
            volume_gen: AtomicU64::new(0),
            cursor_rect: Mutex::new((0, 0, 1.0)),
            quitting: AtomicBool::new(false),
            displays_sig: Mutex::new(String::new()),
            rec_phase: Mutex::new(RecorderPhase::Idle),
            rec_file: Mutex::new(None),
            rec_session: Mutex::new(None),
            pending_update: Mutex::new(None),
        }
    }

    pub fn save_state(&self) {
        let lang = self.lang.lock().unwrap_or_else(|e| e.into_inner()).clone();
        let path = self
            .state_path
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        if let Some(dir) = path.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let body = serde_json::json!({ "lang": lang });
        if let Ok(text) = serde_json::to_string(&body) {
            let _ = std::fs::write(&path, text);
        }
    }

    pub fn is_quitting(&self) -> bool {
        self.quitting.load(Ordering::SeqCst)
    }

    /// Stops a recording if one is active (used by the stop command and when
    /// the window/app is closing). Returns `Some(file)` when a recording was
    /// stopped; the inner value is the output path if known.
    pub fn recorder_stop(&self) -> Option<Option<String>> {
        let mut phase = self.rec_phase.lock().unwrap_or_else(|e| e.into_inner());
        if *phase != RecorderPhase::Recording {
            return None;
        }

        let mut session = self.rec_session.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(active) = session.as_mut() {
            active.stop();
        }
        session.take();
        drop(session);

        let file = self
            .rec_file
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clone();
        *phase = RecorderPhase::Stopped;
        Some(file)
    }

    /// Marks a failed recording attempt (or a running capture that errored).
    pub fn recorder_fail(&self) -> bool {
        let mut phase = self.rec_phase.lock().unwrap_or_else(|e| e.into_inner());
        if *phase != RecorderPhase::Recording {
            return false;
        }

        if let Some(mut session) = self
            .rec_session
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .take()
        {
            session.stop();
        }

        *phase = RecorderPhase::Error;
        true
    }
}

pub fn normalize_lang(lang: &str) -> &'static str {
    if lang == "ar" {
        "ar"
    } else {
        "en"
    }
}

pub fn load_state_lang(dir: &Path) -> String {
    let path = dir.join("state.json");
    let Ok(text) = std::fs::read_to_string(path) else {
        return "en".to_string();
    };
    let Ok(value) = serde_json::from_str::<serde_json::Value>(&text) else {
        return "en".to_string();
    };
    let lang = value.get("lang").and_then(|v| v.as_str()).unwrap_or("en");
    normalize_lang(lang).to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn language_normalization_defaults_to_english() {
        assert_eq!(normalize_lang("ar"), "ar");
        assert_eq!(normalize_lang("en"), "en");
        assert_eq!(normalize_lang("fr"), "en");
        assert_eq!(normalize_lang(""), "en");
    }

    fn test_state() -> AppState {
        AppState::new(PathBuf::from("state.json"), "en".to_string())
    }

    #[test]
    fn recorder_stop_is_idempotent_and_ignores_error_phase() {
        let state = test_state();
        assert!(state.recorder_stop().is_none());
        *state.rec_phase.lock().unwrap() = RecorderPhase::Error;
        assert!(state.recorder_stop().is_none());
        assert_eq!(*state.rec_phase.lock().unwrap(), RecorderPhase::Error);
    }

    #[test]
    fn recorder_fail_only_transitions_active_recordings() {
        let state = test_state();
        assert!(!state.recorder_fail());
        *state.rec_phase.lock().unwrap() = RecorderPhase::Recording;
        assert!(state.recorder_fail());
        assert_eq!(*state.rec_phase.lock().unwrap(), RecorderPhase::Error);
        assert!(!state.recorder_fail());
    }

    #[test]
    fn recorder_can_start_again_after_error_or_stop() {
        let state = test_state();
        for phase in [
            RecorderPhase::Idle,
            RecorderPhase::Stopped,
            RecorderPhase::Error,
        ] {
            *state.rec_phase.lock().unwrap() = phase;
            let current = *state.rec_phase.lock().unwrap();
            assert!(current.can_start());
        }
        *state.rec_phase.lock().unwrap() = RecorderPhase::Recording;
        assert!(!state.rec_phase.lock().unwrap().can_start());
    }
}
