#![recursion_limit = "256"]

use docx_unzip_handler::{
    context::Context,
    inbound::local_sqs::{DocxDocumentUploadBucket, DocxUnzipQueueUrl, run_local_sqs_worker},
};
use lambda_runtime::tracing;
use macro_entrypoint::WorkerReadiness;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    macro_entrypoint::MacroEntrypoint::default().init();
    tracing::trace!("initiating local docx unzip worker");

    let readiness = WorkerReadiness::new("/tmp/docx-unzip-ready", 2)?;
    let queue_url = DocxUnzipQueueUrl::new()?;
    let upload_bucket = DocxDocumentUploadBucket::new()?;
    anyhow::ensure!(
        !queue_url.as_ref().trim().is_empty(),
        "DOCX_UNZIP_QUEUE_URL must not be empty"
    );
    anyhow::ensure!(
        !upload_bucket.as_ref().trim().is_empty(),
        "DOCX_DOCUMENT_UPLOAD_BUCKET must not be empty"
    );
    let context = Context::from_env().await?;
    run_local_sqs_worker(context, queue_url, upload_bucket, readiness).await
}
