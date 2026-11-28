//! Scheduled notification retention composition root. Invocation is internal;
//! the notification domain owns the policy and all deletion orchestration.

mod handler;

use std::{sync::Arc, time::Duration};

use lambda_runtime::{Error, run, service_fn};
use macro_entrypoint::MacroEntrypoint;
use notification_retention_handler::connect;

#[tokio::main]
async fn main() -> Result<(), Error> {
    let telemetry = Arc::new(MacroEntrypoint::default().init());
    let service = Arc::new(connect("notification_retention_handler").await?);
    run(service_fn(move |event| {
        let service = Arc::clone(&service);
        let telemetry = Arc::clone(&telemetry);
        async move {
            // `handle` must finish (closing its root span) before flushing.
            // A telemetry outage must not turn a committed cleanup into a retry.
            let result = handler::handle(&service, event).await;
            match tokio::time::timeout(Duration::from_secs(5), telemetry.force_flush()).await {
                Ok(Ok(())) => {}
                Ok(Err(error)) => tracing::error!(error = ?error, "notification retention telemetry flush failed"),
                Err(error) => tracing::error!(error = ?error, "notification retention telemetry flush timed out"),
            }
            result
        }
    }))
    .await
}
