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
    let hosts = vec!["macro.fintaro.ai".to_owned(), "macro.servas.ai".to_owned()];
    let mcp = StreamableHttpService::new(
        || Ok(Server),
        Arc::new(LocalSessionManager::default()),
        StreamableHttpServerConfig::default().with_allowed_hosts(hosts.clone()),
    );
    let router = layer(axum::Router::new().nest_service("/mcp", mcp), hosts);
    for (host, forbidden) in [
        ("macro.fintaro.ai", false),
        ("macro.servas.ai", false),
        ("macro.servas.ai:443", false),
        ("macro.fintaro.ai:8443", true),
        ("macro.servas.ai:80", true),
        ("macro.fintaro.ai.evil.example", true),
        ("sub.macro.fintaro.ai", true),
        ("macro-fintaro.ai", true),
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
                .uri("https://macro.fintaro.ai:8443/mcp")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::FORBIDDEN);
}
