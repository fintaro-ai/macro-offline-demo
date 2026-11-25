//! Best-effort delivery of document storage usage events.

use std::time::Duration;

use analytics_client::{AnalyticsClient, BackgroundSender, UsageEvent};
use databases::domain::service::RowCreationObserver;
use documents_hex::domain::create::DocumentCreationObserver;
use macro_user_id::user_id::MacroUserIdStr;
use projects_hex::domain::service::ProjectCreationObserver;
use search_service::SearchObserver;
use tracing::Instrument;

const MAX_IN_FLIGHT_SENDS: usize = 32;
const SEND_BATCH_TIMEOUT: Duration = Duration::from_secs(3);

pub(crate) struct UsageAnalytics {
    sender: BackgroundSender,
}

impl UsageAnalytics {
    pub(crate) fn new(client: AnalyticsClient) -> Self {
        Self {
            sender: BackgroundSender::new(client, MAX_IN_FLIGHT_SENDS),
        }
    }

    fn send(&self, event: UsageEvent<'static>, user_id: Option<&str>, count: usize) {
        let user_id = user_id.map(str::to_owned);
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
        );
    }
}

impl ProjectCreationObserver for UsageAnalytics {
    fn created(&self, user: Option<&MacroUserIdStr<'static>>) {
        self.send(
            UsageEvent::new("project_created", None),
            user.map(|user| user.as_ref()),
            1,
        );
    }
}

impl RowCreationObserver for UsageAnalytics {
    fn rows_created(&self, user: &MacroUserIdStr<'static>, count: usize) {
        self.send(
            UsageEvent::new("db_row_created", None),
            Some(user.as_ref()),
            count,
        );
    }
}

impl SearchObserver for UsageAnalytics {
    fn searched(&self, user_id: &MacroUserIdStr<'static>, hits: usize) {
        self.send(
            UsageEvent::search_executed(None, hits),
            Some(user_id.as_ref()),
            1,
        );
    }
}
