//! Shared persistence for email-thread permissions.

use anyhow::Context;
use macro_user_id::{cowlike::CowLike, user_id::MacroUserIdStr};
use macro_uuid::Uuid;
use model_entity::EntityType;
use model_owner::Owner;
use sqlx::{Executor, Postgres, Transaction};

/// Return permission IDs in write order, preferring the canonical key and then
/// the oldest existing permission. Omitting the limit returns all aliases.
pub async fn permission_ids<'e>(
    executor: impl Executor<'e, Database = Postgres>,
    thread_id: Uuid,
    limit: Option<i64>,
) -> Result<Vec<String>, sqlx::Error> {
    // Keep the join a point lookup even when the alias index has stale statistics.
    sqlx::query_scalar!(
        r#"
        SELECT tp."sharePermissionId" AS "permission_id!"
        FROM "EmailThreadPermission" tp
        JOIN LATERAL (
            SELECT s."createdAt"
            FROM "SharePermission" s
            WHERE s.id = tp."sharePermissionId"
            OFFSET 0
        ) sp ON true
        WHERE macro_try_parse_thread_uuid(tp."threadId") = $1
          AND macro_try_parse_thread_uuid(tp."threadId") IS NOT NULL
        ORDER BY (tp."threadId" = $1::uuid::text) DESC,
                 sp."createdAt", tp."threadId" COLLATE "C"
        LIMIT $2
        "#,
        thread_id,
        limit,
    )
    .fetch_all(executor)
    .await
}

/// Serialize creation and permission changes for a thread across all spellings.
pub async fn lock(
    transaction: &mut Transaction<'_, Postgres>,
    thread_id: Uuid,
) -> Result<(), sqlx::Error> {
    sqlx::query!("SET LOCAL statement_timeout = '5s'")
        .execute(transaction.as_mut())
        .await?;
    sqlx::query!(
        "SELECT pg_advisory_xact_lock(hashtextextended('email-thread-sharing:' || $1::uuid::text, 0))",
        thread_id,
    )
    .execute(transaction.as_mut())
    .await?;
    Ok(())
}

/// Check whether any existing spelling already has this channel grant.
pub async fn has_channel_grant<'e>(
    executor: impl Executor<'e, Database = Postgres>,
    thread_id: Uuid,
    channel_id: &str,
) -> Result<bool, sqlx::Error> {
    sqlx::query_scalar!(
        r#"
        SELECT EXISTS (
            SELECT 1
            FROM "EmailThreadPermission" tp
            JOIN LATERAL (
                SELECT 1
                FROM "ChannelSharePermission" csp
                WHERE csp.share_permission_id = tp."sharePermissionId"
                  AND csp.channel_id = $2
                OFFSET 0
            ) matching_grant ON true
            WHERE macro_try_parse_thread_uuid(tp."threadId") = $1
              AND macro_try_parse_thread_uuid(tp."threadId") IS NOT NULL
        ) AS "exists!"
        "#,
        thread_id,
        channel_id,
    )
    .fetch_one(executor)
    .await
}

/// Reuse an existing permission or create one private row and its owner grant.
/// The caller holds the lock through any subsequent sharing writes and commit.
pub async fn ensure(
    transaction: &mut Transaction<'_, Postgres>,
    thread_id: Uuid,
) -> anyhow::Result<String> {
    lock(transaction, thread_id).await?;
    if let Some(id) = permission_ids(transaction.as_mut(), thread_id, Some(1))
        .await?
        .into_iter()
        .next()
    {
        return Ok(id);
    }

    let owner_id = sqlx::query_scalar!(
        r#"
        SELECT l.macro_id AS "macro_id!"
        FROM email_threads t
        JOIN email_links l ON t.link_id = l.id
        WHERE t.id = $1
        "#,
        thread_id,
    )
    .fetch_optional(transaction.as_mut())
    .await?
    .context("thread not found")?;
    let owner = Owner::User(
        MacroUserIdStr::parse_from_str(&owner_id)
            .context("invalid thread owner macro user id")?
            .into_owned(),
    );

    // Synced email starts private independently of team defaults.
    let permission_id = macro_uuid::generate_uuid_v7().to_string();
    super::create_private_share_permission(transaction.as_mut(), &permission_id).await?;
    sqlx::query!(
        r#"
        INSERT INTO "EmailThreadPermission" ("threadId", "sharePermissionId", "userId")
        VALUES ($1, $2, $3)
        "#,
        thread_id.to_string(),
        permission_id,
        owner_id,
    )
    .execute(transaction.as_mut())
    .await?;
    entity_access_db_utils::upsert_owner_grant(
        transaction,
        &thread_id,
        EntityType::EmailThread,
        &owner,
    )
    .await?;
    Ok(permission_id)
}
