#![cfg(feature = "analytics")]

use std::{
    future::poll_fn,
    io::Error,
    sync::{
        Arc,
        atomic::{AtomicBool, Ordering},
    },
    task::Poll,
};

use analytics_client::ConsentLookup;
use macro_user_id::user_id::MacroUserIdStr;
use tokio::sync::Notify;
use user_consent::{
    domain::{
        models::{ConsentDecision, ConsentPurpose, PurposeState},
        ports::UserConsentRepo,
    },
    objection_lookup::ObjectionLookup,
};

const USER_WITH_PENDING_READ: &str = "macro|pending@example.test";

struct ConsentStore {
    read_started: AtomicBool,
    finish_read: Arc<Notify>,
}

impl UserConsentRepo for ConsentStore {
    type Err = Error;

    async fn latest(
        &self,
        user_id: &str,
        purpose: ConsentPurpose,
    ) -> Result<Option<PurposeState>, Error> {
        assert!(matches!(purpose, ConsentPurpose::Widerspruch));
        if user_id == USER_WITH_PENDING_READ && !self.read_started.swap(true, Ordering::SeqCst) {
            // Hold the last successful answer until the other read can see the outage.
            self.finish_read.notified().await;
            return Ok(None);
        }
        Err(Error::other("consent store unavailable"))
    }

    async fn user_exists(&self, _: &MacroUserIdStr<'_>) -> Result<bool, Error> {
        Err(Error::other("unexpected user lookup"))
    }

    async fn append(&self, _: &MacroUserIdStr<'_>, _: &ConsentDecision) -> Result<(), Error> {
        Err(Error::other("unexpected consent write"))
    }

    async fn purge_ended(&self, _: i32) -> Result<u64, Error> {
        Err(Error::other("unexpected consent purge"))
    }
}

#[tokio::test]
async fn an_in_flight_read_does_not_restore_identifier_permission_after_a_store_failure() {
    let finish_read = Arc::new(Notify::new());
    let lookup = ObjectionLookup::new(ConsentStore {
        read_started: AtomicBool::new(false),
        finish_read: finish_read.clone(),
    });

    let mut pending_read = lookup.objected(USER_WITH_PENDING_READ);
    assert_eq!(
        poll_fn(|cx| Poll::Ready(pending_read.as_mut().poll(cx))).await,
        Poll::Pending
    );

    let mut failed_read = lookup.objected("macro|uncached@example.test");
    let failure_before_release = poll_fn(|cx| Poll::Ready(failed_read.as_mut().poll(cx))).await;
    finish_read.notify_one();
    pending_read.await;

    let failed_closed = match failure_before_release {
        Poll::Ready(answer) => answer,
        Poll::Pending => failed_read.await,
    };
    assert!(failed_closed, "the failed read must suppress identifiers");

    assert!(
        lookup.objected(USER_WITH_PENDING_READ).await,
        "the next event must suppress identifiers while the store is still down"
    );
}
