//! Re-send the content-uploaded event for documents that already exist.
//!
//! The source lists the keys of the document bucket, which are sorted by
//! `{owner}/{document_id}/{version}`. The runner keeps the newest version of
//! each document, asks the document service for its file type and relays the
//! same event the worker sends for a new upload. The relay always takes the
//! copy branch, so the event carries no original upload metadata and the
//! values already stored are not overwritten.

use std::num::NonZeroU32;
use std::time::Duration;

use document_storage_service_client::DocumentStorageServiceClient;
use model::document::{DocumentBasic, FileType};
use s3_key::DocumentKey;
use tokio::time::{Interval, MissedTickBehavior};
use tracing::Instrument;

use crate::handler::{RelayMode, RelayOutcome, relay_document};

mod s3;

pub use s3::S3ObjectSource;

#[cfg(test)]
mod test;

/// An object of the document bucket.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ListedObject {
    /// The object key, which contains the owner. Never log it.
    pub key: String,
    /// The object size in bytes.
    pub size: Option<u64>,
}

/// One page of a key-ordered listing.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Page {
    /// The objects of the page, in key order.
    pub objects: Vec<ListedObject>,
    /// Whether no key follows the page.
    pub exhausted: bool,
}

/// Where the keys of existing documents come from.
pub trait ObjectSource {
    /// Lists up to `max_keys` objects whose key sorts after `after`.
    fn list_page(
        &self,
        after: Option<&str>,
        max_keys: i32,
    ) -> impl Future<Output = anyhow::Result<Page>> + Send;
}

/// How a backfill runs.
#[derive(Clone, Debug)]
pub struct BackfillOptions {
    /// Send the events. Without it the run only looks documents up.
    pub execute: bool,
    /// The most documents to look at.
    pub limit: Option<usize>,
    /// Start after this object key, as printed by an earlier run.
    pub after: Option<String>,
    /// The most documents to relay per second.
    pub per_second: NonZeroU32,
    /// Stop after this many failed documents in a row.
    pub max_consecutive_failures: NonZeroU32,
    /// Keys per listing request.
    pub page_size: i32,
}

/// Why a run stopped.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum StopReason {
    /// Every key was read.
    #[default]
    Exhausted,
    /// The document limit was reached.
    Limit,
    /// Too many documents failed in a row.
    Failures,
    /// A listing request failed.
    ListingFailed,
}

/// The counts of a run.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct BackfillReport {
    /// Documents with a content version that were looked at.
    pub documents: usize,
    /// Documents relayed, or that a dry run would relay.
    pub relayed: usize,
    /// Documents that are not a PDF or text file.
    pub skipped: usize,
    /// Documents the document service does not know.
    pub not_found: usize,
    /// Documents that failed.
    pub failed: usize,
    /// Keys that are not a document version.
    pub other_keys: usize,
    /// The id of the last document that failed.
    pub last_failed_id: Option<String>,
    /// The object key to pass as `after` to continue, or `None` if nothing was done yet.
    pub resume_after: Option<String>,
    /// Why the run stopped.
    pub stop: StopReason,
}

/// A trashed document is skipped: the search service removes a document from
/// the index when it hears of one, and the live path leaves it there.
fn is_backfilled(document: &DocumentBasic, file_type: FileType) -> bool {
    document.deleted_at.is_none() && matches!(file_type, FileType::Pdf | FileType::Txt)
}

/// Walks the listing and relays the newest version of each pdf and txt document.
#[tracing::instrument(
    name = "search_upload.backfill",
    skip_all,
    fields(
        execute = options.execute,
        per_second = options.per_second.get(),
        limit = ?options.limit,
    )
)]
pub async fn run_backfill<S: ObjectSource>(
    source: &S,
    dss_client: &DocumentStorageServiceClient,
    options: &BackfillOptions,
) -> BackfillReport {
    let mut throttle = tokio::time::interval(Duration::from_secs(1) / options.per_second.get());
    throttle.set_missed_tick_behavior(MissedTickBehavior::Delay);
    let mut runner = Runner {
        dss_client,
        options,
        throttle,
        report: BackfillReport {
            resume_after: options.after.clone(),
            ..BackfillReport::default()
        },
        pending: None,
        streak: 0,
        streak_start: None,
    };

    let mut listing_after = options.after.clone();
    let mut page_index = 0_u32;
    let stop = loop {
        if runner.limit_reached().is_some() {
            break StopReason::Limit;
        }
        let before = runner.report.clone();
        let span = tracing::info_span!(
            "search_upload.backfill.page",
            page_index,
            objects = tracing::field::Empty,
            documents = tracing::field::Empty,
            relayed = tracing::field::Empty,
            skipped = tracing::field::Empty,
            failed = tracing::field::Empty,
        );
        let step = async {
            let page = match source
                .list_page(listing_after.as_deref(), options.page_size)
                .await
            {
                Ok(page) => page,
                Err(error) => {
                    tracing::error!(?error, "failed to list the document bucket");
                    return (0, Some(StopReason::ListingFailed));
                }
            };
            let objects = page.objects.len();
            listing_after = page.objects.last().map(|object| object.key.clone());
            for object in page.objects {
                if let Some(stop) = runner.push(object).await {
                    return (objects, Some(stop));
                }
            }
            if page.exhausted || objects == 0 {
                return (
                    objects,
                    runner.finish().await.or(Some(StopReason::Exhausted)),
                );
            }
            (objects, None)
        }
        .instrument(span.clone())
        .await;
        span.record("objects", step.0);
        span.record("documents", runner.report.documents - before.documents);
        span.record("relayed", runner.report.relayed - before.relayed);
        span.record("skipped", runner.report.skipped - before.skipped);
        span.record("failed", runner.report.failed - before.failed);
        page_index += 1;
        if let Some(stop) = step.1 {
            break stop;
        }
    };

    runner.report.stop = stop;
    tracing::info!(
        ?stop,
        documents = runner.report.documents,
        relayed = runner.report.relayed,
        skipped = runner.report.skipped,
        not_found = runner.report.not_found,
        failed = runner.report.failed,
        "document backfill finished"
    );
    runner.report
}

/// The keys of one document read so far.
struct Group {
    document_id: String,
    /// The newest version key and its size.
    newest: Option<(i64, ListedObject)>,
    last_key: String,
}

struct Runner<'a> {
    dss_client: &'a DocumentStorageServiceClient,
    options: &'a BackfillOptions,
    throttle: Interval,
    report: BackfillReport,
    pending: Option<Group>,
    streak: u32,
    /// The resume key from before the current run of failures.
    streak_start: Option<String>,
}

impl Runner<'_> {
    /// Reads one object. Returns the reason to stop, if there is one.
    async fn push(&mut self, object: ListedObject) -> Option<StopReason> {
        let key = match DocumentKey::from_s3_key(&object.key) {
            Ok(key) => key,
            Err(_) => {
                self.report.other_keys += 1;
                return None;
            }
        };
        let Some(document_id) = key.document_id().filter(|_| key.owner_segment().is_some()) else {
            self.report.other_keys += 1;
            return None;
        };

        let mut stop = None;
        if self
            .pending
            .as_ref()
            .is_some_and(|group| group.document_id != document_id)
        {
            stop = self.finish().await;
        }
        let group = self.pending.get_or_insert_with(|| Group {
            document_id: document_id.to_owned(),
            newest: None,
            last_key: String::new(),
        });
        if let DocumentKey::Versioned { version_id, .. } = key
            && group
                .newest
                .as_ref()
                .is_none_or(|(newest, _)| version_id > *newest)
        {
            group.newest = Some((version_id, object.clone()));
        }
        group.last_key = object.key;
        stop
    }

    /// Relays the pending document. Returns the reason to stop, if there is one.
    async fn finish(&mut self) -> Option<StopReason> {
        let group = self.pending.take()?;
        let Some((_, newest)) = group.newest else {
            self.report.other_keys += 1;
            self.report.resume_after = Some(group.last_key);
            return None;
        };

        self.throttle.tick().await;
        self.report.documents += 1;
        let mode = if self.options.execute {
            RelayMode::Publish
        } else {
            RelayMode::DryRun
        };
        // A copy never reports original upload metadata, so the relay cannot
        // overwrite what the first upload stored.
        let outcome = relay_document(
            self.dss_client,
            &newest.key,
            true,
            newest.size,
            mode,
            is_backfilled,
        )
        .await;
        match outcome {
            Ok(RelayOutcome::Published) => self.report.relayed += 1,
            Ok(RelayOutcome::WouldPublish) => {
                self.report.relayed += 1;
                tracing::info!(
                    document_id = group.document_id,
                    "would relay content upload"
                );
            }
            Ok(RelayOutcome::Skipped) => self.report.skipped += 1,
            Ok(RelayOutcome::NotFound) => self.report.not_found += 1,
            Err(error) => {
                tracing::warn!(
                    document_id = group.document_id,
                    ?error,
                    "failed to relay document"
                );
                self.report.failed += 1;
                if self.streak == 0 {
                    self.streak_start = self.report.resume_after.clone();
                }
                self.streak += 1;
                self.report.last_failed_id = Some(group.document_id);
                if self.streak >= self.options.max_consecutive_failures.get() {
                    self.report.resume_after = self.streak_start.take();
                    return Some(StopReason::Failures);
                }
                self.report.resume_after = Some(group.last_key);
                return self.limit_reached();
            }
        }
        self.streak = 0;
        self.report.resume_after = Some(group.last_key);
        self.limit_reached()
    }

    fn limit_reached(&self) -> Option<StopReason> {
        self.options
            .limit
            .is_some_and(|limit| self.report.documents >= limit)
            .then_some(StopReason::Limit)
    }
}
