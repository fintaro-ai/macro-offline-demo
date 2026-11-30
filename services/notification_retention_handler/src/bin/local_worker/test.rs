use super::*;
use std::sync::atomic::{AtomicUsize, Ordering};
use tokio::sync::oneshot;

#[tokio::test(start_paused = true)]
async fn health_requires_a_recent_successful_round() {
    let (progress, health) = watch::channel(None);
    assert_eq!(
        health_status(State(health.clone())).await,
        StatusCode::SERVICE_UNAVAILABLE
    );

    progress.send_replace(Some(Instant::now()));
    assert_eq!(health_status(State(health.clone())).await, StatusCode::OK);

    tokio::time::advance(CADENCE + ROUND_TIMEOUT + Duration::from_secs(1)).await;
    assert_eq!(
        health_status(State(health)).await,
        StatusCode::SERVICE_UNAVAILABLE
    );
}

#[tokio::test(start_paused = true)]
async fn failed_round_marks_worker_unready_and_is_retried() {
    let (progress, mut health) = watch::channel(None);
    let (stop, shutdown) = oneshot::channel::<()>();
    let worker = tokio::spawn(async move {
        let attempts = AtomicUsize::new(0);
        run_loop(
            || {
                let attempt = attempts.fetch_add(1, Ordering::Relaxed) + 1;
                async move {
                    if attempt == 2 {
                        rootcause::bail!("database unavailable");
                    }
                    Ok(())
                }
            },
            progress,
            async {
                shutdown.await.expect("worker shutdown signal");
            },
        )
        .await;
        attempts.into_inner()
    });

    health.changed().await.expect("first round ran");
    assert!(health.borrow_and_update().is_some());

    tokio::time::advance(CADENCE).await;
    health.changed().await.expect("second round ran");
    assert!(health.borrow_and_update().is_none());

    tokio::time::advance(CADENCE).await;
    health.changed().await.expect("third round ran");
    assert!(health.borrow_and_update().is_some());

    stop.send(()).expect("send worker shutdown signal");
    assert_eq!(worker.await.expect("worker stopped"), 3);
}
