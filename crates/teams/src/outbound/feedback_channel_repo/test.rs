use macro_db_migrator::MACRO_DB_MIGRATIONS;

use super::*;
use crate::domain::owned_entity_cleanup::ClearedTeam;
use crate::{domain::team_repo::TeamRepository, outbound::team_repo::TeamRepositoryImpl};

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
async fn feedback_admission_holds_team_membership_until_the_channel_write_finishes(pool: PgPool) {
    let repo = FeedbackChannelRepositoryImpl::new(pool.clone());
    let user_id = sqlx::query_scalar!(
        "SELECT user_id FROM team_user WHERE team_id = $1 AND team_role = 'member'",
        TEAM1
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    let (accounts, permit) = repo
        .team_accounts(std::slice::from_ref(&user_id))
        .await
        .unwrap();
    assert_eq!(accounts.get(&user_id).unwrap().team_id, TEAM1);

    let concurrent_change = sqlx::query_scalar!(
        "SELECT user_id FROM team_user WHERE user_id = $1 FOR UPDATE NOWAIT",
        user_id
    )
    .fetch_one(&pool)
    .await
    .unwrap_err();
    assert_eq!(
        concurrent_change
            .as_database_error()
            .and_then(|error| error.code())
            .as_deref(),
        Some("55P03")
    );

    let channel = make_channel(&pool).await;
    repo.claim_feedback_channel(TEAM2, channel).await.unwrap();
    let member = MacroUserIdStr::try_from(user_id.clone()).unwrap();
    let write_pool = pool.clone();
    permit.persist(async move {
        sqlx::query!("INSERT INTO comms_channel_participants (channel_id, user_id, role) VALUES ($1, $2, 'member')", channel, user_id)
            .execute(&write_pool).await?;
        Ok(())
    }, anyhow::Error::from).await.unwrap();

    let team_store = TeamRepositoryImpl::new(pool.clone());
    let removed = team_store
        .remove_user_from_team(&TEAM1, &member)
        .await
        .unwrap();
    assert_eq!(removed.feedback_memberships.unwrap().channel_ids, [channel]);
    let active = sqlx::query_scalar!(
        "SELECT channel_id FROM comms_channel_participants WHERE user_id = $1 AND left_at IS NULL",
        member.as_ref()
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert!(active.is_empty());
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("teams"))
)]
async fn feedback_memberships_are_revoked_with_team_removal_and_restored_on_compensation(
    pool: PgPool,
) {
    let team_store = TeamRepositoryImpl::new(pool.clone());
    let feedback_store = FeedbackChannelRepositoryImpl::new(pool.clone());
    let user_id = sqlx::query_scalar!(
        "SELECT user_id FROM team_user WHERE team_id = $1 AND team_role = 'member'",
        TEAM1
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    let member = MacroUserIdStr::try_from(user_id).unwrap();
    let own_feedback = make_channel(&pool).await;
    let other_feedback = make_channel(&pool).await;
    let regular = make_channel(&pool).await;
    feedback_store
        .claim_feedback_channel(TEAM1, own_feedback)
        .await
        .unwrap();
    feedback_store
        .claim_feedback_channel(TEAM2, other_feedback)
        .await
        .unwrap();
    for channel in [own_feedback, other_feedback, regular] {
        sqlx::query!("INSERT INTO comms_channel_participants (channel_id, user_id, role) VALUES ($1, $2, 'member')", channel, member.as_ref())
            .execute(&pool).await.unwrap();
    }

    let removed = team_store
        .remove_user_from_team(&TEAM1, &member)
        .await
        .unwrap();
    let revoked = removed.feedback_memberships.as_ref().unwrap();
    assert_eq!(
        revoked.channel_ids.iter().copied().collect::<HashSet<_>>(),
        HashSet::from([own_feedback, other_feedback])
    );
    let active = sqlx::query_scalar!(
        "SELECT channel_id FROM comms_channel_participants WHERE user_id = $1 AND left_at IS NULL",
        member.as_ref()
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(active, [regular]);

    team_store
        .rollback_remove_user_from_team(&removed, false)
        .await
        .unwrap();
    let active = sqlx::query_scalar!(
        "SELECT channel_id FROM comms_channel_participants WHERE user_id = $1 AND left_at IS NULL",
        member.as_ref()
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert_eq!(
        active.into_iter().collect::<HashSet<_>>(),
        HashSet::from([own_feedback, other_feedback, regular])
    );
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../fixtures", scripts("teams"))
)]
async fn deleting_a_team_deletes_its_feedback_channel_and_revokes_other_feedback_access(
    pool: PgPool,
) {
    let team_store = TeamRepositoryImpl::new(pool.clone());
    let feedback_store = FeedbackChannelRepositoryImpl::new(pool.clone());
    let member = sqlx::query_scalar!(
        "SELECT user_id FROM team_user WHERE team_id = $1 AND team_role = 'member'",
        TEAM1
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    let own_feedback = make_channel(&pool).await;
    let other_feedback = make_channel(&pool).await;
    feedback_store
        .claim_feedback_channel(TEAM1, own_feedback)
        .await
        .unwrap();
    feedback_store
        .claim_feedback_channel(TEAM2, other_feedback)
        .await
        .unwrap();
    for channel in [own_feedback, other_feedback] {
        sqlx::query!("INSERT INTO comms_channel_participants (channel_id, user_id, role) VALUES ($1, $2, 'member')", channel, member)
            .execute(&pool).await.unwrap();
    }

    let deleted = team_store
        .delete_team(&ClearedTeam::assume_cleared(TEAM1, Vec::new()))
        .await
        .unwrap();
    assert_eq!(deleted.channel_id, Some(own_feedback));
    let member = MacroUserIdStr::try_from(member).unwrap();
    assert_eq!(deleted.participant_ids, [member.clone()]);
    assert_eq!(deleted.revoked, [(member.clone(), other_feedback)]);

    let own_channel =
        sqlx::query_scalar!("SELECT id FROM comms_channels WHERE id = $1", own_feedback)
            .fetch_optional(&pool)
            .await
            .unwrap();
    assert_eq!(own_channel, None);
    let active = sqlx::query_scalar!(
        "SELECT channel_id FROM comms_channel_participants WHERE user_id = $1 AND left_at IS NULL",
        member.as_ref()
    )
    .fetch_all(&pool)
    .await
    .unwrap();
    assert!(active.is_empty());
    assert_eq!(
        feedback_store.feedback_channel_id(TEAM2).await.unwrap(),
        Some(other_feedback)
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

impl FeedbackChannelRepositoryImpl {
    #[tracing::instrument(skip(self), err)]
    async fn claim_feedback_channel(
        &self,
        team_id: Uuid,
        channel_id: Uuid,
    ) -> Result<bool, anyhow::Error> {
        let claimed = sqlx::query!(
            r#"
            UPDATE team
            SET feedback_channel_id = $2
            WHERE id = $1 AND feedback_channel_id IS NULL
            "#,
            team_id,
            channel_id
        )
        .execute(&self.pool)
        .await?;
        Ok(claimed.rows_affected() == 1)
    }
}
