use model_entity::EntityType;
use models_permissions::share_permission::access_level::AccessLevel;
use models_permissions::share_permission::channel_share_permission::{
    UpdateChannelSharePermission, UpdateOperation,
};
use models_permissions::share_permission::{
    LinkShare, SharePermissionV2, UpdateSharePermissionRequestV2,
};
use sqlx::{Pool, Postgres, Transaction};
use uuid::Uuid;

use super::*;
use crate::share_permission::create::create_share_permission;

#[derive(Debug, PartialEq)]
struct StoredSharePermission {
    link_share: Option<String>,
    link_share_access_level: Option<String>,
}

fn update_request(
    link_share: Option<Option<LinkShare>>,
    link_share_access_level: Option<Option<AccessLevel>>,
) -> UpdateSharePermissionRequestV2 {
    UpdateSharePermissionRequestV2 {
        link_share,
        link_share_access_level,
        team_share_access_level: None,
        channel_share_permissions: None,
    }
}

async fn get_stored_share_permission(
    transaction: &mut Transaction<'_, Postgres>,
    id: &str,
) -> anyhow::Result<StoredSharePermission> {
    Ok(sqlx::query_as!(
        StoredSharePermission,
        r#"
        SELECT
            "linkShare" as link_share,
            "linkShareAccessLevel"::text as link_share_access_level
        FROM "SharePermission"
        WHERE id = $1
        "#,
        id,
    )
    .fetch_one(transaction.as_mut())
    .await?)
}

async fn edit(
    transaction: &mut Transaction<'_, Postgres>,
    share_permission_id: &str,
    request: UpdateSharePermissionRequestV2,
) -> anyhow::Result<()> {
    edit_share_permission(
        transaction,
        &Uuid::nil(),
        EntityType::Document,
        share_permission_id,
        &request,
    )
    .await
}

#[sqlx::test]
async fn supplied_unvalidated_team_fields_reject_before_any_writes(
    pool: Pool<Postgres>,
) -> anyhow::Result<()> {
    let mut transaction = pool.begin().await?;
    let permission = create_share_permission(
        &mut transaction,
        &SharePermissionV2::new_document_share_permission(None, None),
    )
    .await?;
    let before = get_stored_share_permission(&mut transaction, &permission.id).await?;
    for level in [None, Some(AccessLevel::View), Some(AccessLevel::Owner)] {
        let mut request = update_request(Some(Some(LinkShare::Team)), None);
        request.team_share_access_level = Some(level);
        assert!(
            edit(&mut transaction, &permission.id, request.clone())
                .await
                .is_err()
        );
        assert!(
            edit_thread_permission(&mut transaction, &Uuid::nil(), &permission.id, &request)
                .await
                .is_err()
        );
        assert_eq!(
            get_stored_share_permission(&mut transaction, &permission.id).await?,
            before
        );
    }
    Ok(())
}

#[sqlx::test]
async fn edit_share_permission_preserves_update_field_semantics(
    pool: Pool<Postgres>,
) -> anyhow::Result<()> {
    let mut transaction = pool.begin().await?;
    let permission = create_share_permission(
        &mut transaction,
        &SharePermissionV2 {
            id: String::new(),
            link_share: Some(LinkShare::Public),
            link_share_access_level: Some(AccessLevel::Edit),
            team_share_access_level: None,
            owner: String::new(),
            channel_share_permissions: None,
        },
    )
    .await?;

    let serialized_omitted_request = serde_json::to_value(update_request(None, None))?;
    let omitted_request: UpdateSharePermissionRequestV2 =
        serde_json::from_value(serialized_omitted_request)?;
    assert_eq!(omitted_request.link_share, None);
    assert_eq!(omitted_request.link_share_access_level, None);

    edit(&mut transaction, &permission.id, omitted_request).await?;
    assert_eq!(
        get_stored_share_permission(&mut transaction, &permission.id).await?,
        StoredSharePermission {
            link_share: Some("PUBLIC".to_string()),
            link_share_access_level: Some("edit".to_string()),
        }
    );

    edit(
        &mut transaction,
        &permission.id,
        update_request(None, Some(None)),
    )
    .await?;
    assert_eq!(
        get_stored_share_permission(&mut transaction, &permission.id).await?,
        StoredSharePermission {
            link_share: Some("PUBLIC".to_string()),
            link_share_access_level: Some("view".to_string()),
        }
    );

    edit(
        &mut transaction,
        &permission.id,
        update_request(None, Some(Some(AccessLevel::Comment))),
    )
    .await?;
    assert_eq!(
        get_stored_share_permission(&mut transaction, &permission.id).await?,
        StoredSharePermission {
            link_share: Some("PUBLIC".to_string()),
            link_share_access_level: Some("comment".to_string()),
        }
    );

    edit(
        &mut transaction,
        &permission.id,
        update_request(Some(Some(LinkShare::Team)), Some(Some(AccessLevel::Edit))),
    )
    .await?;
    assert_eq!(
        get_stored_share_permission(&mut transaction, &permission.id).await?,
        StoredSharePermission {
            link_share: Some("TEAM".to_string()),
            link_share_access_level: Some("edit".to_string()),
        }
    );

    edit(
        &mut transaction,
        &permission.id,
        update_request(Some(Some(LinkShare::Public)), None),
    )
    .await?;
    assert_eq!(
        get_stored_share_permission(&mut transaction, &permission.id).await?,
        StoredSharePermission {
            link_share: Some("PUBLIC".to_string()),
            link_share_access_level: Some("view".to_string()),
        }
    );

    edit(
        &mut transaction,
        &permission.id,
        update_request(Some(None), Some(Some(AccessLevel::Owner))),
    )
    .await?;
    assert_eq!(
        get_stored_share_permission(&mut transaction, &permission.id).await?,
        StoredSharePermission {
            link_share: None,
            link_share_access_level: None,
        }
    );

    edit(
        &mut transaction,
        &permission.id,
        update_request(None, Some(Some(AccessLevel::Edit))),
    )
    .await?;
    assert_eq!(
        get_stored_share_permission(&mut transaction, &permission.id).await?,
        StoredSharePermission {
            link_share: None,
            link_share_access_level: None,
        }
    );

    edit(
        &mut transaction,
        &permission.id,
        update_request(Some(Some(LinkShare::Team)), Some(None)),
    )
    .await?;
    assert_eq!(
        get_stored_share_permission(&mut transaction, &permission.id).await?,
        StoredSharePermission {
            link_share: Some("TEAM".to_string()),
            link_share_access_level: Some("view".to_string()),
        }
    );

    Ok(())
}

#[sqlx::test]
async fn thread_link_and_channel_changes_cover_existing_aliases(
    pool: Pool<Postgres>,
) -> anyhow::Result<()> {
    let mut transaction = pool.begin().await?;
    let thread_id = Uuid::parse_str("abcdef01-2345-6789-abcd-ef0123456789")?;
    let canonical = create_share_permission(
        &mut transaction,
        &SharePermissionV2::new_document_share_permission(None, None),
    )
    .await?;
    let old = create_share_permission(
        &mut transaction,
        &SharePermissionV2 {
            link_share: Some(LinkShare::Public),
            link_share_access_level: Some(AccessLevel::Edit),
            ..SharePermissionV2::new_document_share_permission(None, None)
        },
    )
    .await?;

    for (key, permission_id) in [
        (thread_id.to_string(), canonical.id.as_str()),
        (
            "ABcdef0123456789abcdef0123456789".to_string(),
            old.id.as_str(),
        ),
    ] {
        sqlx::query!(
            r#"INSERT INTO "EmailThreadPermission" ("threadId", "sharePermissionId", "userId")
               VALUES ($1, $2, 'macro|owner@example.com')"#,
            key,
            permission_id,
        )
        .execute(transaction.as_mut())
        .await?;
    }

    let channel_id = "99fba06d-4565-4670-ace2-51e14d409ca6";
    sqlx::query!(
        r#"INSERT INTO "ChannelSharePermission" (share_permission_id, channel_id, access_level)
           VALUES ($1, $2, 'edit')"#,
        old.id,
        channel_id,
    )
    .execute(transaction.as_mut())
    .await?;

    let mut downgrade = update_request(None, Some(Some(AccessLevel::View)));
    downgrade.channel_share_permissions = Some(vec![UpdateChannelSharePermission {
        channel_id: channel_id.to_string(),
        operation: UpdateOperation::Replace,
        access_level: Some(AccessLevel::View),
    }]);
    edit_thread_permission(&mut transaction, &thread_id, &canonical.id, &downgrade).await?;
    assert_eq!(
        get_stored_share_permission(&mut transaction, &old.id).await?,
        StoredSharePermission {
            link_share: Some("PUBLIC".to_string()),
            link_share_access_level: Some("view".to_string()),
        }
    );
    let channel_levels = sqlx::query_scalar!(
        r#"SELECT access_level::text AS "level!"
           FROM "ChannelSharePermission" WHERE share_permission_id = $1 AND channel_id = $2"#,
        old.id,
        channel_id,
    )
    .fetch_all(transaction.as_mut())
    .await?;
    assert_eq!(channel_levels, ["view"]);
    let projected_levels = sqlx::query_scalar!(
        r#"SELECT access_level::text AS "level!"
           FROM entity_access WHERE entity_id = $1 AND entity_type = 'email_thread'
             AND source_id = $2 AND source_type = 'channel'"#,
        thread_id,
        channel_id,
    )
    .fetch_all(transaction.as_mut())
    .await?;
    assert_eq!(projected_levels, ["view"]);

    let mut revoke = update_request(Some(None), None);
    revoke.channel_share_permissions = Some(vec![UpdateChannelSharePermission {
        channel_id: channel_id.to_string(),
        operation: UpdateOperation::Remove,
        access_level: None,
    }]);
    edit_thread_permission(&mut transaction, &thread_id, &canonical.id, &revoke).await?;
    assert_eq!(
        get_stored_share_permission(&mut transaction, &old.id).await?,
        StoredSharePermission {
            link_share: None,
            link_share_access_level: None
        }
    );
    for permission_id in [&canonical.id, &old.id] {
        let channel_count = sqlx::query_scalar!(
            r#"SELECT count(*) AS "count!"
               FROM "ChannelSharePermission" WHERE share_permission_id = $1 AND channel_id = $2"#,
            permission_id,
            channel_id,
        )
        .fetch_one(transaction.as_mut())
        .await?;
        assert_eq!(channel_count, 0);
    }
    let projected_count = sqlx::query_scalar!(
        r#"SELECT count(*) AS "count!"
           FROM entity_access WHERE entity_id = $1 AND entity_type = 'email_thread'
             AND source_id = $2 AND source_type = 'channel'"#,
        thread_id,
        channel_id,
    )
    .fetch_one(transaction.as_mut())
    .await?;
    assert_eq!(projected_count, 0);
    Ok(())
}
