use macro_db_migrator::MACRO_DB_MIGRATIONS;
use macro_user_id::user_id::MacroUserIdStr;
use sqlx::{Pool, Postgres};

use crate::domain::models::{ConsentDecision, ConsentPurpose, ConsentSource};
use crate::domain::ports::UserConsentRepo;
use crate::outbound::pg_user_consent_repo::PgUserConsentRepo;

fn decision(purpose: ConsentPurpose, granted: bool) -> ConsentDecision {
    ConsentDecision {
        purpose,
        granted,
        text_version: "v1".into(),
        app_version: "1.0.0".into(),
        client: "web".into(),
        source: ConsentSource::Leiste,
    }
}

#[allow(
    clippy::disallowed_methods,
    reason = "raw SQL to prove the trigger and to age rows"
)]
#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("consent_users"))
)]
async fn latest_follows_the_last_decision_and_rows_are_append_only(pool: Pool<Postgres>) {
    let repo = PgUserConsentRepo::new(pool.clone());
    let id = "macro|consent@example.com";
    let user = MacroUserIdStr::parse_from_str(id).unwrap();

    assert!(repo.user_exists(&user).await.unwrap());
    assert!(
        repo.latest(id, ConsentPurpose::Statistik)
            .await
            .unwrap()
            .is_none()
    );

    repo.append(&user, &decision(ConsentPurpose::Statistik, true))
        .await
        .unwrap();
    repo.append(&user, &decision(ConsentPurpose::Statistik, false))
        .await
        .unwrap();
    let latest = repo
        .latest(id, ConsentPurpose::Statistik)
        .await
        .unwrap()
        .unwrap();
    assert!(!latest.granted);
    assert!(
        repo.latest(id, ConsentPurpose::Heatmaps)
            .await
            .unwrap()
            .is_none()
    );

    let update = sqlx::query("UPDATE user_consent_event SET granted = true")
        .execute(&pool)
        .await;
    assert!(update.is_err(), "history must be append-only");
}

#[allow(
    clippy::disallowed_methods,
    reason = "raw SQL to prove the trigger and to age rows"
)]
#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("consent_users"))
)]
async fn purge_removes_old_history_but_keeps_the_latest_withdrawal(pool: Pool<Postgres>) {
    let repo = PgUserConsentRepo::new(pool.clone());
    let id = "macro|consent@example.com";
    let user = MacroUserIdStr::parse_from_str(id).unwrap();

    // Statistik: granted, then revoked four years ago. Heatmaps: still granted.
    repo.append(&user, &decision(ConsentPurpose::Statistik, true))
        .await
        .unwrap();
    repo.append(&user, &decision(ConsentPurpose::Statistik, false))
        .await
        .unwrap();
    repo.append(&user, &decision(ConsentPurpose::Heatmaps, true))
        .await
        .unwrap();
    sqlx::query("ALTER TABLE user_consent_event DISABLE TRIGGER user_consent_event_no_update")
        .execute(&pool)
        .await
        .unwrap();
    sqlx::query(
        "UPDATE user_consent_event SET created_at = now() - interval '4 years' + (CASE WHEN granted THEN interval '0' ELSE interval '1 day' END) WHERE purpose = 'statistik'",
    )
    .execute(&pool)
    .await
    .unwrap();

    assert_eq!(repo.purge_ended(3 * 365).await.unwrap(), 1);
    assert!(
        !repo
            .latest(id, ConsentPurpose::Statistik)
            .await
            .unwrap()
            .unwrap()
            .granted
    );
    assert!(
        repo.latest(id, ConsentPurpose::Heatmaps)
            .await
            .unwrap()
            .unwrap()
            .granted
    );

    // A revocation younger than the retention stays.
    repo.append(&user, &decision(ConsentPurpose::Heatmaps, false))
        .await
        .unwrap();
    assert_eq!(repo.purge_ended(3 * 365).await.unwrap(), 0);
}

#[allow(clippy::disallowed_methods, reason = "raw SQL to age rows")]
#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("consent_users"))
)]
async fn purge_removes_old_superseded_rows_but_keeps_the_latest(pool: Pool<Postgres>) {
    let repo = PgUserConsentRepo::new(pool.clone());
    let id = "macro|consent@example.com";
    let user = MacroUserIdStr::parse_from_str(id).unwrap();

    // Widerspruch given twice, both older than the retention: the older one
    // goes, the latest stays although it is old and still active.
    repo.append(&user, &decision(ConsentPurpose::Widerspruch, true))
        .await
        .unwrap();
    repo.append(&user, &decision(ConsentPurpose::Widerspruch, true))
        .await
        .unwrap();
    sqlx::query("ALTER TABLE user_consent_event DISABLE TRIGGER user_consent_event_no_update")
        .execute(&pool)
        .await
        .unwrap();
    sqlx::query("UPDATE user_consent_event SET created_at = now() - interval '4 years'")
        .execute(&pool)
        .await
        .unwrap();
    // Young history of another purpose stays, even behind a newer row.
    repo.append(&user, &decision(ConsentPurpose::Heatmaps, true))
        .await
        .unwrap();
    repo.append(&user, &decision(ConsentPurpose::Heatmaps, true))
        .await
        .unwrap();

    assert_eq!(repo.purge_ended(3 * 365).await.unwrap(), 1);
    assert!(
        repo.latest(id, ConsentPurpose::Widerspruch)
            .await
            .unwrap()
            .unwrap()
            .granted
    );
    let heatmaps: i64 =
        sqlx::query_scalar("SELECT count(*) FROM user_consent_event WHERE purpose = 'heatmaps'")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(heatmaps, 2);
    assert_eq!(repo.purge_ended(3 * 365).await.unwrap(), 0);
}
