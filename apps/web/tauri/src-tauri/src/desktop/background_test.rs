use super::*;

#[test]
fn hides_to_tray_by_default() {
    assert!(BackgroundSettings::default().hide_to_tray);
    assert!(BackgroundSettings::parse("").hide_to_tray);
    assert!(BackgroundSettings::parse("not json").hide_to_tray);
    assert!(BackgroundSettings::parse("{}").hide_to_tray);
}

#[test]
fn reads_the_saved_switch() {
    assert!(!BackgroundSettings::parse(r#"{"hideToTray":false}"#).hide_to_tray);
    assert!(BackgroundSettings::parse(r#"{"hideToTray":true}"#).hide_to_tray);
}

#[test]
fn saved_settings_round_trip() {
    let off = BackgroundSettings { hide_to_tray: false };
    let raw = serde_json::to_string(&off).unwrap();
    assert_eq!(BackgroundSettings::parse(&raw), off);
}

#[test]
fn close_hides_only_when_enabled_and_not_quitting() {
    let on = BackgroundSettings { hide_to_tray: true };
    let off = BackgroundSettings { hide_to_tray: false };
    assert!(should_hide_on_close(on, false));
    assert!(!should_hide_on_close(on, true));
    assert!(!should_hide_on_close(off, false));
}

#[test]
fn detects_the_login_item_argument() {
    assert!(is_background_launch(["macro", "--background"]));
    assert!(!is_background_launch(["macro", "macro:///task/1"]));
    assert!(!is_background_launch(Vec::<String>::new()));
}
