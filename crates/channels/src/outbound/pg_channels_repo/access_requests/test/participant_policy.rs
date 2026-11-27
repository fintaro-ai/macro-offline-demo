use super::*;
use crate::domain::participant_policy::{
    ParticipantChange, ParticipantPolicy, ParticipantPolicyError, ParticipantPolicyPermit,
    PolicyFuture,
};

#[derive(Debug)]
struct SelectivePolicy;

impl ParticipantPolicy for SelectivePolicy {
    fn check<'a>(
        &'a self,
        channels: &'a [Uuid],
        change: ParticipantChange<'a>,
    ) -> PolicyFuture<'a, Result<ParticipantPolicyPermit, ParticipantPolicyError>> {
        Box::pin(async move {
            assert_eq!(channels, [PRIVATE]);
            assert!(
                matches!(change, ParticipantChange::JoinUser(requester) if requester == &user("outsider"))
            );
            Err(ParticipantPolicyError::Forbidden(
                "This request is outside the channel membership policy",
            ))
        })
    }

    fn manages_membership(&self, _: Uuid) -> PolicyFuture<'_, anyhow::Result<bool>> {
        Box::pin(async { Ok(true) })
    }
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../../../fixtures", scripts("channel_access_requests"))
)]
async fn a_refused_approval_leaves_the_request_pending(pool: PgPool) {
    let (service, events) = service(&pool);
    let service = service.with_participant_policy(Arc::new(SelectivePolicy));
    let request = service
        .request_access(user("outsider"), PRIVATE)
        .await
        .unwrap();
    events.take();

    let result = service
        .resolve_access_request(
            participant("member", PRIVATE),
            request.id,
            ChannelAccessDecision::Approve,
        )
        .await;
    assert!(matches!(
        result,
        Err(ChannelAccessRequestErr::PolicyForbidden(_))
    ));
    assert!(events.take().is_empty());
    assert!(!is_participant(&pool, PRIVATE, "outsider").await);
    assert_eq!(
        service
            .get_access_request(participant("member", PRIVATE), request.id)
            .await
            .unwrap()
            .status,
        ChannelAccessRequestStatus::Pending
    );

    let denied = service
        .resolve_access_request(
            participant("member", PRIVATE),
            request.id,
            ChannelAccessDecision::Deny,
        )
        .await
        .unwrap();
    assert_eq!(denied.status, ChannelAccessRequestStatus::Denied);
}

#[sqlx::test(
    migrator = "MACRO_DB_MIGRATIONS",
    fixtures(path = "../../../../../fixtures", scripts("channel_access_requests"))
)]
async fn only_the_marked_feedback_channel_is_committed(pool: PgPool) {
    use crate::domain::models::{ChannelType, CreateChannelRequest};
    let repo = PgChannelsRepo::new(pool.clone());
    let owner = user("owner");
    let team_id = Uuid::new_v4();
    sqlx::query!(
        "INSERT INTO team (id, name, owner_id) VALUES ($1, 'Customer', $2)",
        team_id,
        owner.as_ref()
    )
    .execute(&pool)
    .await
    .unwrap();

    let request = CreateChannelRequest {
        name: Some("Marked feedback".into()),
        channel_type: ChannelType::Private,
        team_id: None,
        auto_join_team: false,
        participants: Default::default(),
    };
    let first = repo
        .create_marked_feedback_channel(owner.clone(), team_id, request.clone())
        .await
        .unwrap()
        .unwrap();
    assert!(
        repo.create_marked_feedback_channel(owner, team_id, request)
            .await
            .unwrap()
            .is_none()
    );

    let channels =
        sqlx::query_scalar!("SELECT id FROM comms_channels WHERE name = 'Marked feedback'")
            .fetch_all(&pool)
            .await
            .unwrap();
    let marker = sqlx::query_scalar!(
        "SELECT feedback_channel_id FROM team WHERE id = $1",
        team_id
    )
    .fetch_one(&pool)
    .await
    .unwrap();
    assert_eq!(channels, [first.id]);
    assert_eq!(marker, Some(first.id));
}
