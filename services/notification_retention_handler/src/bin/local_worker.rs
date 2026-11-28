//! Hourly notification retention for installations without EventBridge.

use std::{net::SocketAddr, time::Duration};

use axum::{Router, extract::State, http::StatusCode, routing::get};
use macro_entrypoint::{MacroEntrypoint, shutdown_signal};
use notification::domain::retention::RetentionMode;
use notification_retention_handler::connect;
use rootcause::Report;
use tokio::{
    net::TcpListener,
    sync::watch,
    time::{Instant, MissedTickBehavior, interval, timeout},
};
use tracing::Instrument;

const CADENCE: Duration = Duration::from_secs(3600);
const ROUND_TIMEOUT: Duration = Duration::from_secs(110);

#[tokio::main]
async fn main() -> Result<(), Report> {
    let telemetry = MacroEntrypoint::default().init();
    let service = connect("notification_retention_local_worker").await?;
    let listener = TcpListener::bind(SocketAddr::from(([0, 0, 0, 0], 8080))).await?;
    let (progress, health) = watch::channel(None);
    let app = Router::new()
        .route("/health", get(health_status))
        .with_state(health);
    let server = axum::serve(listener, app).into_future();
    let worker = run_loop(
        || async {
            timeout(
                ROUND_TIMEOUT,
                service.run(RetentionMode::Delete, ROUND_TIMEOUT),
            )
            .await??;
            Ok(())
        },
        progress,
        shutdown_signal(),
    );

    let result = tokio::select! {
        result = server => result,
        () = worker => Ok(()),
    };
    telemetry.shutdown();
    result?;
    Ok(())
}

async fn health_status(State(health): State<watch::Receiver<Option<Instant>>>) -> StatusCode {
    if health
        .borrow()
        .is_some_and(|last_success| last_success.elapsed() <= CADENCE + ROUND_TIMEOUT)
    {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    }
}

async fn run_loop<F: Future<Output = Result<(), Report>>>(
    scan: impl Fn() -> F,
    progress: watch::Sender<Option<Instant>>,
    shutdown: impl Future<Output = ()>,
) {
    tokio::pin!(shutdown);
    let mut ticker = interval(CADENCE);
    ticker.set_missed_tick_behavior(MissedTickBehavior::Delay);

    loop {
        tokio::select! {
            biased;
            () = &mut shutdown => break,
            _ = ticker.tick() => {}
        }
        let started_at = Instant::now();
        async {
            match scan().await {
                Ok(()) => {
                    progress.send_replace(Some(started_at));
                }
                Err(error) => {
                    tracing::error!(error = ?error, "notification retention round failed");
                    progress.send_replace(None);
                }
            }
        }
        .instrument(tracing::info_span!("notification.retention.round"))
        .await;
    }
}

#[cfg(test)]
#[path = "local_worker/test.rs"]
mod test;
