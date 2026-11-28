//! A bounded, read-only snapshot for notification reconnect catch-up.

use crate::domain::models::UserNotificationRow;
use macro_user_id::user_id::MacroUserIdStr;
use rootcause::Report;
use std::future::Future;

/// Reads the newest non-deleted notifications for one user in creation order.
pub trait RecentNotificationRepository: Send + Sync {
    /// Return at most 50 rows for the given user.
    fn recent_notifications(
        &self,
        user: MacroUserIdStr<'_>,
    ) -> impl Future<Output = Result<Vec<UserNotificationRow<serde_json::Value>>, Report>> + Send;
}

/// Supplies the notification snapshots used by reconnect catch-up.
#[derive(Clone)]
pub struct RecentNotificationService<R>(pub R);

impl<R: RecentNotificationRepository> RecentNotificationService<R> {
    /// Read the latest snapshot for the authenticated user.
    #[tracing::instrument(name = "notification.recent", skip_all, fields(notification.count = tracing::field::Empty, otel.status_code = tracing::field::Empty))]
    pub async fn list(
        &self,
        user: MacroUserIdStr<'_>,
    ) -> Result<Vec<UserNotificationRow<serde_json::Value>>, Report> {
        let result = self.0.recent_notifications(user).await;
        let span = tracing::Span::current();
        match &result {
            Ok(rows) => {
                span.record("notification.count", rows.len() as i64);
            }
            Err(_) => {
                span.record("otel.status_code", "ERROR");
                tracing::error!("failed to read recent notifications");
            }
        }
        result
    }
}
