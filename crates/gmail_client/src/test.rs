use wiremock::matchers::{header, method, path, query_param};
use wiremock::{Mock, MockServer, ResponseTemplate};

use super::*;

#[tokio::test]
async fn injectable_urls_route_requests_to_the_configured_endpoint() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/gmail/users/me/messages"))
        .and(header("authorization", "Bearer test-token"))
        .and(query_param("maxResults", "1"))
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
            "messages": [{ "id": "message-1", "threadId": "thread-1" }]
        })))
        .expect(1)
        .mount(&server)
        .await;

    let client = GmailClient::new_with_urls(
        "projects/test/topics/gmail".to_string(),
        format!("{}/gmail/", server.uri()),
        format!("{}/people/", server.uri()),
        format!("{}/jwks", server.uri()),
        "test-audience".to_string(),
    );

    let message_ids = client
        .list_messages("test-token", 1, &[])
        .await
        .expect("configured Gmail endpoint should be used");

    assert_eq!(message_ids, vec!["message-1"]);
    assert_eq!(client.contacts_url, format!("{}/people", server.uri()));
    assert_eq!(client.certs_url, format!("{}/jwks", server.uri()));
    assert_eq!(client.audience, "test-audience");
    assert_eq!(
        client.subscription_topic.as_deref(),
        Some("projects/test/topics/gmail")
    );
}

fn locked_client(server: &MockServer) -> GmailClient {
    GmailClient::new_with_urls(
        "projects/test/topics/gmail".to_string(),
        format!("{}/gmail/", server.uri()),
        format!("{}/people/", server.uri()),
        format!("{}/jwks", server.uri()),
        "test-audience".to_string(),
    )
    .with_mailbox_access(false)
}

/// With `GMAIL_MAILBOX_ENABLED` off, a stored token must not reach Gmail or
/// the People API: every API method fails before any request is built.
#[tokio::test]
async fn locked_client_sends_no_request_to_gmail_or_people_api() {
    let server = MockServer::start().await;
    Mock::given(wiremock::matchers::any())
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({})))
        .expect(0)
        .mount(&server)
        .await;
    let client = locked_client(&server);

    let results = [
        (
            "list_messages",
            client.list_messages("t", 1, &[]).await.err(),
        ),
        (
            "list_threads",
            client.list_threads("t", 1, None, &[]).await.err(),
        ),
        ("get_thread", client.get_thread("t", "x").await.err()),
        ("get_profile", client.get_profile("t").await.err()),
        ("get_message", client.get_message("t", "x").await.err()),
        (
            "get_raw_message",
            client.get_raw_message("t", "x").await.err(),
        ),
        (
            "send_message",
            client.send_message("t", b"x", None).await.err(),
        ),
        (
            "fetch_user_labels",
            client.fetch_user_labels("t").await.err(),
        ),
        ("list_filters", client.list_filters("t").await.err()),
        ("list_send_as", client.list_send_as("t").await.err()),
        ("get_self_contact", client.get_self_contact("t").await.err()),
        (
            "get_contacts_page",
            client.get_contacts_page("t", None, None).await.err(),
        ),
        (
            "get_other_contacts_page",
            client.get_other_contacts_page("t", None, None).await.err(),
        ),
        (
            "get_history_page",
            client.get_history_page("t", "1", None).await.err(),
        ),
        ("register_watch", client.register_watch("t").await.err()),
        ("stop_watch", client.stop_watch("t").await.err()),
    ];

    for (name, error) in results {
        assert!(
            matches!(error, Some(GmailApiHttpError::MailboxDisabled)),
            "{name} must refuse while Gmail access is off, got {error:?}"
        );
    }
    // Dropping the server verifies `expect(0)`; check explicitly as well.
    assert!(
        server
            .received_requests()
            .await
            .expect("request recording is on")
            .is_empty(),
        "a locked client must not contact Gmail"
    );
}

#[tokio::test]
async fn unlocked_client_still_reaches_gmail() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/gmail/users/me/messages"))
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
            "messages": [{ "id": "message-1", "threadId": "thread-1" }]
        })))
        .expect(1)
        .mount(&server)
        .await;

    let client = locked_client(&server).with_mailbox_access(true);

    assert_eq!(
        client
            .list_messages("t", 1, &[])
            .await
            .expect("open client"),
        vec!["message-1"]
    );
}

#[test]
fn mailbox_switch_is_off_unless_explicitly_true() {
    for (value, expected) in [
        (None, false),
        (Some(""), false),
        (Some("false"), false),
        (Some("0"), false),
        (Some("yes"), false),
        (Some("true"), true),
        (Some("TRUE"), true),
        (Some(" 1 "), true),
    ] {
        assert_eq!(mailbox_switch(value), expected, "value {value:?}");
    }
}
