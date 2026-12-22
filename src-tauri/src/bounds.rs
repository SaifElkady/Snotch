use serde::{Deserialize, Serialize};

pub const PAD: i32 = 40;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DisplayInfo {
    pub id: String,
    pub name: String,
    pub index: usize,
    pub width: i32,
    pub height: i32,
    pub scale_factor: f64,
    pub primary: bool,
    pub label: String,
}

/// Matches Electron's island-size clamping + fixed window envelope.
pub fn window_size(island_w: i32, island_h: i32, mon_w: i32, mon_h: i32) -> (i32, i32) {
    let w = island_w.max(180).min((mon_w - 24).max(180));
    let h = island_h.max(20).min((mon_h - 20).max(120));
    ((w + PAD * 2).max(300), (h + 70).max(91))
}

/// JavaScript `Math.round` semantics (half towards +infinity), for parity with main.js.
fn js_round(v: f64) -> i32 {
    (v + 0.5).floor() as i32
}

pub fn window_position(mon_x: i32, mon_y: i32, mon_w: i32, win_w: i32) -> (i32, i32) {
    let x = mon_x + js_round((mon_w - win_w) as f64 / 2.0);
    (x, mon_y)
}

pub fn cursor_relative(
    cursor_x: i32,
    cursor_y: i32,
    win_x: i32,
    win_y: i32,
    scale: f64,
) -> (f64, f64) {
    let s = if scale.is_finite() && scale > 0.0 {
        scale
    } else {
        1.0
    };
    ((cursor_x - win_x) as f64 / s, (cursor_y - win_y) as f64 / s)
}

pub fn select_display<'a>(pref: &str, list: &'a [DisplayInfo]) -> Option<&'a DisplayInfo> {
    if list.is_empty() {
        return None;
    }
    if pref != "primary" {
        if let Some(found) = list.iter().find(|d| d.id == pref) {
            return Some(found);
        }
    }
    list.iter().find(|d| d.primary).or_else(|| list.first())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn window_size_uses_fixed_envelope() {
        assert_eq!(window_size(620, 380, 1920, 1080), (700, 450));
        assert_eq!(window_size(900, 430, 1536, 864), (980, 500));
    }

    #[test]
    fn window_size_clamps_to_electron_minimums() {
        assert_eq!(window_size(10, 5, 1920, 1080), (300, 91));
    }

    #[test]
    fn window_position_centers_horizontally_at_monitor_top() {
        assert_eq!(window_position(100, -200, 1920, 700), (710, -200));
        assert_eq!(window_position(0, 0, 1536, 980), (278, 0));
    }

    #[test]
    fn cursor_relative_converts_physical_to_logical_window_space() {
        assert_eq!(cursor_relative(1200, 400, 1000, 200, 1.25), (160.0, 160.0));
        assert_eq!(cursor_relative(100, 50, 100, 50, 1.0), (0.0, 0.0));
    }

    #[test]
    fn select_display_prefers_requested_then_primary_then_first() {
        let list = vec![
            DisplayInfo {
                id: "d0".into(),
                name: "Left".into(),
                index: 0,
                width: 1920,
                height: 1080,
                scale_factor: 1.0,
                primary: false,
                label: "Left".into(),
            },
            DisplayInfo {
                id: "d1".into(),
                name: "Main".into(),
                index: 1,
                width: 1536,
                height: 864,
                scale_factor: 1.25,
                primary: true,
                label: "Main".into(),
            },
        ];
        assert_eq!(select_display("d0", &list).unwrap().id, "d0");
        assert_eq!(select_display("primary", &list).unwrap().id, "d1");
        assert_eq!(select_display("missing", &list).unwrap().id, "d1");
        let non_primary = vec![list[0].clone()];
        assert_eq!(select_display("missing", &non_primary).unwrap().id, "d0");
        assert!(select_display("primary", &[]).is_none());
    }
}
