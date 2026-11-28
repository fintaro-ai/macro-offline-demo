//! Readiness markers for standalone workers observed by an exec probe.

use std::{
    fs, io,
    path::{Path, PathBuf},
    time::Duration,
};

/// Bounds a 20-second SQS long poll, including retries and connection setup.
pub const SQS_POLL_TIMEOUT: Duration = Duration::from_secs(24);

/// A worker becomes ready after a successful poll and unready after repeated failures.
pub struct WorkerReadiness {
    marker: PathBuf,
    consecutive_failures: u8,
    failure_limit: u8,
}

impl WorkerReadiness {
    /// Clear any marker left by a previous process and start unready.
    pub fn new(marker: impl AsRef<Path>, failure_limit: u8) -> io::Result<Self> {
        let readiness = Self {
            marker: marker.as_ref().to_owned(),
            consecutive_failures: 0,
            failure_limit,
        };
        readiness.clear()?;
        Ok(readiness)
    }

    /// Refresh the marker after a successful poll or remove it after the failure limit.
    pub fn record(&mut self, succeeded: bool) -> io::Result<()> {
        if succeeded {
            self.consecutive_failures = 0;
            return fs::write(&self.marker, "");
        }

        self.consecutive_failures = self.consecutive_failures.saturating_add(1);
        if self.consecutive_failures >= self.failure_limit {
            self.clear()?;
        }
        Ok(())
    }

    fn clear(&self) -> io::Result<()> {
        match fs::remove_file(&self.marker) {
            Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(()),
            result => result,
        }
    }
}

impl Drop for WorkerReadiness {
    fn drop(&mut self) {
        if let Err(error) = self.clear() {
            eprintln!("could not remove worker readiness marker: {error}");
        }
    }
}

#[cfg(test)]
mod test;
