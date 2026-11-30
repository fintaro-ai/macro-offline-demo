use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Instant;

use serde_json::json;
use wiremock::{
    Mock, MockServer, ResponseTemplate,
    matchers::{body_json, header, method, path},
};

use super::*;

/// A sorted bucket listing that counts its requests.
struct FakeSource {
    objects: Vec<ListedObject>,
    requests: AtomicUsize,
}

impl FakeSource {
    fn new(keys: &[&str]) -> Self {
        let mut objects: Vec<_> = keys
            .iter()
            .map(|key| ListedObject {
                key: (*key).to_owned(),
                size: Some(7),
            })
            .collect();
        objects.sort_by(|a, b| a.key.cmp(&b.key));
        Self {
            objects,
            requests: AtomicUsize::new(0),
        }
    }
}

impl ObjectSource for FakeSource {
    async fn list_page(&self, after: Option<&str>, max_keys: i32) -> anyhow::Result<Page> {
        self.requests.fetch_add(1, Ordering::SeqCst);
        let rest: Vec<_> = self
            .objects
            .iter()
            .filter(|object| after.is_none_or(|after| object.key.as_str() > after))
            .cloned()
            .collect();
        let take = max_keys as usize;
        Ok(Page {
            exhausted: rest.len() <= take,
            objects: rest.into_iter().take(take).collect(),
        })
    }
}

fn options(execute: bool) -> BackfillOptions {
    BackfillOptions {
        execute,
        limit: None,
        after: None,
        per_second: NonZeroU32::new(1000).unwrap(),
        max_consecutive_failures: NonZeroU32::new(5).unwrap(),
        page_size: 100,
    }
}

fn client(server: &MockServer) -> DocumentStorageServiceClient {
    DocumentStorageServiceClient::new("test-key".into(), server.uri())
}

async fn mount_lookup(server: &MockServer, id: &str, file_type: &str, expected: u64) {
    Mock::given(method("GET"))
        .and(path(format!("/internal/documents/{id}/basic")))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "documentId": id,
            "documentName": "Name",
            "owner": "macro|user@example.com",
            "fileType": file_type
        })))
        .expect(expected)
        .mount(server)
        .await;
}

async fn mount_publish(
    server: &MockServer,
    id: &str,
    file_type: &str,
    version: &str,
    expected: u64,
) {
    Mock::given(method("POST"))
        .and(path(format!("/internal/documents/{id}/content-uploaded")))
        .and(header("x-document-storage-service-auth-key", "test-key"))
        .and(body_json(json!({
            "file_type": file_type,
            "document_version_id": version
        })))
        .respond_with(ResponseTemplate::new(204))
        .expect(expected)
        .mount(server)
        .await;
}

#[tokio::test]
async fn a_dry_run_looks_documents_up_and_sends_nothing() {
    let server = MockServer::start().await;
    mount_lookup(&server, "doc-a", "pdf", 1).await;
    mount_lookup(&server, "doc-b", "txt", 1).await;
    mount_lookup(&server, "doc-c", "docx", 1).await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(204))
        .expect(0)
        .mount(&server)
        .await;
    let source = FakeSource::new(&["o/doc-a/1", "o/doc-b/1", "o/doc-c/1"]);

    let report = run_backfill(&source, &client(&server), &options(false)).await;

    assert_eq!(report.documents, 3);
    assert_eq!(report.relayed, 2);
    assert_eq!(report.skipped, 1);
    assert_eq!(report.stop, StopReason::Exhausted);
    server.verify().await;
}

#[tokio::test]
async fn execute_relays_the_newest_pdf_and_txt_version_as_a_copy() {
    let server = MockServer::start().await;
    mount_lookup(&server, "doc-a", "pdf", 1).await;
    mount_lookup(&server, "doc-b", "txt", 1).await;
    mount_lookup(&server, "doc-c", "docx", 1).await;
    // "10" sorts before "9" as a key, but is the newest version. A copy
    // carries no original mime type or size, so nothing stored is overwritten.
    mount_publish(&server, "doc-a", "pdf", "10", 1).await;
    mount_publish(&server, "doc-b", "txt", "3", 1).await;
    Mock::given(method("POST"))
        .and(path("/internal/documents/doc-c/content-uploaded"))
        .respond_with(ResponseTemplate::new(204))
        .expect(0)
        .mount(&server)
        .await;
    let source = FakeSource::new(&["o/doc-a/9", "o/doc-a/10", "o/doc-b/3", "o/doc-c/1"]);

    let report = run_backfill(&source, &client(&server), &options(true)).await;

    assert_eq!(
        (report.documents, report.relayed, report.skipped),
        (3, 2, 1)
    );
    server.verify().await;
}

#[tokio::test]
async fn keys_that_are_not_document_versions_are_not_looked_up() {
    let server = MockServer::start().await;
    mount_lookup(&server, "doc-a", "pdf", 1).await;
    mount_publish(&server, "doc-a", "pdf", "1", 1).await;
    Mock::given(method("GET"))
        .and(path("/internal/documents/gone/basic"))
        .respond_with(ResponseTemplate::new(404))
        .expect(1)
        .mount(&server)
        .await;
    let source = FakeSource::new(&[
        "temp_files/tmp.docx",
        "sync_service_snapshot/snap",
        "not-a-key",
        "o/doc-a/1",
        "o/doc-a/converted.pdf",
        "o/gone/2",
        "o/only-converted/converted.pdf",
    ]);

    let report = run_backfill(&source, &client(&server), &options(true)).await;

    assert_eq!(
        (
            report.documents,
            report.relayed,
            report.not_found,
            report.failed
        ),
        (2, 1, 1, 0)
    );
    assert_eq!(report.other_keys, 4);
    server.verify().await;
}

#[tokio::test]
async fn a_limited_run_resumes_after_the_printed_key_across_pages() {
    let server = MockServer::start().await;
    let ids = ["doc-1", "doc-2", "doc-3", "doc-4", "doc-5"];
    for id in ids {
        mount_lookup(&server, id, "pdf", 1).await;
        mount_publish(&server, id, "pdf", "1", 1).await;
    }
    let keys: Vec<String> = ids
        .iter()
        .flat_map(|id| [format!("o/{id}/1"), format!("o/{id}/converted.pdf")])
        .collect();
    let source = FakeSource::new(&keys.iter().map(String::as_str).collect::<Vec<_>>());
    // Pages of three keys end inside a document's keys.
    let mut first = options(true);
    first.page_size = 3;
    first.limit = Some(2);

    let report = run_backfill(&source, &client(&server), &first).await;

    assert_eq!((report.documents, report.stop), (2, StopReason::Limit));
    assert_eq!(
        report.resume_after.as_deref(),
        Some("o/doc-2/converted.pdf")
    );

    let mut second = options(true);
    second.page_size = 3;
    second.after = report.resume_after;
    let report = run_backfill(&source, &client(&server), &second).await;

    assert_eq!((report.documents, report.relayed), (3, 3));
    assert_eq!(report.stop, StopReason::Exhausted);
    // Each document was relayed exactly once over both runs.
    server.verify().await;
}

#[tokio::test]
async fn failures_are_counted_and_the_run_goes_on() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/internal/documents/doc-1/basic"))
        .respond_with(ResponseTemplate::new(503))
        .mount(&server)
        .await;
    mount_lookup(&server, "doc-2", "pdf", 1).await;
    mount_publish(&server, "doc-2", "pdf", "1", 1).await;
    let source = FakeSource::new(&["o/doc-1/1", "o/doc-2/1"]);

    let report = run_backfill(&source, &client(&server), &options(true)).await;

    assert_eq!((report.failed, report.relayed), (1, 1));
    assert_eq!(report.last_failed_id.as_deref(), Some("doc-1"));
    assert_eq!(report.stop, StopReason::Exhausted);
    server.verify().await;
}

#[tokio::test]
async fn consecutive_failures_stop_the_run_with_the_last_id_and_a_resume_key() {
    let server = MockServer::start().await;
    mount_lookup(&server, "doc-1", "pdf", 1).await;
    mount_publish(&server, "doc-1", "pdf", "1", 1).await;
    for id in ["doc-2", "doc-3"] {
        Mock::given(method("GET"))
            .and(path(format!("/internal/documents/{id}/basic")))
            .respond_with(ResponseTemplate::new(503))
            .expect(1)
            .mount(&server)
            .await;
    }
    // The run never reaches this document.
    Mock::given(method("GET"))
        .and(path("/internal/documents/doc-4/basic"))
        .respond_with(ResponseTemplate::new(200))
        .expect(0)
        .mount(&server)
        .await;
    let source = FakeSource::new(&["o/doc-1/1", "o/doc-2/1", "o/doc-3/1", "o/doc-4/1"]);
    let mut options = options(true);
    options.max_consecutive_failures = NonZeroU32::new(2).unwrap();

    let report = run_backfill(&source, &client(&server), &options).await;

    assert_eq!((report.failed, report.stop), (2, StopReason::Failures));
    assert_eq!(report.last_failed_id.as_deref(), Some("doc-3"));
    // Resuming retries the failed documents.
    assert_eq!(report.resume_after.as_deref(), Some("o/doc-1/1"));
    server.verify().await;
}

#[tokio::test]
async fn a_failed_listing_stops_the_run() {
    struct Broken;
    impl ObjectSource for Broken {
        async fn list_page(&self, _: Option<&str>, _: i32) -> anyhow::Result<Page> {
            anyhow::bail!("listing is down")
        }
    }
    let server = MockServer::start().await;

    let report = run_backfill(&Broken, &client(&server), &options(true)).await;

    assert_eq!(report.stop, StopReason::ListingFailed);
    assert_eq!(report.documents, 0);
}

#[tokio::test]
async fn relays_are_spaced_by_the_rate() {
    let server = MockServer::start().await;
    for id in ["doc-1", "doc-2", "doc-3", "doc-4"] {
        mount_lookup(&server, id, "pdf", 1).await;
    }
    let source = FakeSource::new(&["o/doc-1/1", "o/doc-2/1", "o/doc-3/1", "o/doc-4/1"]);
    let mut options = options(false);
    options.per_second = NonZeroU32::new(20).unwrap();

    let started = Instant::now();
    let report = run_backfill(&source, &client(&server), &options).await;

    assert_eq!(report.documents, 4);
    // The first document goes at once, then one every 50 ms.
    assert!(started.elapsed() >= Duration::from_millis(150));
}

#[tokio::test]
async fn a_trashed_document_is_skipped_and_nothing_is_sent() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/internal/documents/doc-a/basic"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "documentId": "doc-a",
            "documentName": "Name",
            "owner": "macro|user@example.com",
            "fileType": "pdf",
            "deletedAt": "2026-01-01T12:00:00Z"
        })))
        .expect(1)
        .mount(&server)
        .await;
    Mock::given(method("POST"))
        .respond_with(ResponseTemplate::new(204))
        .expect(0)
        .mount(&server)
        .await;
    let source = FakeSource::new(&["o/doc-a/1"]);

    let report = run_backfill(&source, &client(&server), &options(true)).await;

    assert_eq!(
        (report.documents, report.relayed, report.skipped),
        (1, 0, 1)
    );
    server.verify().await;
}

#[tokio::test]
async fn a_limit_of_zero_looks_at_no_document() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .respond_with(ResponseTemplate::new(200))
        .expect(0)
        .mount(&server)
        .await;
    let source = FakeSource::new(&["o/doc-a/1", "o/doc-b/1"]);
    let mut options = options(true);
    options.limit = Some(0);

    let report = run_backfill(&source, &client(&server), &options).await;

    assert_eq!((report.documents, report.stop), (0, StopReason::Limit));
    server.verify().await;
}
