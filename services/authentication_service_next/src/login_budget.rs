//! Bounded process-wide admission for the isolated test login endpoint.
use std::{
    collections::VecDeque,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

const STARTS_PER_WINDOW: usize = 120;
const WINDOW: Duration = Duration::from_secs(60);
const MAX_IN_FLIGHT: u8 = 8;

#[derive(Clone)]
pub(crate) struct LoginBudget {
    state: Arc<Mutex<State>>,
}

struct State {
    starts: VecDeque<Instant>,
    in_flight: u8,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) enum AdmissionError {
    Limited { retry_after_seconds: u64 },
    Busy,
    Unavailable,
}

/// Holds concurrency admission through the entire login-start future.
pub(crate) struct LoginPermit {
    state: Arc<Mutex<State>>,
}

impl LoginBudget {
    pub(crate) fn new() -> Self {
        Self {
            state: Arc::new(Mutex::new(State {
                starts: VecDeque::with_capacity(STARTS_PER_WINDOW),
                in_flight: 0,
            })),
        }
    }

    pub(crate) fn try_start(&self) -> Result<LoginPermit, AdmissionError> {
        self.try_start_with_clock(Instant::now)
    }

    #[cfg(test)]
    fn try_start_at(&self, now: Instant) -> Result<LoginPermit, AdmissionError> {
        self.try_start_with_clock(|| now)
    }

    fn try_start_with_clock(
        &self,
        clock: impl FnOnce() -> Instant,
    ) -> Result<LoginPermit, AdmissionError> {
        let mut state = self.state.lock().map_err(|_| AdmissionError::Unavailable)?;
        // Read time after acquiring the same lock that orders the FIFO. Reading
        // it before waiting here could enqueue an older timestamp after a newer one.
        let now = clock();
        while state
            .starts
            .front()
            .is_some_and(|start| now.saturating_duration_since(*start) >= WINDOW)
        {
            state.starts.pop_front();
        }
        if state.starts.len() >= STARTS_PER_WINDOW {
            let start = state.starts.front().ok_or(AdmissionError::Unavailable)?;
            let remaining = WINDOW.saturating_sub(now.saturating_duration_since(*start));
            // Retry-After is a whole number of seconds, rounded up so a client
            // does not retry inside the same still-full sliding window.
            let retry_after_seconds = remaining
                .as_secs()
                .saturating_add(u64::from(remaining.subsec_nanos() > 0))
                .max(1);
            return Err(AdmissionError::Limited {
                retry_after_seconds,
            });
        }
        if state.in_flight >= MAX_IN_FLIGHT {
            return Err(AdmissionError::Busy);
        }
        state.starts.push_back(now);
        state.in_flight += 1;
        Ok(LoginPermit {
            state: Arc::clone(&self.state),
        })
    }
}

impl Drop for LoginPermit {
    fn drop(&mut self) {
        if let Ok(mut state) = self.state.lock() {
            state.in_flight = state.in_flight.saturating_sub(1);
        }
    }
}

#[cfg(test)]
mod test;
