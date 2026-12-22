use std::time::Duration;

use serde_json::{json, Value};

fn number_like(value: Option<&Value>) -> Option<f64> {
    match value? {
        Value::Number(n) => n.as_f64().filter(|v| v.is_finite()),
        Value::String(s) => s.trim().parse::<f64>().ok().filter(|v| v.is_finite()),
        _ => None,
    }
}

fn text_field(value: &Value, key: &str) -> String {
    match value.get(key) {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Number(n)) => n.to_string(),
        _ => String::new(),
    }
}

pub fn parse_ipwhois(v: &Value) -> Option<Value> {
    if v.get("success").and_then(|x| x.as_bool()) == Some(false) {
        return None;
    }
    let lat = number_like(v.get("latitude"))?;
    let lng = number_like(v.get("longitude"))?;
    let timezone = v
        .get("timezone")
        .and_then(|tz| tz.get("id"))
        .and_then(|id| id.as_str())
        .unwrap_or("")
        .to_string();
    Some(json!({
        "ok": true,
        "lat": lat,
        "lng": lng,
        "city": text_field(v, "city"),
        "region": text_field(v, "region"),
        "country": text_field(v, "country"),
        "timezone": timezone,
    }))
}

pub fn parse_ipapi(v: &Value) -> Option<Value> {
    if v.get("error").is_some() && v.get("latitude").is_none() {
        return None;
    }
    let lat = number_like(v.get("latitude"))?;
    let lng = number_like(v.get("longitude"))?;
    Some(json!({
        "ok": true,
        "lat": lat,
        "lng": lng,
        "city": text_field(v, "city"),
        "region": text_field(v, "region"),
        "country": text_field(v, "country_name"),
        "timezone": text_field(v, "timezone"),
    }))
}

fn fetch_json(client: &reqwest::blocking::Client, url: &str) -> Option<Value> {
    let res = client
        .get(url)
        .header("Accept", "application/json")
        .send()
        .ok()?;
    if !res.status().is_success() {
        return None;
    }
    let text = res.text().ok()?;
    if text.len() > 200_000 {
        return None;
    }
    serde_json::from_str::<Value>(&text).ok()
}

pub fn detect_location_blocking() -> Value {
    let client = match reqwest::blocking::Client::builder()
        .timeout(Duration::from_millis(6000))
        .user_agent("Snotch/2.0 (Windows)")
        .build()
    {
        Ok(c) => c,
        Err(_) => return json!({ "ok": false }),
    };
    for (url, parser) in [
        (
            "https://ipwho.is/",
            parse_ipwhois as fn(&Value) -> Option<Value>,
        ),
        ("https://ipapi.co/json/", parse_ipapi),
    ] {
        if let Some(body) = fetch_json(&client, url) {
            if let Some(parsed) = parser(&body) {
                return parsed;
            }
        }
    }
    json!({ "ok": false })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_ipwhois_response() {
        let v = json!({
            "success": true,
            "latitude": 30.0444,
            "longitude": 31.2357,
            "city": "Cairo",
            "region": "Cairo",
            "country": "Egypt",
            "timezone": { "id": "Africa/Cairo" }
        });
        let p = parse_ipwhois(&v).unwrap();
        assert_eq!(p["ok"], true);
        assert_eq!(p["lat"], 30.0444);
        assert_eq!(p["lng"], 31.2357);
        assert_eq!(p["city"], "Cairo");
        assert_eq!(p["country"], "Egypt");
        assert_eq!(p["timezone"], "Africa/Cairo");
    }

    #[test]
    fn rejects_ipwhois_failures_and_accepts_numeric_strings() {
        assert!(parse_ipwhois(&json!({ "success": false })).is_none());
        assert!(
            parse_ipwhois(&json!({ "success": true, "latitude": "bad", "longitude": 1 })).is_none()
        );
        let p = parse_ipwhois(&json!({
            "latitude": "12.5",
            "longitude": "-4.25",
            "city": "X"
        }))
        .unwrap();
        assert_eq!(p["lat"], 12.5);
        assert_eq!(p["lng"], -4.25);
        assert_eq!(p["country"], "");
    }

    #[test]
    fn parses_ipapi_response() {
        let v = json!({
            "latitude": 40.7,
            "longitude": -74.0,
            "city": "New York",
            "region": "New York",
            "country_name": "United States",
            "timezone": "America/New_York"
        });
        let p = parse_ipapi(&v).unwrap();
        assert_eq!(p["ok"], true);
        assert_eq!(p["city"], "New York");
        assert_eq!(p["country"], "United States");
        assert_eq!(p["timezone"], "America/New_York");
        assert!(parse_ipapi(&json!({ "error": true })).is_none());
    }
}
