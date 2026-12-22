use std::cmp::Ordering as CmpOrdering;
use std::collections::HashMap;
use std::sync::atomic::Ordering;
use std::thread;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use sysinfo::{
    CpuRefreshKind, Disks, MemoryRefreshKind, Networks, ProcessesToUpdate, RefreshKind, System,
};
use tauri::{AppHandle, Emitter, Manager};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};

use crate::state::AppState;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct BatteryInfo {
    pub level: u32,
    pub charging: bool,
    pub minutes: Option<u32>,
}

/// Mirrors Win32_Battery fields used by stats.ps1 from SYSTEM_POWER_STATUS.
pub fn battery_from_power(
    ac_line: u8,
    battery_flag: u8,
    percent: u8,
    life_time_secs: u32,
) -> Option<BatteryInfo> {
    if battery_flag == 128 || battery_flag == 255 || percent == 255 {
        return None;
    }
    let level = percent.min(100) as u32;
    let charging = ac_line == 1 || (battery_flag & 8) != 0;
    let minutes = if ac_line == 0 && life_time_secs > 0 && life_time_secs != u32::MAX {
        let m = ((life_time_secs as f64) / 60.0).round() as u32;
        if m < 100_000 {
            Some(m.max(1))
        } else {
            None
        }
    } else {
        None
    };
    Some(BatteryInfo {
        level,
        charging,
        minutes,
    })
}

fn read_battery() -> Option<BatteryInfo> {
    let mut status = SYSTEM_POWER_STATUS::default();
    unsafe {
        GetSystemPowerStatus(&mut status).ok()?;
    }
    battery_from_power(
        status.ACLineStatus,
        status.BatteryFlag,
        status.BatteryLifePercent,
        status.BatteryLifeTime,
    )
}

fn disk_payload(disks: &Disks) -> serde_json::Value {
    let sys_drive = std::env::var("SystemDrive").unwrap_or_else(|_| "C:".to_string());
    let drive = sys_drive.trim_end_matches('\\').to_uppercase();
    let prefix = format!("{}\\", drive.to_uppercase());
    let found = disks.iter().find(|d| {
        d.mount_point()
            .to_string_lossy()
            .to_uppercase()
            .starts_with(&prefix)
    });
    let Some(disk) = found else {
        return serde_json::Value::Null;
    };
    let total = disk.total_space();
    let avail = disk.available_space();
    let used = total.saturating_sub(avail);
    let pct = if total > 0 {
        ((used as f64 * 100.0) / total as f64).round() as u64
    } else {
        0
    };
    serde_json::json!({
        "drive": drive,
        "total": total,
        "used": used,
        "pct": pct,
    })
}

fn excluded_process(lower_name: &str) -> bool {
    matches!(
        lower_name,
        "idle" | "system" | "registry" | "memory compression" | "secure system"
    )
}

fn top_processes(sys: &System) -> Vec<serde_json::Value> {
    let cores = sys.cpus().len().max(1) as f32;
    struct Agg {
        name: String,
        cpu: f32,
        mem: u64,
    }
    let mut map: HashMap<String, Agg> = HashMap::new();
    for proc in sys.processes().values() {
        let name = proc.name().to_string_lossy().into_owned();
        let lower = name.to_lowercase();
        if excluded_process(&lower) {
            continue;
        }
        let entry = map.entry(lower).or_insert_with(|| Agg {
            name: name.clone(),
            cpu: 0.0,
            mem: 0,
        });
        entry.cpu += proc.cpu_usage();
        entry.mem += proc.memory();
    }
    let mut rows: Vec<(String, f64, u64)> = map
        .into_values()
        .map(|a| {
            let cpu = (((a.cpu / cores) * 10.0).round() / 10.0) as f64;
            let mem = (a.mem as f64 / 1_048_576.0).round() as u64;
            (a.name, cpu, mem)
        })
        .collect();
    rows.sort_by(|a, b| {
        b.1.partial_cmp(&a.1)
            .unwrap_or(CmpOrdering::Equal)
            .then_with(|| b.2.cmp(&a.2))
    });
    rows.truncate(5);
    rows.into_iter()
        .map(|(name, cpu, mem)| serde_json::json!({ "name": name, "cpu": cpu, "mem": mem }))
        .collect()
}

fn snapshot_payload(
    sys: &System,
    disks: Option<&Disks>,
    rx: u64,
    tx: u64,
    battery: &Option<BatteryInfo>,
) -> serde_json::Value {
    let ram_total = sys.total_memory();
    let ram_avail = sys.available_memory();
    let ram_used = ram_total.saturating_sub(ram_avail);
    let ram = if ram_total > 0 {
        ((ram_used as f64 * 100.0) / ram_total as f64).round() as u64
    } else {
        0
    };
    let cpu = sys.global_cpu_usage().round().clamp(0.0, 100.0) as i64;
    let disk = disks.map(disk_payload).unwrap_or(serde_json::Value::Null);
    serde_json::json!({
        "cpu": cpu,
        "ram": ram,
        "ramUsed": ram_used,
        "ramTotal": ram_total,
        "disk": disk,
        "rx": rx,
        "tx": tx,
        "battery": battery,
        "procs": top_processes(sys),
    })
}

/// Collects sysinfo data only while the mon tab is subscribed.
pub fn spawn_stats_worker(app: AppHandle) {
    thread::spawn(move || {
        let mut sys: Option<System> = None;
        let mut networks: Option<Networks> = None;
        let mut disks: Option<Disks> = None;
        let mut prev_net: Option<(u64, u64, Instant)> = None;
        let mut battery: Option<BatteryInfo> = None;
        let mut tick: u64 = 0;

        loop {
            let state = app.state::<AppState>();
            if state.is_quitting() {
                break;
            }
            if !state.stats_on.load(Ordering::SeqCst) {
                sys = None;
                networks = None;
                disks = None;
                prev_net = None;
                battery = None;
                tick = 0;
                thread::sleep(Duration::from_millis(150));
                continue;
            }

            if sys.is_none() {
                let created = System::new_with_specifics(
                    RefreshKind::nothing()
                        .with_cpu(CpuRefreshKind::everything())
                        .with_memory(MemoryRefreshKind::everything()),
                );
                match created {
                    Ok(s) => {
                        sys = Some(s);
                        networks = Networks::new_with_refreshed_list().ok();
                        disks = Disks::new_with_refreshed_list().ok();
                        prev_net = None;
                        battery = read_battery();
                        tick = 0;
                    }
                    Err(_) => {
                        thread::sleep(Duration::from_millis(500));
                        continue;
                    }
                }
            }

            let s = sys.as_mut().expect("system initialized above");
            if tick > 0 {
                s.refresh_cpu_usage();
                s.refresh_memory();
                s.refresh_processes(ProcessesToUpdate::All, true);
            } else {
                s.refresh_cpu_usage();
                s.refresh_processes(ProcessesToUpdate::All, true);
            }

            if tick % 5 == 0 {
                battery = read_battery();
            }

            let (mut rx, mut tx) = (0u64, 0u64);
            if let Some(nets) = networks.as_mut() {
                nets.refresh(true);
                let rx_total: u64 = nets.iter().map(|(_, d)| d.total_received()).sum();
                let tx_total: u64 = nets.iter().map(|(_, d)| d.total_transmitted()).sum();
                if let Some((prev_rx, prev_tx, at)) = prev_net {
                    let secs = at.elapsed().as_secs_f64().max(0.25);
                    rx = ((rx_total.saturating_sub(prev_rx)) as f64 / secs).round() as u64;
                    tx = ((tx_total.saturating_sub(prev_tx)) as f64 / secs).round() as u64;
                }
                prev_net = Some((rx_total, tx_total, Instant::now()));
            }
            if let Some(d) = disks.as_mut() {
                d.refresh(true);
            }

            let payload = snapshot_payload(s, disks.as_ref(), rx, tx, &battery);
            let _ = app.emit("stats", payload);
            tick += 1;
            thread::sleep(Duration::from_millis(1000));
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn battery_absent_reports_none() {
        assert!(battery_from_power(1, 128, 100, 0).is_none());
        assert!(battery_from_power(1, 255, 255, 0).is_none());
    }

    #[test]
    fn battery_ac_and_discharge_mapping() {
        let ac = battery_from_power(1, 8, 80, u32::MAX).unwrap();
        assert_eq!(ac.level, 80);
        assert!(ac.charging);
        assert_eq!(ac.minutes, None);

        let plugged = battery_from_power(1, 1, 100, 0).unwrap();
        assert!(plugged.charging);
        assert_eq!(plugged.level, 100);

        let discharging = battery_from_power(0, 2, 50, 3600).unwrap();
        assert!(!discharging.charging);
        assert_eq!(discharging.level, 50);
        assert_eq!(discharging.minutes, Some(60));

        let unknown_life = battery_from_power(0, 2, 50, 0).unwrap();
        assert_eq!(unknown_life.minutes, None);
    }

    #[test]
    fn battery_serializes_null_when_none() {
        let none: Option<BatteryInfo> = None;
        assert_eq!(
            serde_json::to_value(&none).unwrap(),
            serde_json::Value::Null
        );
    }

    #[test]
    fn excluded_process_names_are_skipped() {
        for name in [
            "Idle",
            "System",
            "Registry",
            "Memory Compression",
            "Secure System",
        ] {
            assert!(excluded_process(&name.to_lowercase()));
        }
        assert!(!excluded_process("chrome"));
        assert!(!excluded_process("systemd"));
    }
}
