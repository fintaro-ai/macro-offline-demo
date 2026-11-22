use macro_db_migrator::MACRO_DB_MIGRATIONS;

use super::*;

const TEAM1: Uuid = Uuid::from_u128(0x1111_1111_1111_1111_1111_1111_1111_1111);
const TEAM2: Uuid = Uuid::from_u128(0x2222_2222_2222_2222_2222_2222_2222_2222);

fn user(email: &str) -> MacroUserIdStr<'static> {
    MacroUserIdStr::try_from_email(email).unwrap()
}

async fn make_channel(pool: &PgPool) -> Uuid {
    let id = Uuid::now_v7();
    sqlx::query!(
        "INSERT INTO comms_channels (id, name, channel_type, owner_id) VALUES ($1, 'feedback', 'private', 'macro|user@user.com')",
        id
    )
    .execute(pool)
    .await
    .unwrap();
    id
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("teams"))
)]
async fn a_team_starts_without_a_feedback_channel(pool: PgPool) {
    let repo = FeedbackChannelRepositoryImpl::new(pool);

    assert_eq!(repo.feedback_channel_id(TEAM1).await.unwrap(), None);
    assert_eq!(
        repo.feedback_channel_id(Uuid::from_u128(1)).await.unwrap(),
        None
    );
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("teams"))
)]
async fn only_the_first_claim_wins(pool: PgPool) {
    let repo = FeedbackChannelRepositoryImpl::new(pool.clone());
    let first = make_channel(&pool).await;
    let second = make_channel(&pool).await;

    assert!(repo.claim_feedback_channel(TEAM1, first).await.unwrap());
    assert!(!repo.claim_feedback_channel(TEAM1, second).await.unwrap());

    assert_eq!(repo.feedback_channel_id(TEAM1).await.unwrap(), Some(first));
    // Another team is unaffected.
    assert_eq!(repo.feedback_channel_id(TEAM2).await.unwrap(), None);
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("teams"))
)]
async fn concurrent_claims_leave_exactly_one_winner(pool: PgPool) {
    let repo = FeedbackChannelRepositoryImpl::new(pool.clone());
    let channels = [
        make_channel(&pool).await,
        make_channel(&pool).await,
        make_channel(&pool).await,
        make_channel(&pool).await,
    ];

    let results = claim_concurrently(&repo, &channels).await;

    assert_eq!(results.iter().filter(|won| **won).count(), 1);
}

async fn claim_concurrently(repo: &FeedbackChannelRepositoryImpl, channels: &[Uuid]) -> Vec<bool> {
    let mut tasks = tokio::task::JoinSet::new();
    for channel in channels {
        let repo = repo.clone();
        let channel = *channel;
        tasks.spawn(async move { repo.claim_feedback_channel(TEAM1, channel).await.unwrap() });
    }
    tasks.join_all().await
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("teams"))
)]
async fn a_channel_can_belong_to_one_team_only(pool: PgPool) {
    let repo = FeedbackChannelRepositoryImpl::new(pool.clone());
    let channel = make_channel(&pool).await;

    assert!(repo.claim_feedback_channel(TEAM1, channel).await.unwrap());

    repo.claim_feedback_channel(TEAM2, channel)
        .await
        .unwrap_err();
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("teams"))
)]
async fn deleting_the_channel_clears_the_marker(pool: PgPool) {
    let repo = FeedbackChannelRepositoryImpl::new(pool.clone());
    let channel = make_channel(&pool).await;
    repo.claim_feedback_channel(TEAM1, channel).await.unwrap();

    sqlx::query!("DELETE FROM comms_channels WHERE id = $1", channel)
        .execute(&pool)
        .await
        .unwrap();

    assert_eq!(repo.feedback_channel_id(TEAM1).await.unwrap(), None);
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("teams"))
)]
async fn only_contacts_with_an_account_exist(pool: PgPool) {
    let repo = FeedbackChannelRepositoryImpl::new(pool);

    let existing = repo
        .existing_users(&[
            user("user@user.com"),
            user("nobody@user.com"),
            user("user2@user.com"),
        ])
        .await
        .unwrap();

    assert_eq!(
        existing,
        HashSet::from([user("user@user.com"), user("user2@user.com")])
    );
    assert!(repo.existing_users(&[]).await.unwrap().is_empty());
}
