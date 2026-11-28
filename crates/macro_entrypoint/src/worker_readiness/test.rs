use super::*;

#[test]
fn a_stale_marker_is_cleared_and_readiness_recovers_after_failed_polls() -> io::Result<()> {
    let marker = std::env::temp_dir().join(format!("macro-worker-ready-{}", std::process::id()));
    fs::write(&marker, "")?;

    let mut readiness = WorkerReadiness::new(&marker, 2)?;
    assert!(!marker.exists());
    readiness.record(false)?;
    assert!(!marker.exists());

    readiness.record(true)?;
    assert!(marker.is_file());
    readiness.record(false)?;
    assert!(marker.is_file());
    readiness.record(false)?;
    assert!(!marker.exists());

    readiness.record(true)?;
    assert!(marker.is_file());
    drop(readiness);
    assert!(!marker.exists());
    Ok(())
}

#[test]
fn one_success_resets_the_consecutive_failure_count() -> io::Result<()> {
    let marker = std::env::temp_dir().join(format!("macro-worker-reset-{}", std::process::id()));
    let mut readiness = WorkerReadiness::new(&marker, 2)?;

    readiness.record(false)?;
    readiness.record(true)?;
    readiness.record(false)?;
    assert!(marker.exists());
    Ok(())
}
