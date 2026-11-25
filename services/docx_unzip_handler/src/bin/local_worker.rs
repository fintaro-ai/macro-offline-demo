#![recursion_limit = "256"]

use docx_unzip_handler::{context::Context, inbound::local_sqs::run_local_sqs_worker};
use lambda_runtime::tracing;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    macro_entrypoint::MacroEntrypoint::default().init();
    tracing::trace!("initiating local docx unzip worker");

    let context = Context::from_env().await?;
    run_local_sqs_worker(context).await
}
