use super::*;
use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

struct Counting {
    calls: Arc<AtomicUsize>,
    fail_first: usize,
}

impl Scan for Counting {
    async fn scan(&self) -> anyhow::Result<()> {
        let n = self.calls.fetch_add(1, Ordering::SeqCst) + 1;
        anyhow::ensure!(n > self.fail_first, "scan {n} failed");
        Ok(())
    }
}

async fn run_for(scanner: &Counting, interval: Duration, run: Duration) {
    run_loop(scanner, interval, tokio::time::sleep(run)).await;
}

#[tokio::test(start_paused = true)]
async fn each_tick_runs_one_scan() {
    let calls = Arc::new(AtomicUsize::new(0));
    let scanner = Counting {
        calls: calls.clone(),
        fail_first: 0,
    };

    // Ticks at 0 s, 60 s and 120 s.
    run_for(&scanner, Duration::from_secs(60), Duration::from_secs(150)).await;

    assert_eq!(calls.load(Ordering::SeqCst), 3);
}

#[tokio::test(start_paused = true)]
async fn failed_scan_does_not_stop_the_loop() {
    let calls = Arc::new(AtomicUsize::new(0));
    let scanner = Counting {
        calls: calls.clone(),
        fail_first: 2,
    };

    run_for(&scanner, Duration::from_secs(60), Duration::from_secs(270)).await;

    // The first two rounds fail, later rounds still run.
    assert_eq!(calls.load(Ordering::SeqCst), 5);
}

#[tokio::test(start_paused = true)]
async fn shutdown_before_first_tick_runs_no_scan() {
    let calls = Arc::new(AtomicUsize::new(0));
    let scanner = Counting {
        calls: calls.clone(),
        fail_first: 0,
    };

    run_loop(&scanner, Duration::from_secs(60), std::future::ready(())).await;

    assert_eq!(calls.load(Ordering::SeqCst), 0);
}

#[test]
fn interval_parsing() {
    assert_eq!(parse_interval(" 30 ").unwrap(), Duration::from_secs(30));
    assert!(parse_interval("0").is_err());
    assert!(parse_interval("soon").is_err());
}
