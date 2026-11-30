use macro_entrypoint::{MacroEntrypoint, WorkerReadiness};
use search_upload_handler::{document_client_from_env, run_local_sqs_worker};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    MacroEntrypoint::default().init();
    let readiness = WorkerReadiness::new("/tmp/search-upload-ready", 2)?;
    run_local_sqs_worker(document_client_from_env()?, readiness).await
}
