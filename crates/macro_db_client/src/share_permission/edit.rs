use model_entity::EntityType;
use models_permissions::share_permission::UpdateSharePermissionRequestV2;
use models_permissions::share_permission::access_level::AccessLevel;
use models_permissions::share_permission::channel_share_permission::{
    UpdateChannelSharePermission, UpdateOperation,
};
use share_permission_db_utils::thread;
use sqlx::{Postgres, QueryBuilder, Transaction};

use super::channel_permission::edit::edit_channel_share_permission;
use super::create::link_share_access_level_or_default;

#[tracing::instrument(skip(transaction))]
pub async fn edit_share_permission(
    transaction: &mut Transaction<'_, Postgres>,
    entity_id: &uuid::Uuid,
    entity_type: EntityType,
    share_permission_id: &str,
    share_permission: &UpdateSharePermissionRequestV2,
) -> anyhow::Result<()> {
    anyhow::ensure!(
        share_permission.team_share_access_level.is_none(),
        "supplied team sharing requires a validated canonical command"
    );
    edit_link_share(transaction, &[share_permission_id], share_permission).await?;

    if let Some(channel_share_permissions) = share_permission.channel_share_permissions.as_ref() {
        edit_channel_share_permission(transaction, share_permission_id, channel_share_permissions)
            .await?;
        entity_access_db_utils::update_entity_access_channel_share_permissions(
            transaction,
            entity_id,
            entity_type,
            channel_share_permissions,
        )
        .await?;
    }
    Ok(())
}

async fn edit_link_share(
    transaction: &mut Transaction<'_, Postgres>,
    permission_ids: &[&str],
    share_permission: &UpdateSharePermissionRequestV2,
) -> anyhow::Result<()> {
    // The optional update fields determine which assignments are present, so this query must be
    // assembled dynamically. Every value remains bound; only trusted SQL fragments are appended.
    let mut query =
        QueryBuilder::<Postgres>::new(r#"UPDATE "SharePermission" SET "updatedAt" = NOW()"#);

    match share_permission.link_share {
        Some(Some(link_share)) => {
            let access_level = link_share_access_level_or_default(
                share_permission.link_share_access_level.flatten(),
            );

            query
                .push(r#", "linkShare" = "#)
                .push_bind(link_share.to_string())
                .push(r#", "linkShareAccessLevel" = "#)
                .push_bind(access_level);
        }
        Some(None) => {
            query.push(r#", "linkShare" = NULL, "linkShareAccessLevel" = NULL"#);
        }
        None => match share_permission.link_share_access_level {
            Some(Some(access_level)) => {
                query
                    .push(
                        r#", "linkShareAccessLevel" = CASE WHEN "linkShare" IS NULL THEN NULL ELSE "#,
                    )
                    .push_bind(access_level)
                    .push(" END");
            }
            Some(None) => {
                query
                    .push(
                        r#", "linkShareAccessLevel" = CASE WHEN "linkShare" IS NULL THEN NULL ELSE "#,
                    )
                    .push_bind(link_share_access_level_or_default(None))
                    .push(" END");
            }
            None => {}
        },
    }

    query
        .push(" WHERE id = ANY(")
        .push_bind(permission_ids)
        .push(")");
    query.build().execute(transaction.as_mut()).await?;
    Ok(())
}

#[tracing::instrument(skip(transaction))]
pub async fn edit_thread_permission(
    transaction: &mut Transaction<'_, Postgres>,
    thread_id: &uuid::Uuid,
    share_permission_id: &str,
    share_permission: &UpdateSharePermissionRequestV2,
) -> anyhow::Result<()> {
    anyhow::ensure!(
        share_permission.team_share_access_level.is_none(),
        "supplied team sharing requires a validated canonical command"
    );
    thread::lock(transaction, *thread_id).await?;
    let ids = thread::permission_ids(transaction.as_mut(), *thread_id, None).await?;
    let ids: Vec<_> = ids.iter().map(String::as_str).collect();
    anyhow::ensure!(
        ids.first() == Some(&share_permission_id),
        "thread share permission changed before edit"
    );

    let link_ids = if share_permission.link_share.is_some()
        || share_permission.link_share_access_level.is_some()
    {
        ids.as_slice()
    } else {
        &ids[..1]
    };
    edit_link_share(transaction, link_ids, share_permission).await?;

    if let Some(channels) = &share_permission.channel_share_permissions {
        edit_channel_share_permission(transaction, share_permission_id, channels).await?;
        edit_alias_channel_permissions(transaction, &ids[1..], channels).await?;
        entity_access_db_utils::update_entity_access_channel_share_permissions(
            transaction,
            thread_id,
            EntityType::EmailThread,
            channels,
        )
        .await?;
    }
    Ok(())
}

async fn edit_alias_channel_permissions(
    transaction: &mut Transaction<'_, Postgres>,
    alias_ids: &[&str],
    channels: &[UpdateChannelSharePermission],
) -> Result<(), sqlx::Error> {
    if alias_ids.is_empty() {
        return Ok(());
    }

    let mut removals = Vec::new();
    let mut channel_ids = Vec::new();
    let mut levels = Vec::new();
    for channel in channels {
        match channel.operation {
            UpdateOperation::Remove => removals.push(channel.channel_id.as_str()),
            UpdateOperation::Add | UpdateOperation::Replace => {
                channel_ids.push(channel.channel_id.as_str());
                levels.push(
                    channel
                        .access_level
                        .unwrap_or(AccessLevel::View)
                        .to_string(),
                );
            }
        }
    }

    if !removals.is_empty() {
        sqlx::query!(
            r#"
            DELETE FROM "ChannelSharePermission"
            WHERE share_permission_id = ANY($1) AND channel_id = ANY($2)
            "#,
            alias_ids as _,
            &removals as _,
        )
        .execute(transaction.as_mut())
        .await?;
    }

    if !channel_ids.is_empty() {
        // Only the primary row receives new grants. Existing aliases may
        // retain their grant up to the explicitly requested level.
        sqlx::query!(
            r#"
            UPDATE "ChannelSharePermission" csp
            SET access_level = requested.level::"AccessLevel"
            FROM unnest($2::text[], $3::text[]) AS requested(channel_id, level)
            WHERE csp.share_permission_id = ANY($1)
              AND csp.channel_id = requested.channel_id
              AND csp.access_level > requested.level::"AccessLevel"
            "#,
            alias_ids as _,
            &channel_ids as _,
            &levels,
        )
        .execute(transaction.as_mut())
        .await?;
    }
    Ok(())
}

#[cfg(test)]
mod test;
