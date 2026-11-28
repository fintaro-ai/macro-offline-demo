use super::*;

#[test]
fn broker_wiring_preserves_canonical_mcp_resources() {
    for harness_base in [
        "https://harness.example",
        "https://harness.example/mcp",
        "https://harness.example/mcp/",
    ] {
        let resources = build_mcp_resources(harness_base, "https://chatgpt.example", &[]).unwrap();
        assert_eq!(resources.harness(), "https://harness.example/mcp");
        assert_eq!(
            resources.resolve(Some("https://chatgpt.example/mcp")),
            mcp_auth_proxy::domain::resource::McpResource::Chatgpt
        );
    }
}

#[test]
fn aliases_preserve_the_registered_public_path() {
    for (base, expected) in [
        (
            "https://workspace.example.org",
            "https://workspace.example.com/mcp",
        ),
        (
            "https://workspace.example.org/mcp",
            "https://workspace.example.com/mcp",
        ),
        (
            "https://workspace.example.org/gateway/mcp",
            "https://workspace.example.com/gateway/mcp",
        ),
    ] {
        let resources = build_mcp_resources(
            base,
            "https://chatgpt.example",
            &[
                "workspace.example.com".to_owned(),
                "workspace.example.org".to_owned(),
            ],
        )
        .unwrap();
        assert_eq!(
            resources.harness_for_authority(Some("workspace.example.com")),
            expected
        );
        assert!(resources.accepts(Some(expected)));
        assert!(!resources.accepts(Some("https://untrusted.example/mcp")));
    }
}
