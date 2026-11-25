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

/// Meta tracking is opt-in: the service must load its configuration without
/// `META_PIXEL_ID` and `META_ACCESS_TOKEN`. Supply every other required key,
/// one reported missing field at a time (a string, or the number or boolean
/// the field's type then asks for), and expect loading to succeed.
#[test]
fn config_loads_without_meta_settings() {
    let mut settings = serde_json::Map::new();
    let mut last_added = String::new();

    for _ in 0..500 {
        let loaded = serde_json::from_value::<Config>(serde_json::Value::Object(settings.clone()));
        let error = match loaded {
            Ok(config) => {
                assert!(config.meta_pixel_id.value().is_none());
                assert!(config.meta_access_token.value().is_none());
                return;
            }
            Err(error) => error.to_string(),
        };

        if let Some(missing) = error
            .strip_prefix("missing field `")
            .and_then(|rest| rest.split('`').next())
        {
            assert!(
                !missing.starts_with("META_"),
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
