use super::Config;
use serde_json::json;

#[test]
fn digest_email_config_requires_explicit_enablement() {
    let mut values = json!({
        "DATABASE_URL": "postgres://localhost/macro",
        "INTERNAL_API_KEY": "test-key",
        "URL_SIGNING_HMAC": "test-signing-key",
        "ENVIRONMENT": "local",
        "REDIS_URI": "redis://localhost",
        "LAST_ONLINE_REDIS_URI": "redis://localhost",
        "KAFKA_BROKERS": "localhost:9092",
        "APPLE_BUNDLE_ID": "com.example.app",
        "SNS_APNS_PLATFORM_ARN": "test-apns",
        "SNS_FCM_PLATFORM_ARN": "test-fcm"
    });

    let config: Config = serde_json::from_value(values.clone()).expect("config should load");
    assert!(!config.digest_email_enabled);

    for enabled in [false, true] {
        values["DIGEST_EMAIL_ENABLED"] = json!(enabled);
        let config: Config = serde_json::from_value(values.clone()).expect("config should load");
        assert_eq!(config.digest_email_enabled, enabled);
    }
}
