//! The team service tells the feedback channel hook about creations and joins,
//! and never about agents.

use super::*;
use crate::domain::feedback_channel::{FeedbackChannelFuture, TeamFeedbackChannel};

#[derive(Debug, Clone, Default)]
pub(super) struct RecordingFeedbackChannel {
    pub(super) created: Arc<Mutex<Vec<(uuid::Uuid, String, String)>>>,
    pub(super) joined: Arc<Mutex<Vec<(uuid::Uuid, String)>>>,
    pub(super) removed: Arc<Mutex<Vec<(uuid::Uuid, String)>>>,
    /// The channel `team_deleting` finds, if the team has one.
    pub(super) channel: Option<uuid::Uuid>,
    /// Everything the hook was told, in order.
    pub(super) log: Arc<Mutex<Vec<&'static str>>>,
    pub(super) deleted: Arc<Mutex<Vec<(uuid::Uuid, uuid::Uuid, String)>>>,
}

impl TeamFeedbackChannel for RecordingFeedbackChannel {
    fn team_created(
        &self,
        team_id: uuid::Uuid,
        team_name: String,
        owner: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_> {
        self.created
            .lock()
            .unwrap()
            .push((team_id, team_name, owner.as_ref().to_string()));
        Box::pin(async {})
    }

    fn member_joined(
        &self,
        team_id: uuid::Uuid,
        member: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_> {
        self.joined
            .lock()
            .unwrap()
            .push((team_id, member.as_ref().to_string()));
        Box::pin(async {})
    }

    fn member_removed(
        &self,
        team_id: uuid::Uuid,
        member: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_> {
        self.removed
            .lock()
            .unwrap()
            .push((team_id, member.as_ref().to_string()));
        Box::pin(async {})
    }

    fn team_deleting(&self, _: uuid::Uuid) -> FeedbackChannelFuture<'_, Option<uuid::Uuid>> {
        self.log.lock().unwrap().push("deleting");
        let channel = self.channel;
        Box::pin(async move { channel })
    }

    fn team_deleted(
        &self,
        team_id: uuid::Uuid,
        channel_id: uuid::Uuid,
        owner: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_> {
        self.log.lock().unwrap().push("deleted");
        self.deleted
            .lock()
            .unwrap()
            .push((team_id, channel_id, owner.as_ref().to_string()));
        Box::pin(async {})
    }
}

fn service(
    team_repository: MockTeamRepository,
    hook: &RecordingFeedbackChannel,
) -> impl TeamService {
    TeamServiceImpl::new(
        team_repository,
        MockCustomerRepository::default(),
        RecordingChannelService::default(),
        MockUserRolesAndPermissionsService::default(),
        Arc::new(MockNotificationIngress::new(HashSet::new())),
        NoOpCrmEnqueuer,
        NoOpTeamCrmSettingsRepository,
    )
    .with_feedback_channel(Arc::new(hook.clone()))
}

#[tokio::test]
async fn create_team_reports_the_new_team_to_the_hook() {
    let owner = MacroUserIdStr::parse_from_str("macro|creator@example.com").unwrap();
    let team_id = uuid::Uuid::from_u128(0xfe_0001);
    let mut team_repository =
        MockTeamRepository::new(Vec::new(), "Req", Arc::new(Mutex::new(Vec::new())));
    team_repository.created_team = Team::new(
        team_id,
        "Persisted".to_string(),
        "PERSISTED".to_string(),
        owner.clone().into_owned(),
        false,
        false,
    );
    let hook = RecordingFeedbackChannel::default();

    service(team_repository, &hook)
        .create_team(&owner, "Req", None, true)
        .await
        .unwrap();

    assert_eq!(
        *hook.created.lock().unwrap(),
        vec![(team_id, "Persisted".to_string(), owner.as_ref().to_string())]
    );
    assert!(hook.joined.lock().unwrap().is_empty());
}

#[tokio::test]
async fn a_failed_team_creation_is_not_reported() {
    let owner = MacroUserIdStr::parse_from_str("macro|creator@example.com").unwrap();
    let team_repository =
        MockTeamRepository::new(Vec::new(), "Req", Arc::new(Mutex::new(Vec::new())));
    let hook = RecordingFeedbackChannel::default();
    let service = TeamServiceImpl::new(
        team_repository,
        MockCustomerRepository::default(),
        RecordingChannelService {
            fail_create: true,
            ..Default::default()
        },
        MockUserRolesAndPermissionsService::default(),
        Arc::new(MockNotificationIngress::new(HashSet::new())),
        NoOpCrmEnqueuer,
        NoOpTeamCrmSettingsRepository,
    )
    .with_feedback_channel(Arc::new(hook.clone()));

    service
        .create_team(&owner, "Req", None, true)
        .await
        .unwrap_err();

    assert!(hook.created.lock().unwrap().is_empty());
}

#[tokio::test]
async fn domain_auto_join_reports_the_member_to_the_hook() {
    let team_id = uuid::Uuid::from_u128(0xfe_0002);
    let user_id = MacroUserIdStr::parse_from_str("macro|member@example.com").unwrap();
    let mut team_repository =
        MockTeamRepository::new(Vec::new(), "Acme", Arc::new(Mutex::new(Vec::new())));
    team_repository.team_id_for_domain = Some(team_id);
    team_repository.enterprise = true;
    team_repository.add_user_to_team_result = Some(make_team_member(
        team_id,
        "macro|member@example.com",
        TeamRole::Member,
    ));
    let hook = RecordingFeedbackChannel::default();

    service(team_repository, &hook)
        .try_join_team_by_domain(&user_id)
        .await
        .unwrap()
        .expect("user should have been auto-joined");

    assert_eq!(
        *hook.joined.lock().unwrap(),
        vec![(team_id, user_id.as_ref().to_string())]
    );
}

#[tokio::test]
async fn an_accepted_invite_reports_the_member_to_the_hook() {
    let team_id = uuid::Uuid::from_u128(45);
    let invite_id = uuid::Uuid::from_u128(450);
    let user_id = MacroUserIdStr::parse_from_str("macro|member@example.com").unwrap();
    let team_repository = make_enterprise_join_team_repository(team_id, invite_id, &user_id);
    let hook = RecordingFeedbackChannel::default();

    service(team_repository, &hook)
        .join_team(&invite_id, &user_id)
        .await
        .unwrap();

    assert_eq!(
        *hook.joined.lock().unwrap(),
        vec![(team_id, user_id.as_ref().to_string())]
    );
}

#[tokio::test]
async fn a_member_who_was_already_on_the_team_is_not_reported() {
    let team_id = uuid::Uuid::from_u128(0xfe_0003);
    let user_id = MacroUserIdStr::parse_from_str("macro|member@example.com").unwrap();
    let mut team_repository =
        MockTeamRepository::new(Vec::new(), "Acme", Arc::new(Mutex::new(Vec::new())));
    team_repository.team_id_for_domain = Some(team_id);
    team_repository.enterprise = true;
    team_repository.add_user_to_team_result = None;
    let hook = RecordingFeedbackChannel::default();

    service(team_repository, &hook)
        .try_join_team_by_domain(&user_id)
        .await
        .unwrap();

    assert!(hook.joined.lock().unwrap().is_empty());
}

#[tokio::test]
async fn an_agent_joining_the_team_is_never_reported() {
    let team_id = uuid::Uuid::from_u128(0xfe_0004);
    let admin_id = MacroUserIdStr::parse_from_str("macro|admin@example.com").unwrap();
    let agent_id = MacroUserIdStr::parse_from_str("macro|agent@example.com").unwrap();
    let mut team_repository =
        MockTeamRepository::new(Vec::new(), "Acme", Arc::new(Mutex::new(Vec::new())));
    team_repository.team_subscription_id = Some("sub_team".parse().unwrap());
    team_repository.team_payment_status = true;
    team_repository.add_user_to_team_result = Some(TeamMember {
        team_id,
        user_id: agent_id.clone().into_owned(),
        role: TeamRole::Member,
        plan: SeatPlan::Premium,
    });
    let hook = RecordingFeedbackChannel::default();

    service(team_repository, &hook)
        .add_team_agent(
            test_team_receipt::<AdminTeamRole>(team_id, &admin_id),
            &agent_id,
        )
        .await
        .unwrap();

    assert!(hook.joined.lock().unwrap().is_empty());
}

fn removal_repository(team_id: uuid::Uuid, member_id: &MacroUserIdStr<'_>) -> MockTeamRepository {
    let mut team_repository =
        MockTeamRepository::new(Vec::new(), "Acme", Arc::new(Mutex::new(Vec::new())));
    team_repository.removed_member = Some(TeamMember {
        team_id,
        user_id: member_id.clone().into_owned(),
        role: TeamRole::Member,
        plan: SeatPlan::Premium,
    });
    team_repository.enterprise = true;
    team_repository
}

#[tokio::test]
async fn removing_a_member_reports_them_to_the_hook() {
    let team_id = uuid::Uuid::from_u128(0xfe_0010);
    let admin_id = MacroUserIdStr::parse_from_str("macro|owner@example.com").unwrap();
    let member_id = MacroUserIdStr::parse_from_str("macro|member@example.com").unwrap();
    let hook = RecordingFeedbackChannel::default();

    service(removal_repository(team_id, &member_id), &hook)
        .remove_user_from_team(
            test_team_receipt::<AdminTeamRole>(team_id, &admin_id),
            &member_id,
        )
        .await
        .unwrap();

    assert_eq!(
        *hook.removed.lock().unwrap(),
        vec![(team_id, member_id.as_ref().to_string())]
    );
}

#[tokio::test]
async fn a_removal_that_is_rolled_back_is_not_reported() {
    let team_id = uuid::Uuid::from_u128(0xfe_0011);
    let admin_id = MacroUserIdStr::parse_from_str("macro|owner@example.com").unwrap();
    let member_id = MacroUserIdStr::parse_from_str("macro|member@example.com").unwrap();
    let hook = RecordingFeedbackChannel::default();
    let team_repository = removal_repository(team_id, &member_id);
    let rollbacks = team_repository.rollback_remove_calls.clone();
    let service = TeamServiceImpl::new(
        team_repository,
        MockCustomerRepository::default(),
        RecordingChannelService {
            fail_leave: true,
            ..Default::default()
        },
        MockUserRolesAndPermissionsService::default(),
        Arc::new(MockNotificationIngress::new(HashSet::new())),
        NoOpCrmEnqueuer,
        NoOpTeamCrmSettingsRepository,
    )
    .with_feedback_channel(Arc::new(hook.clone()));

    service
        .remove_user_from_team(
            test_team_receipt::<AdminTeamRole>(team_id, &admin_id),
            &member_id,
        )
        .await
        .unwrap_err();

    assert_eq!(*rollbacks.lock().unwrap(), 1);
    assert!(hook.removed.lock().unwrap().is_empty());
}

#[tokio::test]
async fn the_team_owner_cannot_be_removed_so_the_hook_never_hears_of_it() {
    let team_id = uuid::Uuid::from_u128(0xfe_0012);
    let owner_id = MacroUserIdStr::parse_from_str("macro|owner@example.com").unwrap();
    let hook = RecordingFeedbackChannel::default();
    let mut team_repository = removal_repository(team_id, &owner_id);
    team_repository.removed_member = None;

    let result = service(team_repository, &hook)
        .remove_user_from_team(
            test_team_receipt::<AdminTeamRole>(team_id, &owner_id),
            &owner_id,
        )
        .await;

    assert!(result.is_err());
    assert!(hook.removed.lock().unwrap().is_empty());
}
