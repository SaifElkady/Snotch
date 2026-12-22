#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct ClipboardFormats {
    pub exclude_monitor: bool,
    pub viewer_ignore: bool,
    pub can_include_history_zero: bool,
}

pub fn luhn_valid(digits: &str) -> bool {
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return false;
    }
    let mut sum = 0u32;
    let mut dbl = false;
    for b in digits.bytes().rev() {
        let mut n = (b - b'0') as u32;
        if dbl {
            n *= 2;
            if n > 9 {
                n -= 9;
            }
        }
        sum += n;
        dbl = !dbl;
    }
    sum % 10 == 0
}

const PASSWORD_MANAGER_PREFIXES: &[&str] = &[
    "keepass",
    "1password",
    "bitwarden",
    "lastpass",
    "dashlane",
    "roboform",
    "enpass",
    "sticky password",
    "stickypassword",
    "keeper",
    "proton pass",
    "protonpass",
    "nordpass",
    "passbolt",
    "buttercup",
    "safeincloud",
    "authenticator",
];

fn is_password_manager(fg_exe: &str) -> bool {
    let exe = fg_exe.to_ascii_lowercase();
    PASSWORD_MANAGER_PREFIXES
        .iter()
        .any(|prefix| exe.starts_with(prefix))
}

/// Mirrors `/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/`.
fn has_private_key_block(text: &str) -> bool {
    let marker = "-----BEGIN ";
    let mut rest = text;
    while let Some(start) = rest.find(marker) {
        let after = &rest[start + marker.len()..];
        if let Some(end) = after.find("PRIVATE KEY-----") {
            let middle = &after[..end];
            if middle
                .bytes()
                .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit() || b == b' ')
            {
                return true;
            }
        }
        rest = after;
    }
    false
}

/// Mirrors `^[\w.+-]+@[\w.-]+$`.
fn looks_like_email(text: &str) -> bool {
    let mut parts = text.split('@');
    let local = parts.next().unwrap_or("");
    let domain = parts.next().unwrap_or("");
    if parts.next().is_some() || local.is_empty() || domain.is_empty() {
        return false;
    }
    let local_ok = local
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '+' | '-'));
    let domain_ok = domain
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'));
    local_ok && domain_ok
}

fn is_high_entropy_token(t: &str) -> bool {
    let len = t.encode_utf16().count();
    if !(16..=200).contains(&len) {
        return false;
    }
    if t.chars().any(|c| c.is_whitespace()) {
        return false;
    }
    let lower = t.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        return false;
    }
    if looks_like_email(t) {
        return false;
    }
    let has_lower = t.chars().any(|c| c.is_ascii_lowercase());
    let has_upper = t.chars().any(|c| c.is_ascii_uppercase());
    let has_digit = t.chars().any(|c| c.is_ascii_digit());
    let has_symbol = t.chars().any(|c| !c.is_ascii_alphanumeric());
    let classes = [has_lower, has_upper, has_digit, has_symbol]
        .iter()
        .filter(|b| **b)
        .count();
    classes >= 3 && (has_lower || has_upper) && has_digit
}

pub fn is_sensitive_text(text: &str, formats: ClipboardFormats, fg_exe: &str) -> bool {
    let t = text.trim();
    if t.is_empty() {
        return true;
    }
    if formats.exclude_monitor || formats.viewer_ignore || formats.can_include_history_zero {
        return true;
    }
    if is_password_manager(fg_exe) {
        return true;
    }
    if has_private_key_block(t) {
        return true;
    }
    let digits: String = t.chars().filter(|c| *c != ' ' && *c != '-').collect();
    if (13..=19).contains(&digits.len()) && luhn_valid(&digits) {
        return true;
    }
    is_high_entropy_token(t)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn clean() -> ClipboardFormats {
        ClipboardFormats::default()
    }

    #[test]
    fn empty_text_is_sensitive() {
        assert!(is_sensitive_text("", clean(), "explorer"));
        assert!(is_sensitive_text("   \n", clean(), "explorer"));
    }

    #[test]
    fn clipboard_privacy_formats_always_skip() {
        let t = "hello";
        assert!(is_sensitive_text(
            t,
            ClipboardFormats {
                exclude_monitor: true,
                ..clean()
            },
            "explorer"
        ));
        assert!(is_sensitive_text(
            t,
            ClipboardFormats {
                viewer_ignore: true,
                ..clean()
            },
            "explorer"
        ));
        assert!(is_sensitive_text(
            t,
            ClipboardFormats {
                can_include_history_zero: true,
                ..clean()
            },
            "explorer"
        ));
    }

    #[test]
    fn password_manager_processes_are_sensitive_case_insensitively() {
        for exe in [
            "keepass",
            "KeePassXC",
            "1Password",
            "bitwarden",
            "lastpass",
            "dashlane",
            "enpass",
            "stickypassword",
            "sticky password",
            "proton pass",
            "protonpass",
            "nordpass",
            "authenticator",
        ] {
            assert!(
                is_sensitive_text("hello", clean(), exe),
                "expected {exe} to be filtered"
            );
        }
        assert!(!is_sensitive_text("hello", clean(), "chrome"));
        assert!(!is_sensitive_text("hello", clean(), "notepad"));
    }

    #[test]
    fn private_key_blocks_are_sensitive() {
        assert!(is_sensitive_text(
            "-----BEGIN RSA PRIVATE KEY-----\nabc",
            clean(),
            "code"
        ));
        assert!(is_sensitive_text(
            "-----BEGIN PRIVATE KEY-----\nabc",
            clean(),
            "code"
        ));
        assert!(!is_sensitive_text(
            "-----BEGIN PUBLIC KEY-----\nabc",
            clean(),
            "code"
        ));
    }

    #[test]
    fn luhn_matches_known_cards() {
        assert!(luhn_valid("4111111111111111"));
        assert!(luhn_valid("4111 1111 1111 1111".replace(' ', "").as_str()));
        assert!(!luhn_valid("4111111111111112"));
        assert!(!luhn_valid("hello"));
    }

    #[test]
    fn card_numbers_are_sensitive_only_with_valid_luhn() {
        assert!(is_sensitive_text("4111 1111 1111 1111", clean(), "chrome"));
        assert!(is_sensitive_text("4111111111111111", clean(), "chrome"));
        assert!(!is_sensitive_text("4111 1111 1111 1112", clean(), "chrome"));
        assert!(!is_sensitive_text("123456789012", clean(), "chrome"));
    }

    #[test]
    fn urls_and_emails_are_not_sensitive() {
        assert!(!is_sensitive_text(
            "https://example.com/a/b?x=1",
            clean(),
            "chrome"
        ));
        assert!(!is_sensitive_text(
            "secure-1234567890@example.com",
            clean(),
            "chrome"
        ));
    }

    #[test]
    fn high_entropy_tokens_are_sensitive() {
        assert!(is_sensitive_text("Abcdefgh12345678!x", clean(), "chrome"));
        assert!(!is_sensitive_text(
            "correct horse battery staple",
            clean(),
            "chrome"
        ));
        assert!(!is_sensitive_text("abc123", clean(), "chrome"));
        assert!(!is_sensitive_text("abcdefgh12345678", clean(), "chrome"));
    }

    #[test]
    fn ordinary_text_is_not_sensitive() {
        assert!(!is_sensitive_text(
            "Hello from the clipboard",
            clean(),
            "chrome"
        ));
        assert!(!is_sensitive_text("snotch", clean(), "explorer"));
    }
}
