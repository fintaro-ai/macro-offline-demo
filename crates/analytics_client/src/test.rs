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

mod umami_client {
    use super::*;
    use wiremock::{
        Mock, MockServer, ResponseTemplate,
        matchers::{method, path},
    };

    fn config(host: &str, server_ids: &str) -> UmamiConfig {
        UmamiConfig::from_optional(
            Some(host),
            Some("site"),
            Some(server_ids),
            Some("u"),
            Some("t"),
            Some("example.org"),
            Environment::Local,
            Arc::new(Allows),
        )
        .unwrap()
    }

    async fn sent_body(
        config: UmamiConfig,
        server: &MockServer,
        event: UsageEvent<'_>,
    ) -> serde_json::Value {
        Mock::given(method("POST"))
            .and(path("/api/send"))
            .respond_with(ResponseTemplate::new(200))
            .mount(server)
            .await;
        AnalyticsClient::new(AnalyticsClientConfig {
            umami: Some(config),
            ..Default::default()
        })
        .track_umami(&event)
        .await
        .unwrap();
        let requests = server.received_requests().await.unwrap();
        serde_json::from_slice(&requests[0].body).unwrap()
    }

    struct Allows;
    impl ConsentLookup for Allows {
        fn objected<'a>(&'a self, _: &'a str) -> Pin<Box<dyn Future<Output = bool> + Send + 'a>> {
            Box::pin(async { false })
        }
    }

    struct Objects;
    impl ConsentLookup for Objects {
        fn objected<'a>(&'a self, _: &'a str) -> Pin<Box<dyn Future<Output = bool> + Send + 'a>> {
            Box::pin(async { true })
        }
    }

    #[test]
    fn stays_off_without_host_or_website() {
        let env = Environment::Local;
        assert!(
            UmamiConfig::from_optional(
                None,
                Some("s"),
                None,
                None,
                None,
                None,
                env,
                Arc::new(Allows)
            )
            .is_none()
        );
        assert!(
            UmamiConfig::from_optional(
                Some("h"),
                Some(" "),
                None,
                None,
                None,
                None,
                env,
                Arc::new(Allows)
            )
            .is_none()
        );
    }

    #[test]
    fn ids_default_to_off_and_need_both_secrets() {
        let env = Environment::Local;
        let on = |ids, u, t| {
            UmamiConfig::from_optional(Some("h"), Some("s"), ids, u, t, None, env, Arc::new(Allows))
                .unwrap()
                .server_ids
        };
        assert!(!on(None, Some("u"), Some("t")));
        assert!(!on(Some("aus"), Some("u"), Some("t")));
        assert!(!on(Some("an"), Some("u"), None));
        assert!(on(Some("an"), Some("u"), Some("t")));
    }

    #[tokio::test]
    async fn without_configuration_nothing_is_sent() {
        let client = AnalyticsClient::noop();
        client
            .track_umami(&UsageEvent::new("login", Some("macro|a@example.com")))
            .await
            .unwrap();
    }

    #[tokio::test]
    async fn with_ids_on_the_event_has_hashed_id_and_team_but_no_plaintext() {
        let server = MockServer::start().await;
        let event = UsageEvent::new("team_join", Some("macro|a@example.com")).team(Some("team-1"));
        let body = sent_body(config(&server.uri(), "an"), &server, event).await;
        let text = body.to_string();
        assert_eq!(body["payload"]["id"].as_str().unwrap().len(), 32);
        assert_eq!(body["payload"]["data"]["team"].as_str().unwrap().len(), 64);
        assert!(!text.contains("a@example.com") && !text.contains("team-1"));
    }

    #[tokio::test]
    async fn with_ids_off_there_is_neither_id_nor_team() {
        let server = MockServer::start().await;
        let event = UsageEvent::new("team_join", Some("macro|a@example.com")).team(Some("team-1"));
        let body = sent_body(config(&server.uri(), "aus"), &server, event).await;
        assert!(body["payload"].get("id").is_none());
        assert!(body["payload"]["data"].get("team").is_none());
    }

    #[tokio::test]
    async fn after_an_objection_the_event_counts_without_id_and_team() {
        let server = MockServer::start().await;
        let mut config = config(&server.uri(), "an");
        config.consent = Arc::new(Objects);
        let event = UsageEvent::new("team_join", Some("macro|a@example.com")).team(Some("team-1"));
        let body = sent_body(config, &server, event).await;
        assert_eq!(body["payload"]["name"], "team_join");
        assert!(body["payload"].get("id").is_none());
        assert!(body["payload"]["data"].get("team").is_none());
    }

    #[tokio::test]
    async fn a_dead_host_returns_an_error_without_hanging() {
        let client = AnalyticsClient::new(AnalyticsClientConfig {
            umami: Some(config("http://127.0.0.1:1", "an")),
            ..Default::default()
        });
        let started = std::time::Instant::now();
        assert!(
            client
                .track_umami(&UsageEvent::new("login", Some("u")))
                .await
                .is_err()
        );
        assert!(started.elapsed() < std::time::Duration::from_secs(5));
    }
}

/// Bait: an implementation that ignores objections must not come back into a
/// production path. `UmamiConfig::from_optional` takes the lookup as an
/// argument, so a service has to pass a real one.
#[test]
fn no_source_file_uses_a_consent_lookup_that_ignores_objections() {
    // Built so this file does not match its own search.
    let needle = format!("{}{}", "NoObjec", "tions");
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let mut stack = vec![root.join("crates"), root.join("services")];
    let mut offenders = Vec::new();
    while let Some(dir) = stack.pop() {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                if entry.file_name() != "target" && entry.file_name() != "node_modules" {
                    stack.push(path);
                }
            } else if path.extension().is_some_and(|e| e == "rs")
                && std::fs::read_to_string(&path).is_ok_and(|s| s.contains(&needle))
            {
                offenders.push(path);
            }
        }
    }
    assert!(offenders.is_empty(), "found {needle} in {offenders:?}");
}
