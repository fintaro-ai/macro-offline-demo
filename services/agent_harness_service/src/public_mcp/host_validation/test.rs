use super::*;
use axum::body::Body;
use rmcp::transport::streamable_http_server::{
    StreamableHttpServerConfig, StreamableHttpService, session::local::LocalSessionManager,
};
use tower::ServiceExt;

#[derive(Clone)]
struct Server;
impl rmcp::ServerHandler for Server {}

#[tokio::test]
async fn both_aliases_work_and_untrusted_hosts_or_ports_are_forbidden() {
    let hosts = vec![
        "workspace.example.com".to_owned(),
        "workspace.example.org".to_owned(),
    ];
    let mcp = StreamableHttpService::new(
        || Ok(Server),
        Arc::new(LocalSessionManager::default()),
        StreamableHttpServerConfig::default().with_allowed_hosts(hosts.clone()),
    );
    let router = layer(axum::Router::new().nest_service("/mcp", mcp), hosts);
    for (host, forbidden) in [
        ("workspace.example.com", false),
        ("workspace.example.org", false),
        ("workspace.example.org:443", false),
        ("workspace.example.com:8443", true),
        ("workspace.example.org:80", true),
        ("workspace.example.com.evil.example", true),
        ("sub.workspace.example.com", true),
        ("macro-example.com", true),
        ("untrusted.example", true),
        ("user@proxy.example:8443", true),
    ] {
        let response = router
            .clone()
            .oneshot(
                Request::builder()
                    .uri("/mcp")
                    .header(HOST, host)
                    .header("accept", "text/event-stream")
                    .body(Body::empty())
                    .unwrap(),
            )
            .await
            .unwrap();
        assert_eq!(
            response.status() == StatusCode::FORBIDDEN,
            forbidden,
            "{host}: {}",
            response.status()
        );
    }
    // HTTP/2 can supply :authority without a Host header.
    let response = router
        .oneshot(
            Request::builder()
                .uri("https://workspace.example.com:8443/mcp")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn host_and_uri_authorities_must_agree_in_http1_and_http2() {
    let hosts = vec![
        "workspace.example.com".to_owned(),
        "workspace.example.org".to_owned(),
        "workspace.example.org:8443".to_owned(),
    ];
    let mcp = StreamableHttpService::new(
        || Ok(Server),
        Arc::new(LocalSessionManager::default()),
        StreamableHttpServerConfig::default().with_allowed_hosts(hosts.clone()),
    );
    let router = layer(axum::Router::new().nest_service("/mcp", mcp), hosts);
    for version in [axum::http::Version::HTTP_11, axum::http::Version::HTTP_2] {
        for (uri, host, forbidden) in [
            ("https://workspace.example.com/mcp", None, false),
            ("https://workspace.example.org/mcp", None, false),
            ("https://workspace.example.org:8443/mcp", None, false),
            (
                "https://workspace.example.com:443/mcp",
                Some("WORKSPACE.EXAMPLE.COM"),
                false,
            ),
            (
                "https://workspace.example.org/mcp",
                Some("workspace.example.org:443"),
                false,
            ),
            (
                "https://workspace.example.org:8443/mcp",
                Some("workspace.example.org:8443"),
                false,
            ),
            (
                "https://untrusted.example/mcp",
                Some("workspace.example.com"),
                true,
            ),
            (
                "https://workspace.example.com/mcp",
                Some("untrusted.example"),
                true,
            ),
            (
                "https://workspace.example.org/mcp",
                Some("workspace.example.com"),
                true,
            ),
            (
                "https://workspace.example.org:8443/mcp",
                Some("workspace.example.org"),
                true,
            ),
            (
                "https://workspace.example.org/mcp",
                Some("workspace.example.org:8443"),
                true,
            ),
            ("https://untrusted.example/mcp", None, true),
        ] {
            let mut request = Request::builder()
                .version(version)
                .uri(uri)
                .header("accept", "text/event-stream");
            if let Some(host) = host {
                request = request.header(HOST, host);
            }
            let response = router
                .clone()
                .oneshot(request.body(Body::empty()).unwrap())
                .await
                .unwrap();
            assert_eq!(
                response.status() == StatusCode::FORBIDDEN,
                forbidden,
                "{version:?} {uri}, Host {host:?}: {}",
                response.status()
            );
        }
    }
}

#[tokio::test]
async fn duplicate_host_headers_are_forbidden_even_when_identical() {
    let hosts = vec![
        "workspace.example.com".to_owned(),
        "workspace.example.org".to_owned(),
    ];
    let mcp = StreamableHttpService::new(
        || Ok(Server),
        Arc::new(LocalSessionManager::default()),
        StreamableHttpServerConfig::default().with_allowed_hosts(hosts.clone()),
    );
    let router = layer(axum::Router::new().nest_service("/mcp", mcp), hosts);
    for version in [axum::http::Version::HTTP_11, axum::http::Version::HTTP_2] {
        for second in [
            "workspace.example.com",
            "workspace.example.org",
            "untrusted.example",
        ] {
            let response = router
                .clone()
                .oneshot(
                    Request::builder()
                        .version(version)
                        .uri("https://workspace.example.com/mcp")
                        .header(HOST, "workspace.example.com")
                        .header(HOST, second)
                        .body(Body::empty())
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(
                response.status(),
                StatusCode::FORBIDDEN,
                "{version:?}: {second}"
            );
        }
    }
}

#[tokio::test]
async fn initialize_accepts_aliases_and_rejects_a_hidden_untrusted_authority() {
    let hosts = vec![
        "workspace.example.com".to_owned(),
        "workspace.example.org".to_owned(),
    ];
    let mut config = StreamableHttpServerConfig::default().with_allowed_hosts(hosts.clone());
    config.legacy_session_mode = false;
    config.json_response = true;
    let mcp = StreamableHttpService::new(
        || Ok(Server),
        Arc::new(LocalSessionManager::default()),
        config,
    );
    let router = layer(axum::Router::new().nest_service("/mcp", mcp), hosts);
    for version in [axum::http::Version::HTTP_11, axum::http::Version::HTTP_2] {
        for (uri, host, expected) in [
            ("/mcp", "workspace.example.com", StatusCode::OK),
            (
                "https://workspace.example.com/mcp",
                "workspace.example.com",
                StatusCode::OK,
            ),
            (
                "https://workspace.example.org/mcp",
                "workspace.example.org:443",
                StatusCode::OK,
            ),
            (
                "https://untrusted.example/mcp",
                "workspace.example.com",
                StatusCode::FORBIDDEN,
            ),
            (
                "https://untrusted.example/mcp",
                "workspace.example.org",
                StatusCode::FORBIDDEN,
            ),
            (
                "https://workspace.example.com/mcp",
                "untrusted.example",
                StatusCode::FORBIDDEN,
            ),
        ] {
            let body = serde_json::json!({
                "jsonrpc": "2.0",
                "id": 1,
                "method": "initialize",
                "params": {
                    "protocolVersion": "2025-03-26",
                    "capabilities": {},
                    "clientInfo": { "name": "test-client", "version": "1.0" }
                }
            });
            let response = router
                .clone()
                .oneshot(
                    Request::builder()
                        .method("POST")
                        .version(version)
                        .uri(uri)
                        .header(HOST, host)
                        .header("accept", "application/json, text/event-stream")
                        .header("content-type", "application/json")
                        .body(Body::from(body.to_string()))
                        .unwrap(),
                )
                .await
                .unwrap();
            assert_eq!(
                response.status(),
                expected,
                "{version:?} {uri}, Host {host}"
            );
        }
    }
}
