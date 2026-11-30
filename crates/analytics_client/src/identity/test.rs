use super::*;

#[test]
fn user_id_is_32_lower_hex_and_team_hash_is_64() {
    let keys = AnalyticsIdKeys::new("user-secret", "team-secret");
    let user = keys.user_id("macro|someone@example.com");
    let team = keys.team_hash("0191a4e0-0000-7000-8000-000000000001");
    assert_eq!(user.len(), 32);
    assert_eq!(team.len(), 64);
    assert!(
        user.bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
    );
    assert!(
        team.bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
    );
}

#[test]
fn user_id_is_a_prefix_of_the_full_hmac() {
    // Known HMAC-SHA256("key", "The quick brown fox jumps over the lazy dog").
    let keys = AnalyticsIdKeys::new("key", "key");
    assert_eq!(
        keys.team_hash("The quick brown fox jumps over the lazy dog"),
        "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8"
    );
    assert_eq!(
        keys.user_id("The quick brown fox jumps over the lazy dog"),
        "f7bc83f430538424b13298e6aa6fb143"
    );
}

#[test]
fn user_and_team_keys_differ() {
    let keys = AnalyticsIdKeys::new("a", "b");
    assert_ne!(keys.user_id("x"), keys.team_hash("x")[..32]);
}

#[test]
fn ids_match_the_pinned_shipped_values() {
    let keys = AnalyticsIdKeys::new("user-secret", "team-secret");
    assert_eq!(
        keys.user_id("macro|someone@example.com"),
        "250eb79bac54aad47efae73d28c2ca14"
    );
    assert_eq!(
        keys.team_hash("0191a4e0-0000-7000-8000-000000000001"),
        "e5dc45738f779c0dacd5bc60f0b41e1da31c94f879192afbbfae91a5fb89ae34"
    );
}
