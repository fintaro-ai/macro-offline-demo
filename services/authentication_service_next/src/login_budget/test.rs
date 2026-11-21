use super::*;
use std::{
    future::{Future, pending},
    sync::{
        Barrier,
        atomic::{AtomicUsize, Ordering},
    },
    task::{Context, Poll, Waker},
};

#[test]
fn sliding_window_rejects_until_the_oldest_start_expires() {
    let budget = LoginBudget::new();
    let now = Instant::now();
    for _ in 0..120 {
        drop(budget.try_start_at(now).expect("admitted start"));
    }
    assert!(matches!(
        budget.try_start_at(now),
        Err(AdmissionError::Limited {
            retry_after_seconds: 60
        })
    ));
    assert!(matches!(
        budget.try_start_at(now + Duration::from_millis(59_999)),
        Err(AdmissionError::Limited {
            retry_after_seconds: 1
        })
    ));
    drop(
        budget
            .try_start_at(now + Duration::from_secs(60))
            .expect("expired window"),
    );
    assert_eq!(budget.state.lock().expect("state").starts.len(), 1);
}

#[test]
fn window_is_sliding_rather_than_resetting_at_a_fixed_boundary() {
    let budget = LoginBudget::new();
    let now = Instant::now();
    for _ in 0..60 {
        drop(budget.try_start_at(now).expect("first half"));
    }
    for _ in 0..60 {
        drop(
            budget
                .try_start_at(now + Duration::from_secs(30))
                .expect("second half"),
        );
    }
    for _ in 0..60 {
        drop(
            budget
                .try_start_at(now + Duration::from_secs(60))
                .expect("oldest half expired"),
        );
    }
    assert!(matches!(
        budget.try_start_at(now + Duration::from_secs(60)),
        Err(AdmissionError::Limited {
            retry_after_seconds: 30
        })
    ));
}

#[test]
fn rejected_requests_do_not_grow_the_timestamp_log() {
    let budget = LoginBudget::new();
    let now = Instant::now();
    for _ in 0..120 {
        drop(budget.try_start_at(now).expect("admitted start"));
    }
    for _ in 0..10_000 {
        assert!(matches!(
            budget.try_start_at(now),
            Err(AdmissionError::Limited { .. })
        ));
    }
    let state = budget.state.lock().expect("state");
    assert_eq!(state.starts.len(), 120);
    assert_eq!(state.in_flight, 0);
}

#[test]
fn dropping_a_pending_login_future_releases_its_concurrency_permit() {
    let budget = LoginBudget::new();
    let now = Instant::now();
    let permits = (0..7)
        .map(|_| budget.try_start_at(now).expect("admitted start"))
        .collect::<Vec<_>>();
    let mut future = Box::pin(async {
        let _permit = budget.try_start_at(now).expect("last slot");
        pending::<()>().await;
    });
    let mut context = Context::from_waker(Waker::noop());
    assert!(matches!(future.as_mut().poll(&mut context), Poll::Pending));
    assert!(matches!(
        budget.try_start_at(now),
        Err(AdmissionError::Busy)
    ));
    drop(future);
    drop(
        budget
            .try_start_at(now)
            .expect("cancelled request released slot"),
    );
    drop(permits);
    assert_eq!(budget.state.lock().expect("state").in_flight, 0);
}

#[test]
fn concurrent_clones_share_the_same_eight_permits() {
    let budget = LoginBudget::new();
    let start = Barrier::new(17);
    let finish = Barrier::new(17);
    let accepted = AtomicUsize::new(0);
    std::thread::scope(|scope| {
        for _ in 0..16 {
            let budget = budget.clone();
            let start = &start;
            let finish = &finish;
            let accepted = &accepted;
            scope.spawn(move || {
                start.wait();
                let permit = budget.try_start().ok();
                if permit.is_some() {
                    accepted.fetch_add(1, Ordering::SeqCst);
                }
                finish.wait();
                drop(permit);
            });
        }
        start.wait();
        finish.wait();
    });
    assert_eq!(accepted.load(Ordering::SeqCst), 8);
    assert_eq!(budget.state.lock().expect("state").in_flight, 0);
}

#[test]
fn the_admission_clock_is_read_under_the_fifo_state_lock() {
    let budget = LoginBudget::new();
    drop(
        budget
            .try_start_with_clock(|| {
                assert!(matches!(
                    budget.state.try_lock(),
                    Err(std::sync::TryLockError::WouldBlock)
                ));
                Instant::now()
            })
            .expect("admitted start"),
    );
}
