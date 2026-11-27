use macro_entrypoint::MacroEntrypoint;
use search_upload_handler::{document_client_from_env, run_local_sqs_worker};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    MacroEntrypoint::default().init();
    run_local_sqs_worker(document_client_from_env()?).await
}
