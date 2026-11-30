//! Fixed-interval loop that replaces the EventBridge minute trigger on self-hosted stacks.

use crate::context::Context;
use macro_env_var::maybe_env_var;
use std::time::Duration;
use tokio::time::{Instant, MissedTickBehavior};
use tracing::Instrument;

maybe_env_var! {
    /// Seconds between scans. Defaults to 60, the Lambda's EventBridge cadence.
    pub struct ScanIntervalSecs;
}

const DEFAULT_SCAN_INTERVAL: Duration = Duration::from_secs(60);

/// Reads the scan interval from `SCAN_INTERVAL_SECS`; a missing value means 60 s.
pub fn scan_interval_from_env() -> anyhow::Result<Duration> {
    let Some(raw) = ScanIntervalSecs::new() else {
        return Ok(DEFAULT_SCAN_INTERVAL);
    };
    parse_interval(raw.as_ref())
}

fn parse_interval(raw: &str) -> anyhow::Result<Duration> {
    let secs: u64 = raw
        .trim()
        .parse()
        .map_err(|_| anyhow::anyhow!("SCAN_INTERVAL_SECS must be a whole number of seconds"))?;
    anyhow::ensure!(secs > 0, "SCAN_INTERVAL_SECS must be greater than zero");
    Ok(Duration::from_secs(secs))
}

/// One recovery pass.
pub trait Scan: Sync {
    fn scan(&self) -> impl Future<Output = anyhow::Result<()>> + Send;
}

impl Scan for Context {
    async fn scan(&self) -> anyhow::Result<()> {
        let outcome = self.recovery.scan().await?;
        anyhow::ensure!(outcome.failed == 0, "scheduled email enqueues failed");
        if outcome.enqueued == 0 {
            self.check_queue().await?;
        }
        Ok(())
    }
}

/// Runs `scanner` every `interval` until `shutdown` completes.
///
/// A failed round is logged and the next tick tries again; failed queue writes
/// stay due in the database. A round in progress finishes before the loop exits.
pub async fn run_loop(
    scanner: &impl Scan,
    interval: Duration,
    mut record_readiness: impl FnMut(bool) -> std::io::Result<()>,
    shutdown: impl Future<Output = ()>,
) -> anyhow::Result<()> {
    tokio::pin!(shutdown);
    let mut ticker = tokio::time::interval_at(Instant::now(), interval);
    // A slow scan must not trigger a burst of catch-up scans afterwards.
    ticker.set_missed_tick_behavior(MissedTickBehavior::Delay);

    loop {
        tokio::select! {
            biased;
            () = &mut shutdown => break,
            _ = ticker.tick() => {}
        }
        let span = tracing::info_span!("email_scheduled.scan_round");
        let result = scanner.scan().instrument(span).await;
        record_readiness(result.is_ok())?;
        if let Err(error) = result {
            tracing::error!(error = ?error, "scheduled email scan round failed; retrying next tick");
        }
    }
    tracing::info!("scheduled email worker stopped");
    Ok(())
}

/// Completes on SIGTERM or Ctrl-C.
pub async fn shutdown_signal() {
    use tokio::signal::unix::{SignalKind, signal};
    let mut term = match signal(SignalKind::terminate()) {
        Ok(term) => term,
        Err(error) => {
            tracing::error!(error = ?error, "could not install SIGTERM handler");
            return std::future::pending().await;
        }
    };
    tokio::select! {
        _ = term.recv() => {}
        _ = tokio::signal::ctrl_c() => {}
    }
}

#[cfg(test)]
mod test;
