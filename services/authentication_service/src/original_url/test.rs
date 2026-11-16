use super::*;

#[test]
fn local_frontend_origin_is_accepted_only_when_configured() {
    let origin = Url::parse("https://proxy.example:29809").unwrap();
    for path in ["/app/login", "/app/inbox-link-callback"] {
        let url = origin.join(path).unwrap();
        assert!(
            OriginalUrlPolicy::new(Some(origin.clone()), None)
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
            !OriginalUrlPolicy::new(Some(origin.clone()), None)
                .unwrap()
                .is_allowed(&url),
            "{url}"
        );
    }
    let http_origin = Url::parse("http://proxy.example:29809").unwrap();
    assert!(
        !OriginalUrlPolicy::new(Some(http_origin.clone()), None)
            .unwrap()
            .is_allowed(&http_origin)
    );
}

#[test]
fn configured_origins_allow_both_domains_and_exact_ports() {
    let policy = OriginalUrlPolicy::new(None, Some(r#"["https://macro.fintaro.ai","https://macro.servas.ai","https://proxy.example:8443"]"#)).unwrap();
    for value in [
        "https://macro.fintaro.ai/app/login?existing=1#return",
        "https://macro.servas.ai/app/inbox-link-callback",
        "https://macro.fintaro.ai:443/app/login",
        "https://proxy.example:8443/app/login",
    ] {
        let url = Url::parse(value).unwrap();
        assert!(policy.is_allowed(&url), "{url}");
        assert!(!OriginalUrlPolicy::default().is_allowed(&url), "{url}");
    }
    for value in [
        "http://macro.fintaro.ai/app/login",
        "https://macro.fintaro.ai:8443/app/login",
        "https://macro.servas.ai:8443/app/login",
        "https://macro.fintaro.ai.evil.example/app/login",
        "https://sub.macro.fintaro.ai/app/login",
        "https://macro-fintaro.ai/app/login",
        "https://macro.servas.ai.evil.example/app/login",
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
        r#"["http://macro.fintaro.ai"]"#,
        r#"["https://user@proxy.example:8443"]"#,
        r#"["https://@macro.fintaro.ai"]"#,
        r#"["https://macro.fintaro.ai\\"]"#,
        r#"["https://macro.fintaro.ai\t"]"#,
        r#"["https://user:password@proxy.example:8443"]"#,
        r#"["https://macro.fintaro.ai/app"]"#,
        r#"["https://macro.fintaro.ai/.."]"#,
        r#"["https://macro.fintaro.ai//"]"#,
        r#"["https://macro.fintaro.ai?query=1"]"#,
        r#"["https://macro.fintaro.ai#fragment"]"#,
        r#"["https://*.fintaro.ai"]"#,
        r#"["not a URL"]"#,
        r#"[1]"#,
        r#""https://macro.fintaro.ai""#,
        "",
    ] {
        assert!(
            OriginalUrlPolicy::new(None, Some(value)).is_err(),
            "{value}"
        );
    }
    assert!(OriginalUrlPolicy::new(None, None).is_ok());
    assert!(OriginalUrlPolicy::new(None, Some("[]")).is_ok());
}

#[test]
fn allowed_original_urls_are_accepted() {
    for original_url in [
        "macro://login",
        "macro:///welcome",
        "macro:///otherthing",
        "macro://otherthing/path",
        "tauri://localhost/app/login",
        "http://tauri.localhost/app/login",
        "https://tauri.localhost/app/login",
        "http://localhost:3000/app/login",
        "https://localhost/app/login",
        "https://dev.macro.com/app/login",
        "https://macro.com/app/login",
        "https://www.macro.com/app/login",
    ] {
        let original_url = Url::parse(original_url).expect("test URL should parse");
        assert!(
            OriginalUrlPolicy::default().is_allowed(&original_url),
            "{original_url} should be allowed"
        );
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
