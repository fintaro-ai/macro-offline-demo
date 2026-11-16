//! Persistence for browser push subscriptions.
//!
//! The endpoint URL is the upsert key. It holds the push token, so these
//! functions do not trace it.

use std::future::Future;

use macro_user_id::cowlike::CowLike;
use macro_user_id::user_id::MacroUserIdStr;
use rootcause::Report;
use sqlx::PgPool;
use uuid::Uuid;

use crate::domain::models::queue_message::{WebPushStoredSubscription, WebPushSubscriptionRef};

/// Database operations for `notification_web_push_subscription`.
pub trait WebPushSubscriptionDbOps: Send + Sync {
    /// Insert a subscription, or move an existing endpoint to `user_id`.
    fn upsert_web_push_subscription(
        &self,
        user_id: MacroUserIdStr<'_>,
        endpoint: &str,
        endpoint_host: &str,
        p256dh: &str,
        auth_secret: &str,
    ) -> impl Future<Output = Result<(), Report>> + Send;

    /// Delete the row only when it belongs to `user_id`.
    ///
    /// Returns whether a row was removed. A missing row and a row owned by
    /// someone else both return `false`.
    fn delete_web_push_subscription(
        &self,
        user_id: MacroUserIdStr<'_>,
        endpoint: &str,
    ) -> impl Future<Output = Result<bool, Report>> + Send;

    /// Mark one endpoint delivered. Looks up the unique endpoint, not a user.
    fn record_web_push_success(
        &self,
        endpoint: &str,
    ) -> impl Future<Output = Result<(), Report>> + Send;

    /// Count one HTTP 429 against the unique endpoint. Other failures do not.
    fn record_web_push_rate_limit(
        &self,
        endpoint: &str,
    ) -> impl Future<Output = Result<(), Report>> + Send;

    /// Remove a subscription the push service has rejected, whoever owns it.
    fn delete_web_push_subscription_by_endpoint(
        &self,
        endpoint: &str,
    ) -> impl Future<Output = Result<(), Report>> + Send;

    /// Ids for the given users. One notification's recipients, not the whole table.
    fn list_web_push_subscriptions<'a>(
        &self,
        user_ids: &[MacroUserIdStr<'a>],
    ) -> impl Future<Output = Result<Vec<WebPushSubscriptionRef>, Report>> + Send;

    /// Keys for one row, only when `user_id` still owns it.
    fn load_web_push_subscription(
        &self,
        subscription_id: Uuid,
        user_id: MacroUserIdStr<'_>,
    ) -> impl Future<Output = Result<Option<WebPushStoredSubscription>, Report>> + Send;
}

impl WebPushSubscriptionDbOps for PgPool {
    async fn upsert_web_push_subscription(
        &self,
        user_id: MacroUserIdStr<'_>,
        endpoint: &str,
        endpoint_host: &str,
        p256dh: &str,
        auth_secret: &str,
    ) -> Result<(), Report> {
        let id = macro_uuid::generate_uuid_v7();
        let user_id = user_id.as_ref();
        // A repeat registration of the same endpoint moves it to the current
        // user and clears the failure counter. The original id stays so logs
        // keep one row identity. created_at is left untouched.
        sqlx::query!(
            r#"
            INSERT INTO notification_web_push_subscription (
                id, user_id, endpoint, endpoint_host, p256dh, auth_secret
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (endpoint) DO UPDATE
            SET user_id = EXCLUDED.user_id,
                endpoint_host = EXCLUDED.endpoint_host,
                p256dh = EXCLUDED.p256dh,
                auth_secret = EXCLUDED.auth_secret,
                updated_at = NOW(),
                failure_count = 0
            "#,
            id,
            user_id,
            endpoint,
            endpoint_host,
            p256dh,
            auth_secret,
        )
        .execute(self)
        .await?;

        Ok(())
    }

    async fn delete_web_push_subscription(
        &self,
        user_id: MacroUserIdStr<'_>,
        endpoint: &str,
    ) -> Result<bool, Report> {
        let user_id = user_id.as_ref();
        let result = sqlx::query!(
            r#"
            DELETE FROM notification_web_push_subscription
            WHERE user_id = $1 AND endpoint = $2
            "#,
            user_id,
            endpoint,
        )
        .execute(self)
        .await?;

        Ok(result.rows_affected() > 0)
    }

    async fn record_web_push_success(&self, endpoint: &str) -> Result<(), Report> {
        // One row by the unique endpoint. No user predicate: the push service
        // answered for this URL, and the queue must not keep retrying it.
        sqlx::query!(
            r#"
            UPDATE notification_web_push_subscription
            SET last_success_at = NOW(), failure_count = 0
            WHERE endpoint = $1
            "#,
            endpoint,
        )
        .execute(self)
        .await?;
        Ok(())
    }

    async fn record_web_push_rate_limit(&self, endpoint: &str) -> Result<(), Report> {
        sqlx::query!(
            r#"
            UPDATE notification_web_push_subscription
            SET failure_count = failure_count + 1
            WHERE endpoint = $1
            "#,
            endpoint,
        )
        .execute(self)
        .await?;
        Ok(())
    }

    async fn delete_web_push_subscription_by_endpoint(&self, endpoint: &str) -> Result<(), Report> {
        sqlx::query!(
            r#"
            DELETE FROM notification_web_push_subscription
            WHERE endpoint = $1
            "#,
            endpoint,
        )
        .execute(self)
        .await?;
        Ok(())
    }

    async fn list_web_push_subscriptions<'a>(
        &self,
        user_ids: &[MacroUserIdStr<'a>],
    ) -> Result<Vec<WebPushSubscriptionRef>, Report> {
        // The caller passes one notification's remaining recipients. The index
        // on user_id narrows to those accounts. A user has a handful of browsers.
        let ids: Vec<String> = user_ids.iter().map(|id| id.to_string()).collect();
        let rows = sqlx::query!(
            r#"
            SELECT id, user_id
            FROM notification_web_push_subscription
            WHERE user_id = ANY($1)
            "#,
            &ids,
        )
        .fetch_all(self)
        .await?;
        rows.into_iter()
            .map(|row| {
                let user_id = MacroUserIdStr::parse_from_str(&row.user_id)
                    .map_err(|_| rootcause::report!("stored web push user id"))?;
                let user_id = CowLike::into_owned(user_id).into_owned();
                Ok(WebPushSubscriptionRef {
                    id: row.id,
                    user_id,
                })
            })
            .collect()
    }

    async fn load_web_push_subscription(
        &self,
        subscription_id: Uuid,
        user_id: MacroUserIdStr<'_>,
    ) -> Result<Option<WebPushStoredSubscription>, Report> {
        // Primary key, then the owner. One row. A deleted or moved row is absent.
        let row = sqlx::query!(
            r#"
            SELECT endpoint, endpoint_host, p256dh, auth_secret
            FROM notification_web_push_subscription
            WHERE id = $1 AND user_id = $2
            "#,
            subscription_id,
            user_id.as_ref(),
        )
        .fetch_optional(self)
        .await?;
        Ok(row.map(|row| WebPushStoredSubscription {
            endpoint: row.endpoint,
            endpoint_host: row.endpoint_host,
            p256dh: row.p256dh,
            auth_secret: row.auth_secret,
        }))
    }
}

#[cfg(test)]
mod test {
    use macro_db_migrator::MACRO_DB_MIGRATIONS;
    use macro_user_id::user_id::MacroUserIdStr;
    use sqlx::PgPool;

    use super::WebPushSubscriptionDbOps;

    const ENDPOINT: &str = "https://updates.push.services.mozilla.com/wpush/v2/fixture-token";
    const HOST: &str = "updates.push.services.mozilla.com";

    fn user(email: &str) -> MacroUserIdStr<'static> {
        MacroUserIdStr::try_from_email(email).expect("fixture user")
    }

    async fn row_count(pool: &PgPool) -> i64 {
        sqlx::query_scalar!(
            r#"SELECT COUNT(*) AS "count!" FROM notification_web_push_subscription"#
        )
        .fetch_one(pool)
        .await
        .expect("count subscriptions")
    }

    async fn stored_user(pool: &PgPool) -> String {
        sqlx::query_scalar!(
            r#"SELECT user_id AS "user_id!" FROM notification_web_push_subscription"#
        )
        .fetch_one(pool)
        .await
        .expect("read subscription owner")
    }

    #[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
    async fn web_push_repo_second_upsert_replaces_user_without_a_second_row(pool: PgPool) {
        let first = user("first@example.com");
        let second = user("second@example.com");

        pool.upsert_web_push_subscription(first, ENDPOINT, HOST, "key-a", "auth-a")
            .await
            .expect("first upsert");
        pool.upsert_web_push_subscription(second.clone(), ENDPOINT, HOST, "key-b", "auth-b")
            .await
            .expect("second upsert");

        assert_eq!(row_count(&pool).await, 1);
        assert_eq!(stored_user(&pool).await, second.as_ref());
    }

    #[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
    async fn web_push_repo_delete_for_another_user_removes_nothing(pool: PgPool) {
        let owner = user("owner@example.com");
        let other = user("other@example.com");

        pool.upsert_web_push_subscription(owner.clone(), ENDPOINT, HOST, "key-a", "auth-a")
            .await
            .expect("upsert");

        let removed = pool
            .delete_web_push_subscription(other, ENDPOINT)
            .await
            .expect("foreign delete");

        assert!(!removed);
        assert_eq!(row_count(&pool).await, 1);
        assert_eq!(stored_user(&pool).await, owner.as_ref());

        let removed = pool
            .delete_web_push_subscription(owner, ENDPOINT)
            .await
            .expect("owner delete");

        assert!(removed);
        assert_eq!(row_count(&pool).await, 0);
    }
}
