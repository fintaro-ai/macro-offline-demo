use super::*;

#[test]
fn accepts_exact_hosts_and_explicit_ports() {
    let hosts = parse(Some(
        r#"["macro.fintaro.ai","macro.servas.ai","proxy.example:8443","proxy.example:80","proxy.example:443"]"#,
    ))
    .unwrap();
    assert_eq!(
        hosts,
        [
            "macro.fintaro.ai",
            "macro.servas.ai",
            "proxy.example:8443",
            "proxy.example:80",
            "proxy.example:443"
        ]
    );
    assert!(parse(None).unwrap().is_empty());
    assert!(parse(Some("[]")).unwrap().is_empty());
}

#[test]
fn rejects_invalid_or_broad_authorities() {
    for value in [
        "https://macro.fintaro.ai",
        "macro.fintaro.ai/",
        "macro.fintaro.ai/app",
        "macro.fintaro.ai?query=1",
        "macro.fintaro.ai#fragment",
        "user@proxy.example:8443",
        "user:password@proxy.example:8443",
        "*.fintaro.ai",
        "macro.fintaro.ai:*",
        "macro.fintaro.ai:99999",
        " macro.fintaro.ai",
        "",
    ] {
        let json = serde_json::to_string(&[value]).unwrap();
        assert!(parse(Some(&json)).is_err(), "{value}");
    }
    assert!(parse(Some(r#""macro.fintaro.ai""#)).is_err());
}

#[test]
fn alias_ports_are_exact_without_changing_legacy_hosts() {
    let hosts = vec![
        "macro.fintaro.ai".into(),
        "macro.servas.ai".into(),
        "proxy.example:8443".into(),
    ];
    for value in [
        "macro.fintaro.ai",
        "macro.servas.ai:443",
        "MACRO.FINTARO.AI:443",
        "proxy.example:8443",
        "localhost:8100",
    ] {
        assert!(has_allowed_port(value, &hosts), "{value}");
    }
    for value in [
        "macro.fintaro.ai:8443",
        "macro.servas.ai:80",
        "proxy.example",
        "proxy.example:443",
        "user@proxy.example:8443",
    ] {
        assert!(!has_allowed_port(value, &hosts), "{value}");
    }
}
