use std::sync::Arc;

use document_upload_finalizer_handler::{AppContext, inbound::local_sqs::run_local_sqs_worker};
use lambda_runtime::tracing;
use macro_entrypoint::WorkerReadiness;

#[tokio::main]
async fn main() -> Result<(), anyhow::Error> {
    macro_entrypoint::MacroEntrypoint::default().init();
    tracing::trace!("initiating local document upload finalizer worker");

    let readiness = WorkerReadiness::new("/tmp/document-upload-finalizer-ready", 2)?;
    let context = Arc::new(AppContext::from_env().await?);
    run_local_sqs_worker(context, readiness).await
}
