use macro_db_migrator::MACRO_DB_MIGRATIONS;
use sqlx::{Pool, Postgres};

use super::*;

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../fixtures", scripts("team_link_share"))
)]
async fn get_team_default_link_share_returns_the_team_preference(
    pool: Pool<Postgres>,
) -> anyhow::Result<()> {
    // Note: `team_user` has a unique constraint on `user_id`, so the defensive
    // multi-team tie-break in the query cannot be exercised with fixtures.
    assert_eq!(
        get_team_default_link_share(&pool, "macro|team-scope@user.com").await?,
        Some(TeamLinkShareDefault(Some(LinkShare::Team)))
    );
    assert_eq!(
        get_team_default_link_share(&pool, "macro|public-scope@user.com").await?,
        Some(TeamLinkShareDefault(Some(LinkShare::Public)))
    );
    assert_eq!(
        get_team_default_link_share(&pool, "macro|off-scope@user.com").await?,
        Some(TeamLinkShareDefault(None))
    );

    Ok(())
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../fixtures", scripts("team_link_share"))
)]
async fn get_team_default_link_share_returns_none_without_a_team(
    pool: Pool<Postgres>,
) -> anyhow::Result<()> {
    assert_eq!(
        get_team_default_link_share(&pool, "macro|no-team@user.com").await?,
        None
    );
    assert_eq!(
        get_team_default_link_share(&pool, "macro|unknown@user.com").await?,
        None
    );

    Ok(())
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../fixtures", scripts("team_share"))
)]
async fn get_share_permission_id_returns_initiative_share_permission(
    pool: Pool<Postgres>,
) -> anyhow::Result<()> {
    assert_eq!(
        get_share_permission_id(&pool, "20000000-0000-0000-0000-000000000007", "initiative")
            .await?,
        "initiative"
    );
    Ok(())
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn get_share_permission_id_rejects_unsupported_item_type(
    pool: Pool<Postgres>,
) -> anyhow::Result<()> {
    let error = get_share_permission_id(&pool, "20000000-0000-0000-0000-000000000007", "reminder")
        .await
        .unwrap_err();
    assert_eq!(error.to_string(), "unsupported item type reminder");
    Ok(())
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn sql_thread_uuid_matches_rust(pool: Pool<Postgres>) -> anyhow::Result<()> {
    for key in [
        "abcdef01-2345-6789-abcd-ef0123456789",
        "ABcdef0123456789abcdef0123456789",
        "{abcdef01-2345-6789-abcd-ef0123456789}",
        "urn:uuid:abCdef01-2345-6789-abcd-ef0123456789",
        "URN:UUID:abcdef01-2345-6789-abcd-ef0123456789",
        "Urn:Uuid:abcdef01-2345-6789-abcd-ef0123456789",
        "{abcdef0123456789abcdef0123456789}",
        "urn:uuid:abcdef0123456789abcdef0123456789",
        "abcd-ef01-2345-6789-abcd-ef01-2345-6789",
        "abcdef01-2345-6789-abcd-ef0123456789\n",
        "abcdef01-2345-6789-abcd-ef012345678g",
        " ä ",
        "",
    ] {
        let parsed = sqlx::query_scalar!("SELECT macro_try_parse_thread_uuid($1)", key)
            .fetch_one(&pool)
            .await?;
        assert_eq!(parsed, macro_uuid::string_to_uuid(key).ok(), "{key:?}");
    }
    Ok(())
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn ensuring_thread_sharing_reuses_preferred_alias(
    pool: Pool<Postgres>,
) -> anyhow::Result<()> {
    let mut transaction = pool.begin().await?;
    let thread_id = macro_uuid::string_to_uuid("abcdef01-2345-6789-abcd-ef0123456789")?;
    sqlx::query!(
        r#"
        INSERT INTO "SharePermission" (id, "createdAt") VALUES
          ('oldest', '2026-01-01'), ('newer', '2026-02-01'), ('canonical', '2026-03-01')
        "#,
    )
    .execute(transaction.as_mut())
    .await?;
    sqlx::query!(
        r#"
        INSERT INTO "EmailThreadPermission" ("threadId", "sharePermissionId", "userId")
        VALUES ('{ABCDEF01-2345-6789-ABCD-EF0123456789}', 'oldest', 'macro|owner@example.com'),
               ('abcdef0123456789abcdef0123456789', 'newer', 'macro|owner@example.com')
        "#,
    )
    .execute(transaction.as_mut())
    .await?;
    assert_eq!(thread::ensure(&mut transaction, thread_id).await?, "oldest");

    sqlx::query!(
        r#"
        INSERT INTO "EmailThreadPermission" ("threadId", "sharePermissionId", "userId")
        VALUES ($1, 'canonical', 'macro|owner@example.com')
        "#,
        thread_id.to_string(),
    )
    .execute(transaction.as_mut())
    .await?;
    assert_eq!(
        thread::ensure(&mut transaction, thread_id).await?,
        "canonical"
    );
    assert_eq!(
        thread::permission_ids(transaction.as_mut(), thread_id, None).await?,
        ["canonical", "oldest", "newer"]
    );
    Ok(())
}
