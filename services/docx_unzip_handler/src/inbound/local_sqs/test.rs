use super::{Settlement, handle_body};

const UPLOAD_KEY: &str = "macro%7Cuser%40example.com/doc-1/42.docx";

/// A record as the self-host S3 event bridge forwards it.
fn record(event_name: &str, key: &str) -> serde_json::Value {
    serde_json::json!({
        "eventVersion": "2.2",
        "eventSource": "aws:s3",
        "awsRegion": "us-east-1",
        "eventTime": "2026-11-22T00:00:00Z",
        "eventName": event_name,
        "userIdentity": { "principalId": "synthetic-user" },
        "requestParameters": { "sourceIPAddress": "127.0.0.1" },
        "responseElements": { "x-amz-request-id": "request", "x-amz-id-2": "id" },
        "s3": {
            "s3SchemaVersion": "1.0",
            "configurationId": "webhook-global",
            "bucket": {
                "name": "docx-upload",
                "ownerIdentity": { "principalId": "synthetic-owner" },
                "arn": "arn:aws:s3:::docx-upload"
            },
            "object": { "key": key, "size": 26, "eTag": "etag", "sequencer": "1" }
        }
    })
}

fn body(records: &[serde_json::Value]) -> String {
    serde_json::json!({ "Records": records }).to_string()
}

#[tokio::test]
async fn a_processed_upload_is_deleted_from_the_queue() {
    let mut processed = Vec::new();

    let settlement = handle_body(
        &body(&[record("ObjectCreated:Put", UPLOAD_KEY)]),
        async |bucket, key| {
            processed.push((bucket, key));
            Ok(())
        },
    )
    .await;

    assert_eq!(settlement, Settlement::Delete);
    assert_eq!(
        processed,
        [("docx-upload".to_string(), UPLOAD_KEY.to_string())]
    );
}

#[tokio::test]
async fn a_failed_upload_stays_on_the_queue() {
    let settlement = handle_body(
        &body(&[record("ObjectCreated:Put", UPLOAD_KEY)]),
        async |_, _| anyhow::bail!("storage is down"),
    )
    .await;

    assert_eq!(settlement, Settlement::Retry);
}

#[tokio::test]
async fn one_failed_record_does_not_stop_the_others() {
    let mut attempted = Vec::new();

    let settlement = handle_body(
        &body(&[
            record("ObjectCreated:Put", "broken"),
            record("ObjectCreated:Put", UPLOAD_KEY),
        ]),
        async |_, key| {
            attempted.push(key.clone());
            anyhow::ensure!(key != "broken", "invalid key");
            Ok(())
        },
    )
    .await;

    assert_eq!(settlement, Settlement::Retry);
    assert_eq!(attempted, ["broken", UPLOAD_KEY]);
}

#[tokio::test]
async fn only_created_objects_are_processed() {
    let mut processed = Vec::new();

    let settlement = handle_body(
        &body(&[
            record("ObjectRemoved:Delete", "removed"),
            record("s3:ObjectCreated:CompleteMultipartUpload", UPLOAD_KEY),
        ]),
        async |_, key| {
            processed.push(key);
            Ok(())
        },
    )
    .await;

    assert_eq!(settlement, Settlement::Delete);
    assert_eq!(processed, [UPLOAD_KEY]);
}

#[tokio::test]
async fn an_unreadable_message_is_discarded() {
    let mut calls = 0;

    let settlement = handle_body("not an S3 event", async |_, _| {
        calls += 1;
        Ok(())
    })
    .await;

    assert_eq!(settlement, Settlement::Delete);
    assert_eq!(calls, 0);
}

#[tokio::test(start_paused = true)]
async fn an_upload_that_hangs_returns_to_the_queue_before_it_is_redelivered() {
    // The queue hands a message out again after 120 seconds.
    let settlement = tokio::time::timeout(
        std::time::Duration::from_secs(119),
        handle_body(
            &body(&[record("ObjectCreated:Put", UPLOAD_KEY)]),
            async |_, _| std::future::pending().await,
        ),
    )
    .await;

    assert_eq!(settlement.ok(), Some(Settlement::Retry));
}
