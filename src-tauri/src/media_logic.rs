pub fn mime_of(bytes: &[u8]) -> &'static str {
    if bytes.len() >= 4 && bytes[0] == 0x89 && &bytes[1..4] == b"PNG" {
        return "image/png";
    }
    if bytes.len() >= 2 && bytes[0] == 0xFF && bytes[1] == 0xD8 {
        return "image/jpeg";
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return "image/webp";
    }
    if bytes.len() >= 4 && &bytes[0..4] == b"GIF8" {
        return "image/gif";
    }
    "image/jpeg"
}

const DESKTOP_CLASSES: &[&str] = &[
    "Progman",
    "WorkerW",
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
    "SysListView32",
];

pub fn is_desktop_class(class: &str) -> bool {
    DESKTOP_CLASSES.contains(&class)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_image_mime_from_magic_bytes() {
        assert_eq!(mime_of(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a]), "image/png");
        assert_eq!(mime_of(&[0xff, 0xd8, 0xff]), "image/jpeg");
        assert_eq!(
            mime_of(&[b'R', b'I', b'F', b'F', 0, 0, 0, 0, b'W', b'E', b'B', b'P']),
            "image/webp"
        );
        assert_eq!(mime_of(&[b'G', b'I', b'F', b'8']), "image/gif");
        assert_eq!(mime_of(&[1, 2, 3]), "image/jpeg");
        assert_eq!(mime_of(&[]), "image/jpeg");
    }

    #[test]
    fn recognizes_desktop_shell_window_classes() {
        for class in [
            "Progman",
            "WorkerW",
            "Shell_TrayWnd",
            "Shell_SecondaryTrayWnd",
            "SysListView32",
        ] {
            assert!(is_desktop_class(class));
        }
        assert!(!is_desktop_class("Chrome_WidgetWin_1"));
        assert!(!is_desktop_class(""));
    }
}
