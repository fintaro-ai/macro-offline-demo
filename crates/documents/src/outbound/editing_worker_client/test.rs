use super::*;
use std::time::Duration;

#[tokio::test]
async fn connection_failure_has_monitorable_context_and_preserves_cause() {
    // Reserve a port without listening so connection attempts are refused.
    let socket = tokio::net::TcpSocket::new_v4().unwrap();
    socket.bind("127.0.0.1:0".parse().unwrap()).unwrap();
    let client = ReqwestEditingWorkerClient::new(
        format!("http://{}", socket.local_addr().unwrap()),
        Arc::new(
            Client::builder()
                .no_proxy()
                .timeout(Duration::from_secs(5))
                .build()
                .unwrap(),
        ),
    );

    let error = client
        .edit(
            "test-document",
            &"test-token".to_owned().into(),
            "edit",
            EditMode::Supervised,
            None,
        )
        .await
        .err()
        .expect("a connection to a port that is not listening must fail");

    assert_eq!(error.to_string(), "editing worker request failed");
    assert!(error.downcast_ref::<reqwest::Error>().unwrap().is_connect());
}

#[tokio::test]
async fn timeout_has_monitorable_context_and_preserves_cause() {
    // Keep the connection queued without serving a response.
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let client = ReqwestEditingWorkerClient::new(
        format!("http://{}", listener.local_addr().unwrap()),
        Arc::new(
            Client::builder()
                .no_proxy()
                .timeout(Duration::from_millis(100))
                .build()
                .unwrap(),
        ),
    );

    let error = client
        .edit(
            "test-document",
            &"test-token".to_owned().into(),
            "edit",
            EditMode::Supervised,
            None,
        )
        .await
        .err()
        .expect("a worker that never responds must time out");

    assert_eq!(error.to_string(), "editing worker request failed");
    assert!(error.downcast_ref::<reqwest::Error>().unwrap().is_timeout());
}

#[cfg(feature = "ai_tools")]
#[tokio::test]
async fn word_document_requests_carry_the_token_and_surface_agent_errors() {
    use crate::domain::word_document::{WordDocumentOperation, WordDocumentRequest};
    use axum::{Json, Router, http::StatusCode, routing::post};

    let bodies = Arc::new(std::sync::Mutex::new(Vec::<serde_json::Value>::new()));
    let seen = bodies.clone();
    let app = Router::new().route(
        "/docx",
        post(move |Json(body): Json<serde_json::Value>| {
            let seen = seen.clone();
            async move {
                let edit = body["request"]["action"] == "edit";
                seen.lock().unwrap().push(body);
                if edit {
                    (
                        StatusCode::UNPROCESSABLE_ENTITY,
                        Json(serde_json::json!({ "error": "No paragraph or block has id x." })),
                    )
                } else {
                    (
                        StatusCode::OK,
                        Json(serde_json::json!({ "content": "Word document with 2 blocks." })),
                    )
                }
            }
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    let client = ReqwestEditingWorkerClient::new(
        url,
        Arc::new(Client::builder().no_proxy().build().unwrap()),
    );
    let token = "test-token".to_owned().into();

    let read = client
        .word_document(
            "doc",
            &token,
            &WordDocumentRequest::Read {
                start: None,
                count: None,
            },
        )
        .await
        .unwrap();
    assert_eq!(read.content, "Word document with 2 blocks.");

    let error = client
        .word_document(
            "doc",
            &token,
            &WordDocumentRequest::Edit {
                operations: vec![WordDocumentOperation::Delete { id: "x".into() }],
                track_changes: None,
                author: "Jacob Beckerman".into(),
            },
        )
        .await
        .unwrap_err();
    assert_eq!(
        error
            .downcast_ref::<crate::domain::word_document::WordDocumentRejected>()
            .map(ToString::to_string),
        Some("No paragraph or block has id x.".to_owned())
    );

    let bodies = bodies.lock().unwrap();
    assert_eq!(
        bodies[0],
        serde_json::json!({
            "documentId": "doc",
            "documentToken": "test-token",
            "request": { "action": "read" },
        })
    );
    assert_eq!(
        bodies[1]["request"],
        serde_json::json!({
            "action": "edit",
            "operations": [{ "type": "delete", "id": "x" }],
            "author": "Jacob Beckerman",
        })
    );
}

#[tokio::test]
async fn document_ops_return_refusals_as_results_and_fail_on_bad_shapes() {
    use crate::domain::document_ops::DocumentOpsRequest;
    use axum::{Json, Router, http::StatusCode, routing::post};

    let bodies = Arc::new(std::sync::Mutex::new(Vec::<serde_json::Value>::new()));
    let seen = bodies.clone();
    let app = Router::new().route(
        "/document-ops",
        post(move |Json(body): Json<serde_json::Value>| {
            let seen = seen.clone();
            async move {
                let kind = body["ops"][0]["kind"].clone();
                seen.lock().unwrap().push(body);
                match kind.as_str() {
                    Some("setText") => (
                        StatusCode::UNPROCESSABLE_ENTITY,
                        Json(serde_json::json!({
                            "error": "no node x",
                            "ok": false,
                            "reason": "invalid_op",
                            "message": "no node x",
                            "opIndex": 0,
                            "revision": "r1",
                        })),
                    ),
                    Some(_) => (
                        StatusCode::BAD_REQUEST,
                        Json(serde_json::json!({ "success": false, "error": { "name": "ZodError" } })),
                    ),
                    None => (
                        StatusCode::OK,
                        Json(serde_json::json!({ "ok": true, "revision": "r1", "applied": 0, "refs": {} })),
                    ),
                }
            }
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    let client = ReqwestEditingWorkerClient::new(
        url,
        Arc::new(Client::builder().no_proxy().build().unwrap()),
    );
    let token = "test-token".to_owned().into();
    let request =
        |expected_revision: Option<&str>, ops: Vec<serde_json::Value>| DocumentOpsRequest {
            expected_revision: expected_revision.map(str::to_owned),
            ops,
        };

    let read = client
        .document_ops("doc", &token, &request(None, vec![]))
        .await
        .unwrap();
    assert!(read.ok);
    assert_eq!(read.revision, "r1");

    let refused = client
        .document_ops(
            "doc",
            &token,
            &request(
                Some("r1"),
                vec![serde_json::json!({ "kind": "setText", "node": "x", "text": "y" })],
            ),
        )
        .await
        .unwrap();
    assert!(!refused.ok);
    assert_eq!(refused.reason.as_deref(), Some("invalid_op"));
    assert_eq!(refused.op_index, Some(0));

    let error = client
        .document_ops(
            "doc",
            &token,
            &request(None, vec![serde_json::json!({ "kind": "nope" })]),
        )
        .await
        .unwrap_err();
    assert_eq!(
        error.to_string(),
        r#"editing worker returned 400 Bad Request: {"name":"ZodError"}"#
    );

    let bodies = bodies.lock().unwrap();
    assert_eq!(
        bodies[0],
        serde_json::json!({ "documentId": "doc", "documentToken": "test-token", "ops": [] })
    );
    assert_eq!(bodies[1]["expectedRevision"], "r1");
}

#[cfg(feature = "ai_tools")]
#[tokio::test]
async fn edit_reports_the_revision_the_worker_left() {
    use axum::{Json, Router, routing::post};

    let app = Router::new().route(
        "/edit",
        post(|| async {
            Json(serde_json::json!({
                "ops": [{}, {}],
                "usage": [{ "model": "gemini-3.8-flash", "inputTokens": 12, "outputTokens": 3 }],
                "revision": "AQID",
            }))
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
    let client = ReqwestEditingWorkerClient::new(
        url,
        Arc::new(Client::builder().no_proxy().build().unwrap()),
    );

    let result = client
        .edit(
            "doc",
            &"test-token".to_owned().into(),
            "Replace Q3 with Q4",
            EditMode::Fast,
            None,
        )
        .await
        .unwrap();

    assert_eq!(result.edits_applied, 2);
    assert_eq!(result.clarification, None);
    assert_eq!(result.revision.as_deref(), Some("AQID"));
}

#[cfg(feature = "ai_tools")]
#[tokio::test]
async fn spreadsheet_statuses_keep_their_meaning() {
    use crate::domain::spreadsheet::{SpreadsheetError, SpreadsheetRequest};
    use wiremock::{Mock, MockServer, ResponseTemplate, matchers};

    let worker = MockServer::start().await;
    for (prefix, status, error) in [
        (
            "/conflict",
            409,
            "The spreadsheet changed since it was read.",
        ),
        ("/invalid", 400, "Unknown sheet Forecast."),
        (
            "/unavailable",
            502,
            "The spreadsheet sync service is unavailable. Please retry.",
        ),
    ] {
        Mock::given(matchers::method("POST"))
            .and(matchers::path(format!("{prefix}/spreadsheet")))
            .respond_with(
                ResponseTemplate::new(status).set_body_json(serde_json::json!({ "error": error })),
            )
            .mount(&worker)
            .await;
    }
    let request = SpreadsheetRequest::Edit {
        expected_revision: "seen".into(),
        operations: vec![],
    };
    let token = "token".to_owned().into();

    let conflict = ReqwestEditingWorkerClient::from_url(format!("{}/conflict", worker.uri()))
        .spreadsheet("document", &token, &request)
        .await
        .unwrap_err();
    let invalid = ReqwestEditingWorkerClient::from_url(format!("{}/invalid", worker.uri()))
        .spreadsheet("document", &token, &request)
        .await
        .unwrap_err();
    let unavailable = ReqwestEditingWorkerClient::from_url(format!("{}/unavailable", worker.uri()))
        .spreadsheet("document", &token, &request)
        .await
        .unwrap_err();

    assert!(matches!(
        &conflict,
        SpreadsheetError::RevisionConflict(message)
            if message == "The spreadsheet changed since it was read."
    ));
    assert!(matches!(
        &invalid,
        SpreadsheetError::Invalid(message) if message == "Unknown sheet Forecast."
    ));
    assert!(matches!(unavailable, SpreadsheetError::Failed(_)));
}

#[cfg(feature = "ai_tools")]
#[tokio::test]
async fn spreadsheet_instructions_carry_usage_with_every_outcome() {
    use crate::domain::spreadsheet::SpreadsheetWriterOutcome;
    use wiremock::{Mock, MockServer, ResponseTemplate, matchers};

    let worker = MockServer::start().await;
    Mock::given(matchers::method("POST"))
        .and(matchers::path("/spreadsheet/instructions"))
        .and(matchers::body_partial_json(serde_json::json!({
            "documentId": "document",
            "instructions": "Total the Revenue sheet.",
        })))
        .respond_with(ResponseTemplate::new(200).set_body_json(serde_json::json!({
            "outcome": "refused",
            "reason": "There is no Revenue sheet.",
            "usage": [{"model": "claude-sonnet-5-5", "inputTokens": 400, "outputTokens": 30}],
        })))
        .mount(&worker)
        .await;

    let result = ReqwestEditingWorkerClient::from_url(worker.uri())
        .spreadsheet_instructions(
            "document",
            &"token".to_owned().into(),
            "Total the Revenue sheet.",
        )
        .await
        .unwrap();

    assert!(matches!(
        result.outcome,
        SpreadsheetWriterOutcome::Refused { reason } if reason == "There is no Revenue sheet."
    ));
    assert_eq!(result.usage.len(), 1);
    assert_eq!(result.usage[0].model, "claude-sonnet-5-5");
    assert_eq!(result.usage[0].input_tokens, 400);
    assert_eq!(result.usage[0].output_tokens, 30);
}
