use serde_json::json;
use wiremock::{
    Mock, MockServer, ResponseTemplate,
    matchers::{body_json, header, method, path},
};

use super::*;

fn record(event_name: &str, key: &str) -> serde_json::Value {
    json!({
        "eventName": event_name,
        "eventTime": "2026-01-01T12:00:00Z",
        "userIdentity": {"principalId": "test"},
        "requestParameters": {},
        "s3": {
            "bucket": {"name": "doc-storage"},
            "object": {"key": key}
        }
    })
}

#[tokio::test]
async fn relays_the_file_type_and_version_to_the_document_service() -> anyhow::Result<()> {
    let server = MockServer::start().await;
    let client = DocumentStorageServiceClient::new("test-key".into(), server.uri());
    let queue_url = format!("{}/000000000000/search-upload-queue", server.uri());
    let config = macro_aws_config::local_aws_config(&server.uri()).await;
    let queue = SQSWorker::new(aws_sdk_sqs::Client::new(&config), queue_url.clone(), 1, 20);

    Mock::given(method("GET"))
        .and(path("/internal/documents/uploaded-doc/basic"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "documentId": "uploaded-doc",
            "documentName": "Upload",
            "owner": "macro|user@example.com",
            "fileType": "pdf"
        })))
        .expect(1)
        .mount(&server)
        .await;

    Mock::given(method("POST"))
        .and(path("/internal/documents/uploaded-doc/content-uploaded"))
        .and(header("x-document-storage-service-auth-key", "test-key"))
        .and(body_json(json!({
            "file_type": "pdf",
            "document_version_id": "42"
        })))
        .respond_with(ResponseTemplate::new(204))
        .expect(1)
        .mount(&server)
        .await;

    Mock::given(method("POST"))
        .and(header("x-amz-target", "AmazonSQS.DeleteMessage"))
        .and(body_json(json!({
            "QueueUrl": queue_url,
            "ReceiptHandle": "receipt"
        })))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({})))
        .expect(1)
        .mount(&server)
        .await;

    let body = json!({"Records": [
        record("ObjectCreated:Put", "macro%7Cuser%40example.com%2Fuploaded-doc%2F42")
    ]});
    let message = Message::builder()
        .body(body.to_string())
        .receipt_handle("receipt")
        .build();
    process_message(&client, &queue, &message).await?;
    server.verify().await;
    Ok(())
}

#[tokio::test]
async fn skips_non_document_and_intermediate_keys_and_object_removals() -> anyhow::Result<()> {
    let server = MockServer::start().await;
    let client = DocumentStorageServiceClient::new("test-key".into(), server.uri());

    let body = json!({"Records": [
        record("ObjectCreated:Put", "invalid-key"),
        record("ObjectCreated:Put", "temp_files/doc.docx"),
        record("ObjectCreated:Put", "sync_service_snapshot/doc"),
        record("ObjectCreated:Put", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"),
        record("s3:ObjectCreated:Copy", "owner/doc/upgraded.docx"),
        record("ObjectRemoved:Delete", "owner/doc/42")
    ]});
    handle_body(&client, &body.to_string()).await?;

    assert!(
        server
            .received_requests()
            .await
            .context("requests are recorded")?
            .is_empty()
    );
    Ok(())
}

#[tokio::test]
async fn failed_relay_and_malformed_notification_fail_processing() -> anyhow::Result<()> {
    let server = MockServer::start().await;
    let client = DocumentStorageServiceClient::new("test-key".into(), server.uri());
    let queue_url = format!("{}/000000000000/search-upload-queue", server.uri());
    let config = macro_aws_config::local_aws_config(&server.uri()).await;
    let queue = SQSWorker::new(aws_sdk_sqs::Client::new(&config), queue_url, 1, 20);

    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(500))
        .expect(0)
        .mount(&server)
        .await;

    Mock::given(method("GET"))
        .and(path("/internal/documents/uploaded-doc/basic"))
        .respond_with(ResponseTemplate::new(503))
        .expect(1)
        .mount(&server)
        .await;

    let body = json!({"Records": [record("ObjectCreated:Put", "owner/uploaded-doc/42")]});
    for body in [body.to_string(), "invalid JSON".to_owned()] {
        let message = Message::builder()
            .body(body)
            .receipt_handle("receipt")
            .build();
        assert!(process_message(&client, &queue, &message).await.is_err());
    }

    server.verify().await;
    Ok(())
}
