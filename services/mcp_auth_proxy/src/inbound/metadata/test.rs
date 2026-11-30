use super::*;
use crate::{
    domain::{
        redirect_uri::RedirectUriPolicy, resource::McpResources, service::McpAuthProxyServiceDeps,
    },
    test_support::{CHATGPT_RESOURCE, FakeMacroApiTokens, Harness},
};
use axum::{
    Router,
    body::{Body, to_bytes},
    http::{Request, StatusCode},
    routing::get,
};
use std::sync::Arc;
use tower::ServiceExt;

#[tokio::test]
async fn alias_discovery_uses_fixed_resources_and_a_stable_authorization_server() {
    let harness = Harness::new();
    let service = McpAuthProxyServiceImpl::new(McpAuthProxyServiceDeps {
        public_url: "https://workspace.example.org/mcp".to_owned(),
        redirect_uri_policy: RedirectUriPolicy::new(["claude.ai"]),
        inflight_auth: harness.inflight.clone(),
        client_registrations: harness.registry.clone(),
        refresh_token_bindings: harness.registry.clone(),
        oauth_provider: harness.provider.clone(),
        email_codes: harness.email_codes.clone(),
        resources: McpResources::new(
            "https://workspace.example.org/mcp".to_owned(),
            CHATGPT_RESOURCE.to_owned(),
        )
        .with_harness_aliases([
            "https://workspace.fintaro.ai/mcp".to_owned(),
            "https://workspace.example.org/mcp".to_owned(),
            "https://workspace.example.com/mcp".to_owned(),
        ]),
        macro_api_tokens: Arc::new(FakeMacroApiTokens),
    });
    let router = Router::new()
        .route(
            "/.well-known/oauth-protected-resource/mcp",
            get(protected_resource_metadata),
        )
        .route(
            "/.well-known/oauth-authorization-server",
            get(authorization_server_metadata),
        )
        .with_state(service);
    for (host, resource) in [
        ("workspace.fintaro.ai", "https://workspace.fintaro.ai/mcp"),
        ("workspace.example.com", "https://workspace.example.com/mcp"),
        ("workspace.example.org", "https://workspace.example.org/mcp"),
        ("untrusted.example", "https://workspace.example.org/mcp"),
    ] {
        let response = router
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/.well-known/oauth-protected-resource/mcp")
                    .header(header::HOST, host)
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        let metadata: serde_json::Value =
            serde_json::from_slice(&to_bytes(response.into_body(), 4096).await.unwrap()).unwrap();
        assert_eq!(metadata["resource"], resource);
        assert_eq!(
            metadata["authorization_servers"],
            serde_json::json!(["https://workspace.example.org/mcp"])
        );
        let response = router
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/.well-known/oauth-authorization-server")
                    .header(header::HOST, host)
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        let metadata: serde_json::Value =
            serde_json::from_slice(&to_bytes(response.into_body(), 4096).await.unwrap()).unwrap();
        assert_eq!(metadata["issuer"], "https://workspace.example.org/mcp");
        assert_eq!(
            metadata["token_endpoint"],
            "https://workspace.example.org/mcp/token"
        );
    }
    let response = router
        .oneshot(
            Request::builder()
                .version(axum::http::Version::HTTP_2)
                .uri("https://workspace.example.com/.well-known/oauth-protected-resource/mcp")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    let metadata: serde_json::Value =
        serde_json::from_slice(&to_bytes(response.into_body(), 4096).await.unwrap()).unwrap();
    assert_eq!(metadata["resource"], "https://workspace.example.com/mcp");
}
