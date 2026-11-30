use super::*;

#[test]
fn accepts_exact_hosts_and_explicit_ports() {
    let hosts = parse(Some(
        r#"["workspace.example.com","workspace.example.org","proxy.example:8443","proxy.example:80","proxy.example:443"]"#,
    ))
    .unwrap();
    assert_eq!(
        hosts,
        [
            "workspace.example.com",
            "workspace.example.org",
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
        "https://workspace.example.com",
        "workspace.example.com/",
        "workspace.example.com/app",
        "workspace.example.com?query=1",
        "workspace.example.com#fragment",
        "user@proxy.example:8443",
        "user:password@proxy.example:8443",
        "*.example.com",
        "workspace.example.com:*",
        "workspace.example.com:99999",
        " workspace.example.com",
        "",
    ] {
        let json = serde_json::to_string(&[value]).unwrap();
        assert!(parse(Some(&json)).is_err(), "{value}");
    }
    assert!(parse(Some(r#""workspace.example.com""#)).is_err());
}

#[test]
fn alias_ports_are_exact_without_changing_legacy_hosts() {
    let hosts = vec![
        "workspace.example.com".into(),
        "workspace.example.org".into(),
        "proxy.example:8443".into(),
    ];
    for value in [
        "workspace.example.com",
        "workspace.example.org:443",
        "WORKSPACE.EXAMPLE.COM:443",
        "proxy.example:8443",
        "localhost:8100",
    ] {
        assert!(has_allowed_port(value, &hosts), "{value}");
    }
    for value in [
        "workspace.example.com:8443",
        "workspace.example.org:80",
        "proxy.example",
        "proxy.example:443",
        "user@proxy.example:8443",
    ] {
        assert!(!has_allowed_port(value, &hosts), "{value}");
    }
}
