use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use serde::{Deserialize, Serialize};
use windows_capture::capture::{CaptureControl, Context, GraphicsCaptureApiHandler};
use windows_capture::encoder::{
    AudioSettingsBuilder, ContainerSettingsBuilder, VideoEncoder, VideoSettingsBuilder,
};
use windows_capture::frame::Frame;
use windows_capture::graphics_capture_api::{GraphicsCaptureApi, InternalCaptureControl};
use windows_capture::monitor::Monitor;
use windows_capture::settings::{
    ColorFormat, CursorCaptureSettings, DirtyRegionSettings, DrawBorderSettings,
    MinimumUpdateIntervalSettings, SecondaryWindowSettings, Settings,
};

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

    /// Whether a new capture may start from this phase. A previous error or
    /// completed recording can be retried without restarting the app.
    pub fn can_start(self) -> bool {
        self != Self::Recording
    }
}

/// Checks that Windows Graphics Capture is available before creating a
/// recording, returning a user-facing message when it is not.
pub fn capture_preflight() -> Result<(), String> {
    match GraphicsCaptureApi::is_supported() {
        Ok(true) => Ok(()),
        Ok(false) => Err("Screen capture is not supported on this version of Windows".to_string()),
        Err(error) => Err(format!("Screen capture capability check failed: {error}")),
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
    let m = if mp < 10 {
        (mp + 3) as u32
    } else {
        (mp - 9) as u32
    };
    (if m <= 2 { y + 1 } else { y }, m, d)
}

/// Recording output path: `Videos\Snotch\Snotch-YYYYMMDD-HHMMSS.mp4`.
pub fn recording_file_name(day: SystemTime) -> PathBuf {
    recording_file_name_in(Path::new(RECORDINGS_DIR), day)
}

/// Recording output path inside `dir`: `dir\Snotch-YYYYMMDD-HHMMSS.mp4`.
pub fn recording_file_name_in(dir: &Path, day: SystemTime) -> PathBuf {
    let stamp = stamp_from_day(day);
    dir.join(format!("Snotch-{}.mp4", stamp))
}

/// Error type produced by the capture handler.
pub type CaptureError = Box<dyn std::error::Error + Send + Sync>;

/// Values handed from the capture settings to the handler.
struct CaptureFlags {
    stop: Arc<AtomicBool>,
    width: u32,
    height: u32,
    path: PathBuf,
}

/// Graphics Capture handler that forwards frames to the MP4/H.264 encoder.
struct SnotchCapture {
    encoder: Option<VideoEncoder>,
    flags: CaptureFlags,
}

impl SnotchCapture {
    /// Finalizes the encoder (idempotent).
    fn finish(&mut self) -> Result<(), CaptureError> {
        if let Some(encoder) = self.encoder.take() {
            encoder.finish()?;
        }
        Ok(())
    }
}

impl GraphicsCaptureApiHandler for SnotchCapture {
    type Flags = CaptureFlags;
    type Error = CaptureError;

    fn new(ctx: Context<Self::Flags>) -> Result<Self, Self::Error> {
        let encoder = VideoEncoder::new(
            VideoSettingsBuilder::new(ctx.flags.width, ctx.flags.height)
                .frame_rate(30)
                .bitrate(8_000_000),
            // Loopback audio is not wired yet; the encoder writes video only.
            AudioSettingsBuilder::default().disabled(true),
            ContainerSettingsBuilder::default(),
            &ctx.flags.path,
        )?;
        Ok(Self {
            encoder: Some(encoder),
            flags: ctx.flags,
        })
    }

    fn on_frame_arrived(
        &mut self,
        frame: &mut Frame<'_>,
        capture_control: InternalCaptureControl,
    ) -> Result<(), Self::Error> {
        if let Some(encoder) = self.encoder.as_mut() {
            encoder.send_frame(frame)?;
        }

        // The stop flag is checked per frame; `CaptureSession::stop` also
        // finalizes the encoder directly so a static screen cannot hang it.
        if self.flags.stop.load(Ordering::SeqCst) {
            self.finish()?;
            capture_control.stop();
        }

        Ok(())
    }
}

/// A running screen-capture session writing an MP4 file.
pub struct CaptureSession {
    control: Option<CaptureControl<SnotchCapture, CaptureError>>,
    stop: Arc<AtomicBool>,
}

impl CaptureSession {
    /// Starts capturing `monitor` into `path` (30 fps, H.264/MP4, cursor included).
    pub fn start(path: &Path, monitor: Monitor) -> Result<Self, String> {
        let width = monitor.width().map_err(|e| e.to_string())?;
        let height = monitor.height().map_err(|e| e.to_string())?;
        if let Some(dir) = path.parent() {
            std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
        }

        let stop = Arc::new(AtomicBool::new(false));
        // Newer Windows builds support cursor/border/update-interval overrides;
        // older Windows 10 builds fall back to the system defaults.
        let cursor = if GraphicsCaptureApi::is_cursor_settings_supported().unwrap_or(false) {
            CursorCaptureSettings::WithCursor
        } else {
            CursorCaptureSettings::Default
        };
        let border = if GraphicsCaptureApi::is_border_settings_supported().unwrap_or(false) {
            DrawBorderSettings::WithoutBorder
        } else {
            DrawBorderSettings::Default
        };
        let interval =
            if GraphicsCaptureApi::is_minimum_update_interval_supported().unwrap_or(false) {
                MinimumUpdateIntervalSettings::Custom(Duration::from_millis(33))
            } else {
                MinimumUpdateIntervalSettings::Default
            };
        let settings = Settings::new(
            monitor,
            cursor,
            border,
            SecondaryWindowSettings::Default,
            interval,
            DirtyRegionSettings::Default,
            ColorFormat::Bgra8,
            CaptureFlags {
                stop: Arc::clone(&stop),
                width,
                height,
                path: path.to_path_buf(),
            },
        );

        let control = SnotchCapture::start_free_threaded(settings).map_err(|e| e.to_string())?;
        Ok(Self {
            control: Some(control),
            stop,
        })
    }

    /// Whether the capture thread has exited (for example after an encoder
    /// error) while the session is still considered active.
    pub fn is_finished(&self) -> bool {
        self.control.as_ref().is_none_or(|c| c.is_finished())
    }

    /// Stops capture and finalizes the MP4 file. Returns true when the capture
    /// thread joined cleanly.
    pub fn stop(&mut self) -> bool {
        self.stop.store(true, Ordering::SeqCst);
        let Some(control) = self.control.take() else {
            return false;
        };

        // Finalize the encoder before halting the message loop: with no new
        // frames the handler would never get another chance to run.
        {
            let callback = control.callback();
            let mut handler = callback.lock();
            let _ = handler.finish();
        }

        control.stop().is_ok()
    }
}

/// Event payload emitted to the renderer for recorder lifecycle changes.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "phase", rename_all = "lowercase")]
pub enum RecorderEvent {
    /// Emitted when a recording starts (or continues); `elapsed_ms` is 0 at start.
    Recording { elapsed_ms: u64 },
    /// Emitted when a recording is stopped; carries the output file path if known.
    Stopped { file: Option<String> },
    /// Emitted when the recorder failed.
    Error { message: String },
}

impl RecorderEvent {
    pub fn recording() -> Self {
        Self::Recording { elapsed_ms: 0 }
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
    fn only_recording_blocks_a_new_capture() {
        assert!(RecorderPhase::Idle.can_start());
        assert!(RecorderPhase::Stopped.can_start());
        assert!(RecorderPhase::Error.can_start());
        assert!(!RecorderPhase::Recording.can_start());
    }

    #[test]
    fn recording_file_name_matches_plan() {
        // 2026-12-23 14:30:45 UTC
        let ts = day(1_798_036_245);
        let path = recording_file_name(ts);
        assert_eq!(
            path,
            PathBuf::from("Videos\\Snotch\\Snotch-20261223-143045.mp4")
        );
    }

    #[test]
    fn recording_file_name_is_under_recordings_dir() {
        let path = recording_file_name(day(0));
        assert!(path.starts_with(Path::new(RECORDINGS_DIR)));
        assert!(path.extension().is_some_and(|e| e == "mp4"));
    }

    #[test]
    fn recording_file_name_uses_given_directory() {
        let dir = Path::new("D:\\Clips");
        assert_eq!(
            recording_file_name_in(dir, day(1_798_036_245)),
            dir.join("Snotch-20261223-143045.mp4")
        );
    }

    #[test]
    #[ignore = "requires an interactive Windows desktop"]
    fn captures_a_short_video() {
        let path = std::env::temp_dir().join("snotch-capture-smoke.mp4");
        let _ = std::fs::remove_file(&path);
        let monitor = Monitor::primary().expect("primary monitor");
        let mut session = CaptureSession::start(&path, monitor).expect("start capture");
        std::thread::sleep(Duration::from_secs(2));
        assert!(session.stop(), "capture thread stopped cleanly");
        let len = std::fs::metadata(&path).expect("output file").len();
        assert!(len > 0, "output file is not empty");
        let _ = std::fs::remove_file(&path);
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
