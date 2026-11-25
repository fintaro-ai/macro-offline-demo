//! Best-effort delivery of document storage usage events.

use std::time::Duration;

use analytics_client::{AnalyticsClient, BackgroundSender, UsageEvent};
use databases::domain::service::RowCreationObserver;
use documents_hex::domain::create::DocumentCreationObserver;
use documents_hex::domain::ports::{DocumentUploadObserver, OriginalUpload};
use macro_user_id::user_id::MacroUserIdStr;
use projects_hex::domain::service::ProjectCreationObserver;
use redis::{AsyncCommands, ExistenceCheck, SetExpiry, SetOptions};
use search_service::SearchObserver;
use tracing::Instrument;

const MAX_IN_FLIGHT_SENDS: usize = 32;
const SEND_BATCH_TIMEOUT: Duration = Duration::from_secs(3);
const UPLOAD_DEDUP_SECONDS: u64 = 7 * 24 * 60 * 60;

pub(crate) struct UsageAnalytics {
    sender: BackgroundSender,
    redis: redis::Client,
}

impl UsageAnalytics {
    pub(crate) fn new(client: AnalyticsClient, redis: redis::Client) -> Self {
        Self {
            sender: BackgroundSender::new(client, MAX_IN_FLIGHT_SENDS),
            redis,
        }
    }

    fn send(
        &self,
        event: UsageEvent<'static>,
        user_id: Option<&str>,
        count: usize,
        upload_document_id: Option<&str>,
    ) {
        let user_id = user_id.map(str::to_owned);
        let upload_claim =
            upload_document_id.map(|id| (self.redis.clone(), format!("usage:file_uploaded:{id}")));
        let _ = self.sender.spawn(move |client| {
            async move {
                let event = UsageEvent {
                    user_id: user_id.as_deref(),
                    ..event
                };
                // One task per write batch keeps bulk row inserts from taking
                // every slot. Give the entire batch the same time budget as
                // one send, and stop after the first failed request.
                let sends = async {
                    if let Some((redis, key)) = upload_claim {
                        match claim_upload(&redis, &key).await {
                            Ok(true) => {}
                            Ok(false) => return,
                            Err(error) => {
                                tracing::warn!(?error, "could not claim upload analytics event");
                                return;
                            }
                        }
                    }
                    for _ in 0..count {
                        if let Err(error) = client.track_umami(&event).await {
                            tracing::warn!(event = event.name, error = ?error.without_url(), "Umami send failed");
                            break;
                        }
                    }
                };
                let _ = tokio::time::timeout(SEND_BATCH_TIMEOUT, sends).await;
            }
            .in_current_span()
        });
    }
}

// Atomically claim before sending: a timeout or retry may have already sent
// the event, and the upload metric is best-effort.
#[tracing::instrument(name = "usage.claim_upload", skip_all, ret, err)]
async fn claim_upload(redis: &redis::Client, key: &str) -> redis::RedisResult<bool> {
    let mut connection = redis.get_multiplexed_async_connection().await?;
    let options = SetOptions::default()
        .conditional_set(ExistenceCheck::NX)
        .with_expiration(SetExpiry::EX(UPLOAD_DEDUP_SECONDS));
    let claimed: Option<String> = connection.set_options(key, "", options).await?;
    Ok(claimed.is_some())
}

impl std::fmt::Debug for UsageAnalytics {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("UsageAnalytics").finish_non_exhaustive()
    }
}

impl DocumentCreationObserver for UsageAnalytics {
    fn created(&self, user: Option<&MacroUserIdStr<'static>>, is_task: bool) {
        let name = if is_task {
            "task_created"
        } else {
            "document_created"
        };
        self.send(
            UsageEvent::new(name, None),
            user.map(|user| user.as_ref()),
            1,
            None,
        );
    }
}

impl DocumentUploadObserver for UsageAnalytics {
    fn uploaded(&self, document_id: &str, original: OriginalUpload<'_>) {
        self.send(
            UsageEvent::file_uploaded(None, Some(original.mime_type), original.size_bytes),
            None,
            1,
            Some(document_id),
        );
    }
}

impl ProjectCreationObserver for UsageAnalytics {
    fn created(&self, user: Option<&MacroUserIdStr<'static>>) {
        self.send(
            UsageEvent::new("project_created", None),
            user.map(|user| user.as_ref()),
            1,
            None,
        );
    }
}

impl RowCreationObserver for UsageAnalytics {
    fn rows_created(&self, user: &MacroUserIdStr<'static>, count: usize) {
        self.send(
            UsageEvent::new("db_row_created", None),
            Some(user.as_ref()),
            count,
            None,
        );
    }
}

impl SearchObserver for UsageAnalytics {
    fn searched(&self, user_id: &MacroUserIdStr<'static>, hits: usize) {
        self.send(
            UsageEvent::search_executed(None, hits),
            Some(user_id.as_ref()),
            1,
            None,
        );
    }
}
