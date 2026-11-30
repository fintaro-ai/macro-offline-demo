use crate::config::Config;

#[test]
fn return_urls_are_exact_origin_and_configuration_is_test_only() {
    let config = Config {
        client_id: "test-client".into(),
        client_secret: None,
        project_id: "test-project".into(),
        project_audiences: vec![
            "test-client".into(),
            "test-project".into(),
            "test-broker-client".into(),
            "test-mcp-client".into(),
        ],
        organization_id: "test-org".into(),
        callback_url: "https://macro-test.servas.ai/auth/oauth/redirect"
            .parse()
            .expect("URL"),
        frontend_url: "https://macro-test.servas.ai".parse().expect("URL"),
        post_logout_url: "https://macro-test.servas.ai/app/login"
            .parse()
            .expect("URL"),
        signing_key: "test-key-with-at-least-thirty-two-bytes".into(),
        tenant_id: "11111111-1111-4111-8111-111111111111".into(),
        database_url: "postgres://unused".into(),
        bind_address: "127.0.0.1:0".into(),
    };
    config.validate().expect("test configuration");
    assert_eq!(
        config.return_url(None).expect("default").as_str(),
        "https://macro-test.servas.ai/app"
    );
    assert_eq!(
        config
            .return_url(Some("/app/document/test?view=full"))
            .expect("relative return")
            .path(),
        "/app/document/test"
    );
    let mut credentialed = config.frontend_url.clone();
    credentialed
        .set_username("test-user")
        .expect("fixture username");
    credentialed
        .set_password(Some("test-password"))
        .expect("fixture password");
    assert!(config.return_url(Some(credentialed.as_str())).is_err());
    for value in [
        "https://evil.invalid/app",
        "//evil.invalid/app",
        "https://macro-test.servas.ai.evil.invalid/app",
        "https://macro-test.servas.ai:444/app",
        "http://macro-test.servas.ai/app",
        "javascript:alert(1)",
        "/\\evil.invalid/app",
    ] {
        assert!(
            config.return_url(Some(value)).is_err(),
            "must reject {value}"
        );
    }
    let mut production = config.clone();
    production.frontend_url = "https://macro.servas.ai".parse().expect("URL");
    assert!(production.validate().is_err());
    for audiences in [
        vec![],
        vec!["test-project".into(), "test-broker-client".into()],
        vec!["test-client".into(), "test-broker-client".into()],
        vec![
            "test-client".into(),
            "test-project".into(),
            "test-client".into(),
        ],
        vec![
            "test-client".into(),
            "test-project".into(),
            "https://untrusted.invalid".into(),
        ],
        ["test-client".into(), "test-project".into()]
            .into_iter()
            .chain((0..16).map(|i| format!("audience-{i}")))
            .collect(),
    ] {
        let mut invalid = config.clone();
        invalid.project_audiences = audiences;
        assert!(invalid.validate().is_err());
    }
    let mut different_tenant = config;
    different_tenant.tenant_id = "11111111-1111-4111-8111-111111111112".into();
    assert!(different_tenant.validate().is_err());
}
