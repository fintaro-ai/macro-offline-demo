use super::*;

#[test]
fn meta_stays_off_when_nothing_is_set() {
    assert!(MetaConfig::from_optional(None, None, None).is_none());
}

#[test]
fn meta_stays_off_for_empty_values() {
    assert!(MetaConfig::from_optional(Some(""), Some(""), None).is_none());
    assert!(MetaConfig::from_optional(Some("123456789012345"), Some(""), None).is_none());
    assert!(MetaConfig::from_optional(Some(""), Some("EAAB-real-token"), None).is_none());
}

#[test]
fn meta_stays_off_for_whitespace_values() {
    assert!(MetaConfig::from_optional(Some("  \n"), Some("EAAB-real-token"), None).is_none());
    assert!(MetaConfig::from_optional(Some("123456789012345"), Some(" \t "), None).is_none());
}

#[test]
fn meta_stays_off_for_placeholders() {
    assert!(
        MetaConfig::from_optional(Some("local-meta-pixel"), Some("EAAB-real-token"), None)
            .is_none()
    );
    assert!(
        MetaConfig::from_optional(Some("macro-test-disabled"), Some("EAAB-real-token"), None)
            .is_none()
    );
    assert!(
        MetaConfig::from_optional(
            Some("123456789012345"),
            Some("local-meta-access-token"),
            None
        )
        .is_none()
    );
}

#[test]
fn meta_stays_off_when_only_one_setting_is_present() {
    assert!(MetaConfig::from_optional(Some("123456789012345"), None, None).is_none());
    assert!(MetaConfig::from_optional(None, Some("EAAB-real-token"), None).is_none());
}

#[test]
fn meta_turns_on_for_a_real_pixel_id_and_token() {
    let config = MetaConfig::from_optional(
        Some(" 123456789012345\n"),
        Some(" EAAB-real-token "),
        Some("TEST123"),
    )
    .unwrap();

    assert_eq!(config.pixel_id, "123456789012345");
    assert_eq!(config.access_token, "EAAB-real-token");
    assert_eq!(config.test_event_code.as_deref(), Some("TEST123"));
}

#[test]
fn blank_test_event_code_is_dropped() {
    let config =
        MetaConfig::from_optional(Some("123456789012345"), Some("EAAB-real-token"), Some("  "))
            .unwrap();

    assert_eq!(config.test_event_code, None);
}
