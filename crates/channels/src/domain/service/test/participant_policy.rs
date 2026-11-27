use super::*;
use crate::domain::participant_policy::{
    ParticipantChange, ParticipantPolicyError, ParticipantPolicyPermit, PolicyFuture,
};

#[derive(Debug)]
struct FeedbackPolicy;

impl ParticipantPolicy for FeedbackPolicy {
    fn check<'a>(
        &'a self,
        _channels: &'a [Uuid],
        change: ParticipantChange<'a>,
    ) -> PolicyFuture<'a, Result<ParticipantPolicyPermit, ParticipantPolicyError>> {
        Box::pin(async move {
            if matches!(
                change,
                ParticipantChange::ModifyChannel | ParticipantChange::JoinUser(_)
            ) {
                return Err(ParticipantPolicyError::Forbidden(
                    "feedback channel lifecycle is protected",
                ));
            }
            Ok(ParticipantPolicyPermit::default())
        })
    }

    fn manages_membership(&self, _channel_id: Uuid) -> PolicyFuture<'_, anyhow::Result<bool>> {
        Box::pin(async { Ok(true) })
    }
}

#[tokio::test]
async fn participant_can_leave_a_two_person_feedback_channel() {
    let channel_id = Uuid::new_v4();
    let repo = FakeMutationRepo::new(channel_id, "macro|owner@example.com");
    repo.state.lock().unwrap().participants[1].user_id = "macro|recipient@example.com".into();
    let service = mutation_service(
        repo.clone(),
        FakeEvents::default(),
        FakeReferenceSharing::default(),
    )
    .with_participant_policy(Arc::new(FeedbackPolicy));

    service
        .leave_channel(sender("macro|recipient@example.com"), channel_id)
        .await
        .unwrap();

    assert_eq!(
        repo.state.lock().unwrap().removed_participants,
        ["macro|recipient@example.com"]
    );
}

#[tokio::test]
async fn feedback_lifecycle_is_protected_independently_of_channel_role() {
    let channel_id = Uuid::new_v4();
    let owner = "macro|owner@example.com";
    let repo = FakeMutationRepo::new(channel_id, owner);
    let events = FakeEvents::default();
    let service = mutation_service(
        repo.clone(),
        events.clone(),
        FakeReferenceSharing::default(),
    )
    .with_participant_policy(Arc::new(FeedbackPolicy));

    for request in [
        PatchChannelRequest {
            channel_name: Some("Renamed".into()),
            convert_to_team_channel: None,
            auto_join_team: None,
        },
        PatchChannelRequest {
            channel_name: None,
            convert_to_team_channel: Some(true),
            auto_join_team: None,
        },
    ] {
        assert!(matches!(
            service
                .patch_channel(patch_receipt(owner, channel_id, AccessRole::Owner), request)
                .await,
            Err(ChannelMutationErr::Forbidden(_))
        ));
    }

    assert!(matches!(
        service.delete_channel(sender(owner), channel_id).await,
        Err(ChannelMutationErr::Forbidden(_))
    ));
    {
        let state = repo.state.lock().unwrap();
        assert!(state.channel_patches.is_empty());
        assert!(state.deleted_channels.is_empty());
    }

    let participant = macro_id("macro|participant@example.com");
    service
        .notify_feedback_channel_deleted(macro_id(owner), channel_id, vec![participant.clone()])
        .await;
    assert!(matches!(events.events.lock().unwrap().as_slice(),
        [ChannelEvent::ChannelDeleted { channel_id: id, participant_user_ids, .. }]
            if *id == channel_id && participant_user_ids == &vec![participant]));
}

#[tokio::test]
async fn joining_by_link_checks_the_policy_before_changing_membership() {
    let channel_id = Uuid::new_v4();
    let join_code = Uuid::new_v4();
    let repo = FakeMutationRepo::new(channel_id, "macro|owner@example.com");
    repo.state.lock().unwrap().join_code = Some(join_code);
    let service = mutation_service(
        repo.clone(),
        FakeEvents::default(),
        FakeReferenceSharing::default(),
    )
    .with_participant_policy(Arc::new(FeedbackPolicy));

    let result = service
        .join_channel_by_code(sender("macro|prospective@example.com"), join_code)
        .await;
    assert!(matches!(result, Err(ChannelMutationErr::Forbidden(_))));
    assert_eq!(repo.state.lock().unwrap().participant_additions, 0);
}

#[tokio::test]
async fn manual_admission_adds_the_operator_agent_as_a_user_participant() {
    let channel_id = Uuid::new_v4();
    let owner = "macro|owner@example.com";
    let repo = FakeMutationRepo::new(channel_id, owner);
    let service = mutation_service(
        repo.clone(),
        FakeEvents::default(),
        FakeReferenceSharing::default(),
    )
    .with_participant_policy(Arc::new(FeedbackPolicy));
    let agent = macro_id("macro|operator-agent@example.com");

    service
        .add_participants(
            sender(owner),
            channel_id,
            AddParticipantsRequest {
                participants: HashSet::from([agent.clone()]),
            },
        )
        .await
        .unwrap();

    assert!(
        repo.state
            .lock()
            .unwrap()
            .participants
            .iter()
            .any(|participant| participant.user_id == agent.as_ref()
                && participant.role == ParticipantRole::Member)
    );
}

#[tokio::test]
async fn cancelling_the_request_keeps_the_permit_until_the_membership_write_finishes() {
    struct Guard(Option<tokio::sync::oneshot::Sender<()>>);
    impl Drop for Guard {
        fn drop(&mut self) {
            if let Some(sender) = self.0.take() {
                let _ = sender.send(());
            }
        }
    }

    let (started, writing) = tokio::sync::oneshot::channel();
    let (finish, waiting) = tokio::sync::oneshot::channel();
    let (release, mut released) = tokio::sync::oneshot::channel();
    let permit = ParticipantPolicyPermit::holding(Guard(Some(release)));
    let request = tokio::spawn(permit.persist(
        async move {
            started.send(()).unwrap();
            waiting.await.unwrap();
            Ok(())
        },
        anyhow::Error::from,
    ));
    writing.await.unwrap();
    request.abort();
    assert!(request.await.unwrap_err().is_cancelled());
    assert!(matches!(
        released.try_recv(),
        Err(tokio::sync::oneshot::error::TryRecvError::Empty)
    ));
    finish.send(()).unwrap();
    released.await.unwrap();
}
