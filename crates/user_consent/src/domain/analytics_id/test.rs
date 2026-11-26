use super::*;

#[test]
fn id_is_32_hex_characters_and_stable() {
    let key = AnalyticsIdKey::new("secret").unwrap();
    let id = key.analytics_id("macro|a@example.com");
    assert_eq!(id.len(), ANALYTICS_ID_LEN);
    assert!(id.chars().all(|c| c.is_ascii_hexdigit()));
    assert_eq!(id, key.analytics_id("macro|a@example.com"));
}

#[test]
fn id_differs_per_user_and_per_secret() {
    let key = AnalyticsIdKey::new("secret").unwrap();
    let other = AnalyticsIdKey::new("other").unwrap();
    assert_ne!(key.analytics_id("a"), key.analytics_id("b"));
    assert_ne!(key.analytics_id("a"), other.analytics_id("a"));
}

#[test]
fn id_matches_the_hmac_sha256_reference() {
    // HMAC-SHA256(key = "key", "The quick brown fox jumps over the lazy dog")
    // = f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8
    let key = AnalyticsIdKey::new("key").unwrap();
    assert_eq!(
        key.analytics_id("The quick brown fox jumps over the lazy dog"),
        "f7bc83f430538424b13298e6aa6fb143"
    );
}

#[test]
fn blank_secret_is_refused() {
    assert!(AnalyticsIdKey::new("  ").is_err());
}

#[test]
fn id_matches_the_pinned_shipped_value() {
    let key = AnalyticsIdKey::new("user-secret").unwrap();
    assert_eq!(
        key.analytics_id("macro|someone@example.com"),
        "250eb79bac54aad47efae73d28c2ca14"
    );
}
