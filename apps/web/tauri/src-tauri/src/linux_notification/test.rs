use super::*;

#[test]
fn desktop_entry_prefers_the_binary_name_then_the_product() {
    assert_eq!(desktop_entry(Some("Macro"), Some("Product"), "com.macro.app"), "Macro");
    assert_eq!(desktop_entry(None, Some("Macro"), "com.macro.app"), "Macro");
    assert_eq!(desktop_entry(Some(""), None, "com.macro.app"), "com.macro.app");
    assert_eq!(desktop_entry(None, None, "com.macro.app"), "com.macro.app");
}

#[test]
fn activation_url_matches_the_macos_notification_destination() {
    let delivery = Uuid::nil();
    let url = activation_url("n 1&x", &delivery);
    assert_eq!(url.scheme(), "macro");
    assert_eq!(url.path(), "/notification");
    let pairs: Vec<_> = url.query_pairs().into_owned().collect();
    assert_eq!(
        pairs,
        [
            ("notificationId".to_owned(), "n 1&x".to_owned()),
            ("deliveryId".to_owned(), delivery.to_string()),
        ]
    );
}
