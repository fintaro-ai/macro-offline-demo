use std::io::Write;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use super::*;

#[derive(Clone, Default)]
struct LogWriter(Arc<Mutex<Vec<u8>>>);

impl Write for LogWriter {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(buf);
        Ok(buf.len())
    }

    fn flush(&mut self) -> std::io::Result<()> {
        Ok(())
    }
}

/// What `run` logged at warn level and above.
fn warnings_logged(run: impl FnOnce()) -> String {
    let writer = LogWriter::default();
    let output = writer.clone();
    let subscriber = tracing_subscriber::fmt()
        .with_writer(move || output.clone())
        .with_ansi(false)
        .without_time()
        .with_max_level(tracing::Level::WARN)
        .finish();
    tracing::subscriber::with_default(subscriber, run);

    String::from_utf8(writer.0.lock().unwrap().clone()).unwrap()
}

fn judge() -> AgentDuplicateJudge {
    AgentDuplicateJudge::new(Arc::new(ai_usage::NoOpUsageRecorder))
}

#[test]
fn only_the_first_failure_of_a_burst_starts_one() {
    let bursts = FailureBursts::default();
    let start = Instant::now();

    assert!(bursts.starts_burst(start));
    assert!(!bursts.starts_burst(start + Duration::from_secs(1)));
    assert!(!bursts.starts_burst(start + Duration::from_secs(50)));
    // Each failure extends the burst, so a steady trickle stays one burst.
    assert!(!bursts.starts_burst(start + Duration::from_secs(100)));
    assert!(bursts.starts_burst(start + Duration::from_secs(200)));
}

#[test]
fn a_failed_judgement_is_not_a_duplicate_and_warns_once_per_burst() {
    let judge = judge();
    let start = Instant::now();

    let mut results = Vec::new();
    let logged = warnings_logged(|| {
        for second in [0, 1, 2] {
            results.push(judge.failed(
                "the model's provider has no API key",
                "judge request failed; treated as not duplicate",
                start + Duration::from_secs(second),
            ));
        }
    });

    for result in results {
        assert!(!result.is_duplicate);
        assert_eq!(
            result.reason.as_deref(),
            Some("judge request failed; treated as not duplicate")
        );
    }
    assert_eq!(logged.matches("duplicate judge unavailable").count(), 1);
    assert!(logged.contains("WARN"));
    assert!(logged.contains("the model's provider has no API key"));
}

#[test]
fn a_new_burst_warns_again() {
    let judge = judge();
    let start = Instant::now();

    let logged = warnings_logged(|| {
        for second in [0, 1, 300, 301] {
            judge.failed(
                "the model request failed",
                "judge request failed; treated as not duplicate",
                start + Duration::from_secs(second),
            );
        }
    });

    assert_eq!(logged.matches("duplicate judge unavailable").count(), 2);
}

#[test]
fn failure_reasons_carry_neither_keys_nor_task_text() {
    let missing_provider = anyhow::Error::from(AgentError::ProviderNotConfigured(
        "anthropic/claude-haiku-5-5".to_string(),
    ));
    let other = anyhow::anyhow!("401 for key sk-ant-SECRET while judging: buy milk");

    assert_eq!(
        failure_reason(&missing_provider),
        "the model's provider has no API key"
    );
    assert_eq!(failure_reason(&other), "the model request failed");
}
