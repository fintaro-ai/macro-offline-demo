//! The team service tells the feedback channel hook about creations and joins,
//! and never about agents.

use super::*;
use crate::domain::feedback_channel::{FeedbackChannelFuture, TeamFeedbackChannel};

#[derive(Debug, Clone, Default)]
struct RecordingFeedbackChannel {
    created: Arc<Mutex<Vec<(uuid::Uuid, String, String)>>>,
    joined: Arc<Mutex<Vec<(uuid::Uuid, String)>>>,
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
