use mcp_auth_proxy::domain::redirect_uri::{RedirectTrust, RedirectUriPolicy};

use super::*;

#[test]
fn broker_wiring_preserves_canonical_mcp_resources() {
    for harness_base in [
        "https://harness.example",
        "https://harness.example/mcp",
        "https://harness.example/mcp/",
    ] {
        let resources = build_mcp_resources(harness_base, "https://chatgpt.example");
        assert_eq!(resources.harness(), "https://harness.example/mcp");
        assert_eq!(
            resources.resolve(Some("https://chatgpt.example/mcp")),
            mcp_auth_proxy::domain::resource::McpResource::Chatgpt
        );
    }
}

#[test]
fn default_redirect_hosts_trust_cursor_web_agent_callbacks() {
    let policy = RedirectUriPolicy::new(DEFAULT_MCP_ALLOWED_REDIRECT_HOSTS);

    assert_eq!(
        policy.trust("https://cursor.com/agents/mcp/oauth/callback"),
        Some(RedirectTrust::Trusted)
    );
    assert_eq!(
        policy.trust("https://www.cursor.com/agents/mcp/oauth/callback"),
        Some(RedirectTrust::Trusted)
    );
}
