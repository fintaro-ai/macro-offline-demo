# search_upload_handler

## Start here

- `src/handler.rs` relays document uploads to the document storage service.
- `src/main.rs` receives EventBridge events in Lambda.
- `src/bin/local_worker.rs` receives S3 notifications from a local SQS queue
  through `src/local_sqs.rs`.
- `src/backfill.rs` and `src/bin/backfill.rs` re-send the event for existing
  pdf and txt documents; see [Nachindexieren](#nachindexieren).

## Checks

- `cargo test -p search_upload_handler`
- Build the worker image from the repository root with
  `docker build -f docker/Dockerfile --build-arg SERVICE_NAME=search_upload_local_worker .`

## Gotchas

- The readiness probe reads `/tmp/search-upload-ready`.
- Set `LOCAL_AWS_URL` and `SEARCH_UPLOAD_QUEUE_URL` for the worker. Both
  binaries accept `DOCUMENT_STORAGE_SERVICE_AUTH_KEY` and resolve the service
  URL through `DocumentStorageServiceUrl`.
- Use a visibility timeout of at least 120 seconds and a dead-letter queue.
  The worker gives each message 100 seconds, including deletion, and leaves
  failed messages for redelivery.
- The worker decodes form-encoded S3 notification keys once. The Lambda
  receives raw EventBridge keys.
- For PDF text extraction, use the amd64 search processor image built with
  `docker/Dockerfile.search_processing_service`, which includes PDFium.

## Nachindexieren

`backfill` sends the worker's content-uploaded event for documents that
already exist. It lists the document bucket (keys `{owner}/{document_id}/{version}`
in key order), keeps the newest version of each document, asks the document
service for the file type and relays only `pdf` and `txt`. Word files are not
part of it. The relay always takes the copy branch of `content_uploaded_request`,
so the event has no `original_mime_type` or `original_size_bytes` and stored
values are never overwritten.

```
cargo run -p search_upload_handler --bin backfill -- \
  [--execute] [--limit N] [--after-id KEY] [--per-second N] \
  [--max-consecutive-failures N] [--page-size N]
```

- Without `--execute` it is a dry run: it looks each document up (read only),
  logs the ids it would relay and sends nothing.
- Environment: `DOCUMENT_STORAGE_BUCKET`, `DOCUMENT_STORAGE_SERVICE_AUTH_KEY`,
  the AWS credentials (or `LOCAL_AWS_URL`) and the usual service URL selection
  (`ENVIRONMENT`) for `DocumentStorageServiceUrl`.
- `--per-second` defaults to 5. `--limit` counts documents, not keys.
- It counts failures per document and goes on; after
  `--max-consecutive-failures` (default 5) in a row it stops with a non-zero
  exit code and prints the last failed document id.
- Documents in the trash are skipped and counted as skipped: the search
  service would remove them from the index.
- `--after-id` takes the printed `resume with --after-id` value, an S3 object
  key. It contains the owner: it goes to stdout only, never into logs or
  tickets. After an abort it points before the failed streak, so those
  documents are tried again. After a run that finished, it jumps over
  documents that failed singly: fetch their ids from the `failed to relay
  document` warnings or `last failed document id` and relay them again
  on purpose.
- Logs hold document ids and counts only. Each listing page is one
  `search_upload.backfill.page` span.
- Every relayed event also reaches every consumer of the content-uploaded
  event, not only search; run small batches first.
