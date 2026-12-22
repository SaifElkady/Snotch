use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use serde::{Deserialize, Serialize};

pub const RECORDINGS_DIR: &str = "Videos\\Snotch";

/// Lifecycle phase of the native recorder.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RecorderPhase {
    Idle,
    Recording,
    Stopped,
    Error,
}

impl RecorderPhase {
    /// Parses a phase name; unknown names yield `None`.
    pub fn parse(s: &str) -> Option<Self> {
        match s {
            "idle" => Some(Self::Idle),
            "recording" => Some(Self::Recording),
            "stopped" => Some(Self::Stopped),
            "error" => Some(Self::Error),
            _ => None,
        }
    }
}

/// Formats a `SystemTime` as `YYYYMMDD-HHMMSS` (UTC) for file names.
pub fn stamp_from_day(day: SystemTime) -> String {
    let secs = day
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let days = (secs / 86_400) as i64;
    let rem = secs % 86_400;
    let (y, m, d) = civil_from_days(days);
    format!(
        "{:04}{:02}{:02}-{:02}{:02}{:02}",
        y,
        m,
        d,
        rem / 3600,
        (rem % 3600) / 60,
        rem % 60
    )
}

/// Days since the Unix epoch to a civil (year, month, day) date.
/// Algorithm by Howard Hinnant (public domain).
fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe as i64 + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { (mp + 3) as u32 } else { (mp - 9) as u32 };
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// Recording output path: `Videos\Snotch\Snotch-YYYYMMDD-HHMMSS.mp4`.
pub fn recording_file_name(day: SystemTime) -> PathBuf {
    let stamp = stamp_from_day(day);
    Path::new(RECORDINGS_DIR).join(format!("Snotch-{}.mp4", stamp))
}

/// Event payload emitted to the renderer for recorder lifecycle changes.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "phase", rename_all = "lowercase")]
pub enum RecorderEvent {
    /// Emitted when a recording starts (or continues); `elapsed_ms` is 0 at start.
    Recording {
        elapsed_ms: u64,
    },
    /// Emitted when a recording is stopped; carries the output file path if known.
    Stopped {
        file: Option<String>,
    },
    /// Emitted when the recorder failed.
    Error {
        message: String,
    },
}

impl RecorderEvent {
    pub fn recording() -> Self {
        Self::Recording {
            elapsed_ms: 0,
        }
    }

    pub fn stopped(file: Option<String>) -> Self {
        Self::Stopped { file }
    }

    pub fn error(message: impl Into<String>) -> Self {
        Self::Error {
            message: message.into(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(offset_secs: u64) -> SystemTime {
        UNIX_EPOCH + std::time::Duration::from_secs(offset_secs)
    }

    #[test]
    fn phase_parse_round_trips() {
        assert_eq!(RecorderPhase::parse("idle"), Some(RecorderPhase::Idle));
        assert_eq!(
            RecorderPhase::parse("recording"),
            Some(RecorderPhase::Recording)
        );
        assert_eq!(
            RecorderPhase::parse("stopped"),
            Some(RecorderPhase::Stopped)
        );
        assert_eq!(RecorderPhase::parse("error"), Some(RecorderPhase::Error));
        assert_eq!(RecorderPhase::parse("bogus"), None);
    }

    #[test]
    fn recording_file_name_matches_plan() {
        // 2026-12-23 14:30:45 UTC
        let ts = day(1_798_036_245);
        let path = recording_file_name(ts);
        assert_eq!(path, PathBuf::from("Videos\\Snotch\\Snotch-20261223-143045.mp4"));
    }

    #[test]
    fn recording_file_name_is_under_recordings_dir() {
        let path = recording_file_name(day(0));
        assert!(path.starts_with(Path::new(RECORDINGS_DIR)));
        assert!(path.extension().is_some_and(|e| e == "mp4"));
    }

    #[test]
    fn recorder_event_serializes_phase_tag() {
        let v = serde_json::to_value(RecorderEvent::recording()).unwrap();
        assert_eq!(v["phase"], "recording");
        assert_eq!(v["elapsed_ms"], 0);
        let v = serde_json::to_value(RecorderEvent::stopped(Some("f.mp4".into()))).unwrap();
        assert_eq!(v["phase"], "stopped");
        assert_eq!(v["file"], "f.mp4");
        let v = serde_json::to_value(RecorderEvent::error("boom".to_string())).unwrap();
        assert_eq!(v["phase"], "error");
        assert_eq!(v["message"], "boom");
    }
}
