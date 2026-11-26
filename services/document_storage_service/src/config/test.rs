use std::sync::Arc;

use super::Config;

#[test]
fn missing_posthog_key_fails_config_loading() {
    let error = serde_json::from_value::<Config>(serde_json::json!({}))
        .err()
        .expect("missing PostHog configuration must fail startup");

    assert!(
        error
            .to_string()
            .contains("missing field `POSTHOG_API_KEY`")
    );
}

struct NoOneObjects;

impl analytics_client::ConsentLookup for NoOneObjects {
    fn objected<'a>(
        &'a self,
        _: &'a str,
    ) -> std::pin::Pin<Box<dyn std::future::Future<Output = bool> + Send + 'a>> {
        Box::pin(async { false })
    }
}

/// Meta and Umami tracking are opt-in: the service must load its configuration without
/// `META_PIXEL_ID` and `META_ACCESS_TOKEN`. Supply every other required key,
/// one reported missing field at a time (a string, or the number or boolean
/// the field's type then asks for), and expect loading to succeed.
#[test]
fn config_loads_without_analytics_settings() {
    let mut settings = serde_json::Map::new();
    let mut last_added = String::new();

    for _ in 0..500 {
        let loaded = serde_json::from_value::<Config>(serde_json::Value::Object(settings.clone()));
        let error = match loaded {
            Ok(config) => {
                assert!(config.meta_pixel_id.value().is_none());
                assert!(config.meta_access_token.value().is_none());
                assert!(config.umami(Arc::new(NoOneObjects)).is_none());

                for (key, value) in [
                    ("UMAMI_HOST", "https://analytics.example.test"),
                    ("UMAMI_WEBSITE_ID", "test-site"),
                ] {
                    let mut partial = settings.clone();
                    partial.insert(key.into(), serde_json::json!(value));
                    let config =
                        serde_json::from_value::<Config>(serde_json::Value::Object(partial))
                            .expect("partial Umami settings must load");
                    assert!(config.umami(Arc::new(NoOneObjects)).is_none());
                }

                settings.insert(
                    "UMAMI_HOST".into(),
                    serde_json::json!("https://analytics.example.test"),
                );
                settings.insert("UMAMI_WEBSITE_ID".into(), serde_json::json!("test-site"));
                let config = serde_json::from_value::<Config>(serde_json::Value::Object(settings))
                    .expect("complete Umami settings must load");
                let umami = config
                    .umami(Arc::new(NoOneObjects))
                    .expect("host and website id enable Umami");
                assert!(!umami.server_ids);
                return;
            }
            Err(error) => error.to_string(),
        };

        if let Some(missing) = error
            .strip_prefix("missing field `")
            .and_then(|rest| rest.split('`').next())
        {
            assert!(
                !missing.starts_with("META_")
                    && !missing.starts_with("UMAMI_")
                    && !missing.starts_with("ANALYTICS_"),
                "config still requires {missing}"
            );
            last_added = missing.to_owned();
            settings.insert(missing.to_owned(), serde_json::json!("placeholder"));
        } else if error.contains("expected a boolean") {
            settings.insert(last_added.clone(), serde_json::json!(true));
        } else if error.contains("expected i64")
            || error.contains("expected u64")
            || error.contains("expected usize")
            || error.contains("expected u16")
            || error.contains("expected u32")
        {
            settings.insert(last_added.clone(), serde_json::json!(1));
        } else {
            panic!("config failed for another reason: {error}");
        }
    }

    panic!("config kept reporting missing fields");
}
