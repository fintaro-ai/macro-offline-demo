#![recursion_limit = "256"]

use email_scheduled_handler::{
    context::Context,
    worker::{run_loop, scan_interval_from_env, shutdown_signal},
};
use macro_entrypoint::WorkerReadiness;

/// Self-hosted replacement for the EventBridge minute trigger: runs the same
/// `ScheduledRecovery::scan()` as the Lambda on a fixed interval.
#[tokio::main]
async fn main() -> anyhow::Result<()> {
    macro_entrypoint::MacroEntrypoint::default().init();

    let mut readiness = WorkerReadiness::new("/tmp/email-scheduled-ready", 1)?;
    let interval = scan_interval_from_env()?;
    let ctx = Context::from_env().await?;
    tracing::info!(
        interval_secs = interval.as_secs(),
        "starting scheduled email worker"
    );

    run_loop(
        &ctx,
        interval,
        |success| readiness.record(success),
        shutdown_signal(),
    )
    .await
}
