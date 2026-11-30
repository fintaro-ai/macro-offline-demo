use super::*;

#[test]
fn unconfigured_hosted_and_native_returns_are_rejected() {
    let policy = OriginalUrlPolicy::default();
    for value in [
        "https://macro.com/x",
        "https://www.macro.com/x",
        "https://dev.macro.com/x",
        "macro:///login",
        "tauri://localhost/app/login",
        "http://localhost:3000/app/login",
        "https://localhost/app/login",
        "http://tauri.localhost/app/login",
        "https://tauri.localhost/app/login",
    ] {
        assert!(!policy.is_allowed(&Url::parse(value).unwrap()), "{value}");
    }
}

#[test]
fn local_frontend_origin_is_accepted_only_when_configured() {
    let origin = Url::parse("https://proxy.example:29809").unwrap();
    for path in ["/app/login", "/app/inbox-link-callback"] {
        let url = origin.join(path).unwrap();
        assert!(
            OriginalUrlPolicy::new(Some(origin.clone()), None, None)
                .unwrap()
                .is_allowed(&url)
        );
        assert!(!OriginalUrlPolicy::default().is_allowed(&url));
    }
}

#[test]
fn local_frontend_origin_requires_exact_https_origin_without_credentials() {
    let origin = Url::parse("https://proxy.example:29809").unwrap();
    for candidate in [
        "http://proxy.example:29809/app/login",
        "https://proxy.example:29810/app/login",
        "https://proxy.example/app/login",
        "https://proxy.example.evil.example:29809/app/login",
        "https://evil.example:29809/app/login",
        "https://user:password@proxy.example:29809/app/login",
        "https://user@proxy.example:29809/app/login",
    ] {
        let url = Url::parse(candidate).unwrap();
        assert!(
            !OriginalUrlPolicy::new(Some(origin.clone()), None, None)
                .unwrap()
                .is_allowed(&url),
            "{url}"
        );
    }
    let http_origin = Url::parse("http://proxy.example:29809").unwrap();
    assert!(
        !OriginalUrlPolicy::new(Some(http_origin.clone()), None, None)
            .unwrap()
            .is_allowed(&http_origin)
    );
}

#[test]
fn configured_origins_allow_both_domains_and_exact_ports() {
    let policy = OriginalUrlPolicy::new(None, Some(r#"["https://workspace.example.com","https://workspace.example.org","https://proxy.example:8443"]"#), None).unwrap();
    for value in [
        "https://workspace.example.com/app/login?existing=1#return",
        "https://workspace.example.org/app/inbox-link-callback",
        "https://workspace.example.com:443/app/login",
        "https://proxy.example:8443/app/login",
    ] {
        let url = Url::parse(value).unwrap();
        assert!(policy.is_allowed(&url), "{url}");
        assert!(!OriginalUrlPolicy::default().is_allowed(&url), "{url}");
    }
    for value in [
        "http://workspace.example.com/app/login",
        "https://workspace.example.com:8443/app/login",
        "https://workspace.example.org:8443/app/login",
        "https://workspace.example.com.evil.example/app/login",
        "https://sub.workspace.example.com/app/login",
        "https://macro-example.com/app/login",
        "https://workspace.example.org.evil.example/app/login",
        "https://user@proxy.example:8443/app/login",
        "https://user:password@proxy.example:8443/app/login",
        "https://proxy.example/app/login",
        "https://proxy.example:8444/app/login",
    ] {
        let url = Url::parse(value).unwrap();
        assert!(!policy.is_allowed(&url), "{url}");
    }
}

#[test]
fn invalid_origin_configuration_fails_closed() {
    for value in [
        r#"["http://workspace.example.com"]"#,
        r#"["https://user@proxy.example:8443"]"#,
        r#"["https://@workspace.example.com"]"#,
        r#"["https://workspace.example.com\\"]"#,
        r#"["https://workspace.example.com\t"]"#,
        r#"["https://user:password@proxy.example:8443"]"#,
        r#"["https://workspace.example.com/app"]"#,
        r#"["https://workspace.example.com/.."]"#,
        r#"["https://workspace.example.com//"]"#,
        r#"["https://workspace.example.com?query=1"]"#,
        r#"["https://workspace.example.com#fragment"]"#,
        r#"["https://*.example.com"]"#,
        r#"["not a URL"]"#,
        r#"[1]"#,
        r#""https://workspace.example.com""#,
        "",
    ] {
        assert!(
            OriginalUrlPolicy::new(None, Some(value), None).is_err(),
            "{value}"
        );
    }
    assert!(OriginalUrlPolicy::new(None, None, None).is_ok());
    assert!(OriginalUrlPolicy::new(None, Some("[]"), None).is_ok());
}

#[test]
fn configured_app_schemes_allow_native_returns() {
    let policy =
        OriginalUrlPolicy::new(None, None, Some(r#"["macro","tauri","test-app"]"#)).unwrap();
    for value in [
        "macro://login",
        "macro:///welcome",
        "macro:///otherthing",
        "macro://otherthing/path",
        "tauri://localhost/app/login",
        "test-app://login",
    ] {
        assert!(policy.is_allowed(&Url::parse(value).unwrap()), "{value}");
    }
    for value in [
        "other-app://login",
        "macro:login",
        "macro://user@login",
        "tauri://example.com/app/login",
        "tauri://localhost:8080/app/login",
        "http://tauri.localhost/app/login",
    ] {
        assert!(!policy.is_allowed(&Url::parse(value).unwrap()), "{value}");
    }
}

#[test]
fn invalid_app_scheme_configuration_is_rejected() {
    for value in [
        r#"["http"]"#,
        r#"["https"]"#,
        r#"["javascript"]"#,
        r#"["file"]"#,
        r#"["Macro"]"#,
        r#"["macro://login"]"#,
        r#"[" macro"]"#,
        r#"[""]"#,
        r#"[1]"#,
        "",
    ] {
        assert!(
            OriginalUrlPolicy::new(None, None, Some(value)).is_err(),
            "{value}"
        );
    }
    assert!(OriginalUrlPolicy::new(None, None, Some("[]")).is_ok());
}

#[test]
fn local_frontend_origin_does_not_enable_loopback_returns() {
    let local_origin = Url::parse("http://localhost:3000").unwrap();
    let policy = OriginalUrlPolicy::new(Some(local_origin), None, None).unwrap();
    for value in [
        "http://localhost:3000/app/login",
        "http://tauri.localhost/app/login",
        "tauri://localhost/app/login",
        "https://localhost/app/login",
        "https://tauri.localhost/app/login",
    ] {
        assert!(!policy.is_allowed(&Url::parse(value).unwrap()), "{value}");
    }
}

#[test]
fn local_policy_allows_configured_loopback_returns() {
    let local_origin = Url::parse("http://localhost:3000").unwrap();
    let policy = OriginalUrlPolicy::new(
        Some(local_origin),
        Some(r#"["http://localhost:3000","http://tauri.localhost","https://tauri.localhost","https://localhost"]"#),
        Some(r#"["tauri"]"#),
    )
    .unwrap();
    for value in [
        "tauri://localhost/app/login",
        "http://tauri.localhost/app/login",
        "https://tauri.localhost/app/login",
        "http://localhost:3000/app/login",
        "https://localhost/app/login",
    ] {
        assert!(policy.is_allowed(&Url::parse(value).unwrap()), "{value}");
    }
    assert!(!policy.is_allowed(&Url::parse("https://macro.com/x").unwrap()));
}

#[test]
fn hosted_policy_can_allow_exact_loopback_origins() {
    let policy = OriginalUrlPolicy::new(
        None,
        Some(r#"["http://localhost:3000","https://tauri.localhost"]"#),
        None,
    )
    .unwrap();
    for value in [
        "http://localhost:3000/app/login",
        "https://tauri.localhost/app/login",
    ] {
        assert!(policy.is_allowed(&Url::parse(value).unwrap()), "{value}");
    }
    for value in [
        "http://localhost:3001/app/login",
        "https://localhost:3000/app/login",
        "http://tauri.localhost/app/login",
    ] {
        assert!(!policy.is_allowed(&Url::parse(value).unwrap()), "{value}");
    }
}

#[test]
fn untrusted_original_urls_are_rejected() {
    for original_url in [
        "https://example.com/app/login",
        "https://macro.com.example.com/app/login",
        "https://www.macro.com.example.com/app/login",
        "https://staging.macro.com/app/login",
        "http://macro.com/app/login",
        "http://www.macro.com/app/login",
        "http://dev.macro.com/app/login",
        "tauri://example.com/app/login",
        "http://127.0.0.1:3000/app/login",
        "javascript:alert('redirected')",
    ] {
        let original_url = Url::parse(original_url).expect("test URL should parse");
        assert!(
            !OriginalUrlPolicy::default().is_allowed(&original_url),
            "{original_url} should be rejected"
        );
    }
}
