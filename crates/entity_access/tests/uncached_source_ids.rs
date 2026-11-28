//! An access check that must not decide on a cached list. The compiled library
//! has its cache on, unlike the crate's unit tests. Every test uses its own ids
//! because that cache is shared by the whole test binary.

use std::time::Duration;

use entity_access::{
    domain::ports::AccessRepository,
    outbound::{PgAccessRepository, get_user_source_ids},
};
use macro_user_id::{lowercased::Lowercase, user_id::MacroUserId};
use sqlx::PgPool;

async fn fresh_check(pool: &PgPool, user: &MacroUserId<Lowercase<'_>>) -> anyhow::Result<()> {
    PgAccessRepository::uncached(pool.clone())
        .get_document_access("7e000000-0000-0000-0000-0000000000d0", Some(user))
        .await
        .map_err(|error| anyhow::anyhow!("fresh check: {error}"))?;
    Ok(())
}

#[sqlx::test(migrator = "macro_db_migrator::MACRO_DB_MIGRATIONS")]
async fn a_hanging_fresh_check_leaves_cached_lookups_answering(pool: PgPool) -> anyhow::Result<()> {
    let slow = MacroUserId::parse_from_str("macro|fresh-slow@example.test")?.lowercase();
    let cached = MacroUserId::parse_from_str("macro|fresh-cached@example.test")?.lowercase();
    get_user_source_ids(&pool, Some(&cached)).await?;

    let mut lock = pool.begin().await?;
    sqlx::raw_sql("LOCK TABLE team_user IN ACCESS EXCLUSIVE MODE")
        .execute(&mut *lock)
        .await?;
    let check = tokio::spawn({
        let pool = pool.clone();
        async move { fresh_check(&pool, &slow).await }
    });
    tokio::time::sleep(Duration::from_millis(500)).await;
    assert!(
        !check.is_finished(),
        "the fresh check waits for the database"
    );

    let hit = tokio::time::timeout(
        Duration::from_millis(500),
        get_user_source_ids(&pool, Some(&cached)),
    )
    .await;
    lock.rollback().await?;
    check.await??;

    assert!(
        hit.is_ok(),
        "a cached lookup waited for another user's check"
    );
    Ok(())
}

#[sqlx::test(migrator = "macro_db_migrator::MACRO_DB_MIGRATIONS")]
async fn a_fresh_check_leaves_the_cache_as_it_was(pool: PgPool) -> anyhow::Result<()> {
    const TEAM: &str = "7e000000-0000-0000-0000-000000000002";
    let user = MacroUserId::parse_from_str("macro|fresh-cache@example.test")?.lowercase();
    sqlx::raw_sql(
        r#"
        BEGIN;
        SET LOCAL session_replication_role = 'replica';
        INSERT INTO team_user (user_id, team_id, team_role)
        VALUES ('macro|fresh-cache@example.test', '7e000000-0000-0000-0000-000000000002', 'member');
        COMMIT;
        "#,
    )
    .execute(&pool)
    .await?;
    let before = get_user_source_ids(&pool, Some(&user)).await?;
    assert!(before.0.contains(&TEAM.to_string()));

    sqlx::raw_sql("DELETE FROM team_user WHERE user_id = 'macro|fresh-cache@example.test'")
        .execute(&pool)
        .await?;
    fresh_check(&pool, &user).await?;

    let after = get_user_source_ids(&pool, Some(&user)).await?;
    assert_eq!(after.0, before.0, "the check wrote into the cache");
    Ok(())
}

#[sqlx::test(migrator = "macro_db_migrator::MACRO_DB_MIGRATIONS")]
async fn a_fresh_check_decides_on_the_current_list(pool: PgPool) -> anyhow::Result<()> {
    const DOCUMENT: &str = "7e000000-0000-0000-0000-0000000000d1";
    let user = MacroUserId::parse_from_str("macro|fresh-decides@example.test")?.lowercase();
    sqlx::raw_sql(
        r#"
        BEGIN;
        SET LOCAL session_replication_role = 'replica';
        INSERT INTO team_user (user_id, team_id, team_role)
        VALUES ('macro|fresh-decides@example.test', '7e000000-0000-0000-0000-000000000003', 'member');
        INSERT INTO entity_access (entity_id, entity_type, source_id, source_type, access_level)
        VALUES ('7e000000-0000-0000-0000-0000000000d1', 'document',
                '7e000000-0000-0000-0000-000000000003', 'team', 'edit');
        COMMIT;
        "#,
    )
    .execute(&pool)
    .await?;
    let cached = PgAccessRepository::new(pool.clone());
    let uncached = PgAccessRepository::uncached(pool.clone());
    assert!(
        cached
            .get_document_access(DOCUMENT, Some(&user))
            .await?
            .is_some()
    );

    sqlx::raw_sql("DELETE FROM team_user WHERE user_id = 'macro|fresh-decides@example.test'")
        .execute(&pool)
        .await?;

    assert!(
        uncached
            .get_document_access(DOCUMENT, Some(&user))
            .await?
            .is_none()
    );
    assert!(
        cached
            .get_document_access(DOCUMENT, Some(&user))
            .await?
            .is_some(),
        "the cache was not on, so this test proves nothing"
    );
    Ok(())
}
