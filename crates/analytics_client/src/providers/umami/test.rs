use super::*;
use wiremock::{
    Mock, MockServer, ResponseTemplate,
    matchers::{method, path},
};

#[test]
fn payload_has_the_send_shape_and_no_ip() {
    let mut data = Map::new();
    data.insert("env".into(), "prod".into());
    let body = send_payload(
        "site-1",
        "https://t.example.org/",
        "sign_up",
        Some("abc"),
        data,
    );
    assert_eq!(
        body,
        json!({"type":"event","payload":{
            "website":"site-1","hostname":"t.example.org","url":"/server/sign_up",
            "name":"sign_up","id":"abc","data":{"env":"prod"}}})
    );
    assert!(!body.to_string().contains("ip"));
}

#[test]
fn payload_omits_id_when_none() {
    let body = send_payload("s", "http://h", "x", None, Map::new());
    assert!(body["payload"].get("id").is_none());
}

#[test]
fn user_agent_does_not_look_like_a_bot() {
    let ua = USER_AGENT.to_lowercase();
    for token in [
        "bot",
        "crawl",
        "spider",
        "curl",
        "reqwest",
        "python",
        "headless",
        "compatible",
    ] {
        assert!(!ua.contains(token), "{token}");
    }
    assert!(ua.starts_with("mozilla/5.0"));
}

#[tokio::test]
async fn posts_to_api_send_with_the_fixed_user_agent() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/api/send"))
        .respond_with(ResponseTemplate::new(200))
        .expect(1)
        .mount(&server)
        .await;
    UmamiProvider::new(server.uri(), "site".into())
        .send("login", Some("id"), Map::new())
        .await
        .unwrap();
    let requests = server.received_requests().await.unwrap();
    // The header matcher splits on commas, so compare the raw value.
    assert_eq!(
        requests[0]
            .headers
            .get("user-agent")
            .unwrap()
            .to_str()
            .unwrap(),
        USER_AGENT
    );
}

#[tokio::test]
async fn a_dead_host_fails_fast_instead_of_hanging() {
    let provider = UmamiProvider::new("http://127.0.0.1:1".into(), "site".into());
    let started = std::time::Instant::now();
    assert!(provider.send("login", None, Map::new()).await.is_err());
    assert!(started.elapsed() < Duration::from_secs(5));
}
