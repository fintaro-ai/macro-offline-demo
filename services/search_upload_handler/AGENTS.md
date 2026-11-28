# search_upload_handler

## Start here

- `src/handler.rs` relays document uploads to the document storage service.
- `src/main.rs` receives EventBridge events in Lambda.
- `src/bin/local_worker.rs` receives S3 notifications from a local SQS queue
  through `src/local_sqs.rs`.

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
