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

    /// Mark the exact subscription revision delivered.
    fn record_web_push_success(
        &self,
        subscription_id: Uuid,
    ) -> impl Future<Output = Result<(), Report>> + Send;

    /// Count one HTTP 429 against the subscription revision.
    fn record_web_push_rate_limit(
        &self,
        subscription_id: Uuid,
    ) -> impl Future<Output = Result<(), Report>> + Send;

    /// Remove the exact subscription revision the push service rejected.
    fn delete_web_push_subscription_by_id(
        &self,
        subscription_id: Uuid,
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
        // Rebinding or changing keys invalidates work queued for the old id.
        // An identical PUT keeps the current revision and delivery history.
        sqlx::query!(
            r#"
            INSERT INTO notification_web_push_subscription (
                id, user_id, endpoint, endpoint_host, p256dh, auth_secret
            )
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (endpoint) DO UPDATE
            SET id = EXCLUDED.id,
                user_id = EXCLUDED.user_id,
                endpoint_host = EXCLUDED.endpoint_host,
                p256dh = EXCLUDED.p256dh,
                auth_secret = EXCLUDED.auth_secret,
                updated_at = NOW(),
                last_success_at = NULL,
                failure_count = 0
            WHERE (notification_web_push_subscription.user_id,
                   notification_web_push_subscription.p256dh,
                   notification_web_push_subscription.auth_secret)
                IS DISTINCT FROM (EXCLUDED.user_id, EXCLUDED.p256dh, EXCLUDED.auth_secret)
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
        // Fence the unique endpoint lookup before checking ownership. The
        // resulting id also changes if another account rebinds the endpoint.
        let result = sqlx::query!(
            r#"
            DELETE FROM notification_web_push_subscription
            WHERE id = (
                SELECT candidate.id
                FROM (
                    SELECT id, user_id
                    FROM notification_web_push_subscription
                    WHERE endpoint = $2
                    OFFSET 0
                ) AS candidate
                WHERE candidate.user_id = $1
            )
            "#,
            user_id,
            endpoint,
        )
        .execute(self)
        .await?;

        Ok(result.rows_affected() > 0)
    }

    async fn record_web_push_success(&self, subscription_id: Uuid) -> Result<(), Report> {
        sqlx::query!(
            r#"
            UPDATE notification_web_push_subscription
            SET last_success_at = NOW(), failure_count = 0
            WHERE id = $1
            "#,
            subscription_id,
        )
        .execute(self)
        .await?;
        Ok(())
    }

    async fn record_web_push_rate_limit(&self, subscription_id: Uuid) -> Result<(), Report> {
        sqlx::query!(
            r#"
            UPDATE notification_web_push_subscription
            SET failure_count = failure_count + 1
            WHERE id = $1
            "#,
            subscription_id,
        )
        .execute(self)
        .await?;
        Ok(())
    }

    async fn delete_web_push_subscription_by_id(
        &self,
        subscription_id: Uuid,
    ) -> Result<(), Report> {
        sqlx::query!(
            r#"
            DELETE FROM notification_web_push_subscription
            WHERE id = $1
            "#,
            subscription_id,
        )
        .execute(self)
        .await?;
        Ok(())
    }

    async fn list_web_push_subscriptions<'a>(
        &self,
        user_ids: &[MacroUserIdStr<'a>],
    ) -> Result<Vec<WebPushSubscriptionRef>, Report> {
        // Bound fanout even when one account registers many endpoints. The
        // user/id index reads the 32 newest subscriptions per recipient.
        let ids: Vec<String> = user_ids.iter().map(|id| id.to_string()).collect();
        let mut tx = self.begin().await?;
        sqlx::query!("SET LOCAL statement_timeout = '5s'")
            .execute(&mut *tx)
            .await?;
        let rows = sqlx::query!(
            r#"
            SELECT subscription.id, subscription.user_id
            FROM unnest($1::text[]) AS recipient(user_id)
            CROSS JOIN LATERAL (
                SELECT id, user_id
                FROM notification_web_push_subscription
                WHERE user_id = recipient.user_id
                ORDER BY id DESC
                LIMIT 32
            ) AS subscription
            "#,
            &ids,
        )
        .fetch_all(&mut *tx)
        .await?;
        tx.commit().await?;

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

    #[sqlx::test(
        migrator = "MACRO_DB_MIGRATIONS",
        fixtures(path = "../../fixtures", scripts("web_push_users"))
    )]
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

    #[sqlx::test(
        migrator = "MACRO_DB_MIGRATIONS",
        fixtures(path = "../../fixtures", scripts("web_push_users"))
    )]
    async fn web_push_repo_stale_delivery_cannot_delete_rebound_endpoint(pool: PgPool) {
        let owner = user("owner@example.com");
        let second = user("second@example.com");

        pool.upsert_web_push_subscription(owner.clone(), ENDPOINT, HOST, "key-a", "auth-a")
            .await
            .expect("first registration");
        let initial = pool
            .list_web_push_subscriptions(std::slice::from_ref(&owner))
            .await
            .expect("list first registration")[0]
            .id;

        pool.upsert_web_push_subscription(owner.clone(), ENDPOINT, HOST, "key-a", "auth-a")
            .await
            .expect("identical registration");
        assert!(
            pool.load_web_push_subscription(initial, owner.clone())
                .await
                .expect("load identical registration")
                .is_some()
        );

        pool.upsert_web_push_subscription(second.clone(), ENDPOINT, HOST, "key-b", "auth-b")
            .await
            .expect("rebind");
        pool.delete_web_push_subscription_by_id(initial)
            .await
            .expect("apply stale delivery result");

        assert_eq!(row_count(&pool).await, 1);
        assert_eq!(stored_user(&pool).await, second.as_ref());
    }

    #[sqlx::test(
        migrator = "MACRO_DB_MIGRATIONS",
        fixtures(path = "../../fixtures", scripts("web_push_users"))
    )]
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
