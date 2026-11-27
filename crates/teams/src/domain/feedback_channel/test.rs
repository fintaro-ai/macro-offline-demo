use std::{
    collections::{HashMap, HashSet},
    future::Future,
    sync::{Arc, Mutex},
};

use channels::domain::{
    models::{
        AttachmentEntityReference, ChannelAttachmentType, ChannelParticipant,
        CreateChannelResponse, RemoveParticipantsRequest,
    },
    ports::{ChannelAttachmentsPage, ChannelMessagesErr, ChannelMutationErr, ChannelPictureAccess},
};
use models_pagination::{CreatedAt, Query};

use super::*;
use crate::domain::feedback_participant_policy::TeamAccount;
use channels::domain::participant_policy::ParticipantPolicyPermit;

fn user(email: &str) -> MacroUserIdStr<'static> {
    MacroUserIdStr::try_from_email(email).unwrap()
}

const TEAM: Uuid = Uuid::from_u128(0x7e);
const OPERATOR_TEAM: Uuid = Uuid::from_u128(0x7f);

// -- Fakes --

#[derive(Default)]
struct ChannelState {
    created: Vec<(MacroUserIdStr<'static>, CreateChannelRequest)>,
    added: Vec<(Sender, Uuid, HashSet<MacroUserIdStr<'static>>)>,
    removed: Vec<(Sender, Uuid, Vec<String>)>,
    deleted: Vec<Uuid>,
    deleted_by: Vec<Sender>,
    fail_create: bool,
}

#[derive(Clone, Default)]
struct FakeChannels(Arc<Mutex<ChannelState>>, FakeRepo);

impl ChannelService for FakeChannels {
    async fn set_channel_picture(
        &self,
        _: ChannelPictureAccess,
        _: Option<Uuid>,
    ) -> Result<(), ChannelMutationErr> {
        unimplemented!("not used by the feedback channel")
    }

    async fn get_channel_attachments(
        &self,
        _: Uuid,
        _: Query<Uuid, CreatedAt, ()>,
        _: u16,
        _: Option<ChannelAttachmentType>,
    ) -> Result<ChannelAttachmentsPage, ChannelMessagesErr> {
        unimplemented!("not used by the feedback channel")
    }

    async fn get_channel_participants(
        &self,
        _: Uuid,
    ) -> Result<Vec<ChannelParticipant>, ChannelMessagesErr> {
        unimplemented!("not used by the feedback channel")
    }

    async fn get_user_display_names(
        &self,
        _: Vec<MacroUserIdStr<'static>>,
    ) -> Result<HashMap<MacroUserIdStr<'static>, String>, ChannelMessagesErr> {
        Ok(HashMap::new())
    }

    async fn get_attachment_references(
        &self,
        _: String,
        _: String,
        _: String,
    ) -> Result<Vec<AttachmentEntityReference>, ChannelMessagesErr> {
        unimplemented!("not used by the feedback channel")
    }

    fn create_marked_feedback_channel(
        &self,
        owner: MacroUserIdStr<'static>,
        team_id: Uuid,
        req: CreateChannelRequest,
    ) -> impl Future<Output = Result<Option<CreateChannelResponse>, ChannelMutationErr>> + Send
    {
        let mut state = self.0.lock().unwrap();
        let mut teams = self.1.0.lock().unwrap();
        if state.fail_create {
            return std::future::ready(Err(ChannelMutationErr::Repo(anyhow::anyhow!("boom"))));
        }
        if teams.markers.contains_key(&team_id) {
            return std::future::ready(Ok(None));
        }
        state.created.push((owner, req));
        let id = Uuid::from_u128(0x1000 + state.created.len() as u128);
        teams.markers.insert(team_id, id);
        std::future::ready(Ok(Some(CreateChannelResponse { id: id.to_string() })))
    }

    fn add_participants(
        &self,
        actor: Sender,
        channel_id: Uuid,
        req: AddParticipantsRequest,
    ) -> impl Future<Output = Result<(), ChannelMutationErr>> + Send {
        self.0
            .lock()
            .unwrap()
            .added
            .push((actor, channel_id, req.participants));
        std::future::ready(Ok(()))
    }

    fn remove_participants(
        &self,
        actor: Sender,
        channel_id: Uuid,
        req: RemoveParticipantsRequest,
    ) -> impl Future<Output = Result<(), ChannelMutationErr>> + Send {
        self.0
            .lock()
            .unwrap()
            .removed
            .push((actor, channel_id, req.participants));
        std::future::ready(Ok(()))
    }

    fn notify_feedback_membership_revoked(
        &self,
        user: MacroUserIdStr<'static>,
        channel_id: Uuid,
    ) -> impl Future<Output = Result<(), ChannelMutationErr>> + Send {
        let participants = vec![user.as_ref().to_owned()];
        self.remove_participants(
            Sender::new_from_user(user),
            channel_id,
            RemoveParticipantsRequest { participants },
        )
    }

    async fn notify_feedback_channel_deleted(
        &self,
        owner: MacroUserIdStr<'static>,
        channel_id: Uuid,
        _: Vec<MacroUserIdStr<'static>>,
    ) {
        let mut state = self.0.lock().unwrap();
        state.deleted.push(channel_id);
        state.deleted_by.push(Sender::new_from_user(owner));
    }
}

#[derive(Default)]
struct RepoState {
    accounts: HashSet<MacroUserIdStr<'static>>,
    teams: HashMap<MacroUserIdStr<'static>, Uuid>,
    markers: HashMap<Uuid, Uuid>,
    /// Makes the marker invisible to lookups, as when another call claims it
    /// between this call's lookup and its claim.
    hide_marker_from_lookup: bool,
}

#[derive(Clone, Default)]
struct FakeRepo(Arc<Mutex<RepoState>>);

impl FeedbackParticipantRepository for FakeRepo {
    async fn feedback_teams(&self, channels: &[Uuid]) -> anyhow::Result<Vec<Uuid>> {
        Ok(self
            .0
            .lock()
            .unwrap()
            .markers
            .iter()
            .filter_map(|(team, channel)| channels.contains(channel).then_some(*team))
            .collect())
    }

    async fn team_accounts(
        &self,
        users: &[String],
    ) -> anyhow::Result<(HashMap<String, TeamAccount>, ParticipantPolicyPermit)> {
        let state = self.0.lock().unwrap();
        let accounts = state
            .teams
            .iter()
            .filter_map(|(user, &team_id)| {
                let id = user.as_ref().to_owned();
                (state.accounts.contains(user) && users.contains(&id)).then_some((
                    id,
                    TeamAccount {
                        team_id,
                        is_agent: false,
                    },
                ))
            })
            .collect();
        Ok((accounts, ParticipantPolicyPermit::default()))
    }
}

impl FeedbackChannelRepository for FakeRepo {
    async fn existing_users(
        &self,
        users: &[MacroUserIdStr<'static>],
    ) -> Result<HashSet<MacroUserIdStr<'static>>, anyhow::Error> {
        let state = self.0.lock().unwrap();
        Ok(users
            .iter()
            .filter(|user| state.accounts.contains(*user))
            .cloned()
            .collect())
    }

    async fn feedback_channel_id(&self, team_id: Uuid) -> Result<Option<Uuid>, anyhow::Error> {
        let state = self.0.lock().unwrap();
        if state.hide_marker_from_lookup {
            return Ok(None);
        }
        Ok(state.markers.get(&team_id).copied())
    }
}

#[derive(Clone, Default)]
struct FakePoster {
    posts: Arc<Mutex<Vec<(MacroUserIdStr<'static>, Uuid, String)>>>,
    fail: bool,
}

impl FeedbackWelcomePoster for FakePoster {
    async fn post_welcome(
        &self,
        sender: MacroUserIdStr<'static>,
        channel_id: Uuid,
        markdown: String,
    ) -> Result<(), anyhow::Error> {
        if self.fail {
            anyhow::bail!("boom");
        }
        self.posts
            .lock()
            .unwrap()
            .push((sender, channel_id, markdown));
        Ok(())
    }
}

struct Fixture {
    channels: FakeChannels,
    repo: FakeRepo,
    poster: FakePoster,
    provisioner: FeedbackChannelProvisioner<FakeChannels, FakeRepo, FakePoster>,
}

fn fixture(config: FeedbackChannelConfig, poster: FakePoster) -> Fixture {
    let repo = FakeRepo::default();
    let channels = FakeChannels(Arc::default(), repo.clone());
    // Everybody has an account unless a test removes them.
    repo.0.lock().unwrap().accounts = [
        "ops@example.test",
        "help@example.test",
        "owner@customer.test",
        "member@customer.test",
    ]
    .into_iter()
    .map(user)
    .collect();
    repo.0.lock().unwrap().teams = HashMap::from([
        (user("ops@example.test"), OPERATOR_TEAM),
        (user("help@example.test"), OPERATOR_TEAM),
        (user("owner@customer.test"), TEAM),
        (user("member@customer.test"), TEAM),
    ]);
    Fixture {
        provisioner: FeedbackChannelProvisioner::new(
            Some(config),
            channels.clone(),
            repo.clone(),
            poster.clone(),
        ),
        channels,
        repo,
        poster,
    }
}

fn config() -> FeedbackChannelConfig {
    FeedbackChannelConfig::parse(
        Some("ops@example.test, help@example.test"),
        Some("{team} / Feedback"),
        Some("Welcome.\\nAsk here."),
    )
    .unwrap()
}

// -- Config --

#[test]
fn no_contacts_means_the_feature_is_off() {
    assert_eq!(FeedbackChannelConfig::parse(None, None, None), None);
    assert_eq!(
        FeedbackChannelConfig::parse(Some("  , ;"), Some("x"), Some("y")),
        None
    );
    assert_eq!(
        FeedbackChannelConfig::parse(Some("not-an-email"), None, None),
        None
    );
}

#[test]
fn contacts_are_split_normalized_deduplicated_and_invalid_ones_skipped() {
    let config = FeedbackChannelConfig::parse(
        Some("Ops@Example.test,help@example.test; ops@example.test\nbroken"),
        None,
        None,
    )
    .unwrap();
    assert_eq!(
        config.contacts(),
        [user("ops@example.test"), user("help@example.test")]
    );
}

#[test]
fn name_defaults_and_substitutes_the_team() {
    let default = FeedbackChannelConfig::parse(Some("ops@example.test"), Some("  "), None).unwrap();
    assert_eq!(default.channel_name("Acme"), "Acme · Feedback");
    assert_eq!(config().channel_name("Acme"), "Acme / Feedback");
    let fixed =
        FeedbackChannelConfig::parse(Some("ops@example.test"), Some("Support"), None).unwrap();
    assert_eq!(fixed.channel_name("Acme"), "Support");
    assert_eq!(config().channel_name(&"x".repeat(400)).chars().count(), 255);
}

#[test]
fn welcome_turns_escaped_line_breaks_into_line_breaks_and_blank_into_none() {
    assert_eq!(config().welcome(), Some("Welcome.\nAsk here."));
    let blank =
        FeedbackChannelConfig::parse(Some("ops@example.test"), None, Some(" \\n ")).unwrap();
    assert_eq!(blank.welcome(), None);
}

// -- Creation --

#[tokio::test]
async fn creating_a_team_makes_one_private_channel_with_owner_and_contacts() {
    let f = fixture(config(), FakePoster::default());

    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    let state = f.channels.0.lock().unwrap();
    let [(owner, request)] = state.created.as_slice() else {
        panic!("expected exactly one channel, got {}", state.created.len());
    };
    assert_eq!(owner, &user("owner@customer.test"));
    assert_eq!(request.name.as_deref(), Some("Acme / Feedback"));
    assert_eq!(request.channel_type, ChannelType::Private);
    assert_eq!(request.team_id, None);
    assert!(!request.auto_join_team);
    assert_eq!(
        request.participants,
        HashSet::from([user("ops@example.test"), user("help@example.test")])
    );
    let channel_id = Uuid::from_u128(0x1001);
    assert_eq!(
        f.repo.0.lock().unwrap().markers.get(&TEAM),
        Some(&channel_id)
    );
    // The first configured contact opens the channel.
    assert_eq!(
        *f.poster.posts.lock().unwrap(),
        [(
            user("ops@example.test"),
            channel_id,
            "Welcome.\nAsk here.".to_owned()
        )]
    );
}

#[tokio::test]
async fn a_repeated_call_makes_no_second_channel_and_no_second_welcome() {
    let f = fixture(config(), FakePoster::default());

    for _ in 0..3 {
        f.provisioner
            .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
            .await;
    }

    assert_eq!(f.channels.0.lock().unwrap().created.len(), 1);
    assert_eq!(f.poster.posts.lock().unwrap().len(), 1);
    assert!(f.channels.0.lock().unwrap().deleted.is_empty());
}

#[tokio::test]
async fn losing_the_claim_publishes_no_extra_channel_or_message() {
    let f = fixture(config(), FakePoster::default());
    let winner = Uuid::from_u128(0xabc);
    {
        let mut repo = f.repo.0.lock().unwrap();
        repo.markers.insert(TEAM, winner);
        repo.hide_marker_from_lookup = true;
    }

    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    assert!(f.channels.0.lock().unwrap().created.is_empty());
    assert!(f.channels.0.lock().unwrap().deleted.is_empty());
    assert_eq!(f.repo.0.lock().unwrap().markers.get(&TEAM), Some(&winner));
    assert!(f.poster.posts.lock().unwrap().is_empty());
}

#[tokio::test]
async fn a_team_owned_by_a_contact_gets_no_channel() {
    let f = fixture(config(), FakePoster::default());

    f.provisioner
        .team_created(TEAM, "Operator".into(), user("help@example.test"))
        .await;

    assert!(f.channels.0.lock().unwrap().created.is_empty());
    assert!(f.repo.0.lock().unwrap().markers.is_empty());
}

#[tokio::test]
async fn contacts_without_an_account_are_skipped() {
    let f = fixture(config(), FakePoster::default());
    f.repo
        .0
        .lock()
        .unwrap()
        .accounts
        .remove(&user("ops@example.test"));

    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    let state = f.channels.0.lock().unwrap();
    assert_eq!(
        state.created[0].1.participants,
        HashSet::from([user("help@example.test")])
    );
    // The welcome comes from the first contact that can be in the channel.
    assert_eq!(
        f.poster.posts.lock().unwrap()[0].0,
        user("help@example.test")
    );
}

#[tokio::test]
async fn no_contact_with_an_account_means_no_channel() {
    let f = fixture(config(), FakePoster::default());
    f.repo.0.lock().unwrap().accounts.clear();

    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    assert!(f.channels.0.lock().unwrap().created.is_empty());
    assert!(f.repo.0.lock().unwrap().markers.is_empty());
}

#[tokio::test]
async fn a_failed_channel_creation_leaves_no_marker() {
    let f = fixture(config(), FakePoster::default());
    f.channels.0.lock().unwrap().fail_create = true;

    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    assert!(f.repo.0.lock().unwrap().markers.is_empty());
    assert!(f.poster.posts.lock().unwrap().is_empty());
}

#[tokio::test]
async fn a_failed_welcome_keeps_the_channel() {
    let f = fixture(
        config(),
        FakePoster {
            fail: true,
            ..FakePoster::default()
        },
    );

    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    assert_eq!(f.channels.0.lock().unwrap().created.len(), 1);
    assert!(f.channels.0.lock().unwrap().deleted.is_empty());
    assert!(f.repo.0.lock().unwrap().markers.contains_key(&TEAM));
}

#[tokio::test]
async fn without_a_welcome_text_nothing_is_posted() {
    let config = FeedbackChannelConfig::parse(Some("ops@example.test"), None, None).unwrap();
    let f = fixture(config, FakePoster::default());

    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    assert_eq!(f.channels.0.lock().unwrap().created.len(), 1);
    assert!(f.poster.posts.lock().unwrap().is_empty());
}

// -- Joining --

#[tokio::test]
async fn a_member_who_joins_later_is_added_to_the_channel() {
    let f = fixture(config(), FakePoster::default());
    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    f.provisioner
        .member_joined(TEAM, user("member@customer.test"))
        .await;

    let state = f.channels.0.lock().unwrap();
    let [(_, channel_id, participants)] = state.added.as_slice() else {
        panic!("expected one add");
    };
    assert_eq!(*channel_id, Uuid::from_u128(0x1001));
    assert_eq!(*participants, HashSet::from([user("member@customer.test")]));
    // Joining never creates a second channel.
    assert_eq!(state.created.len(), 1);
}

#[tokio::test]
async fn a_member_of_a_team_without_a_channel_is_not_added_anywhere() {
    let f = fixture(config(), FakePoster::default());

    f.provisioner
        .member_joined(TEAM, user("member@customer.test"))
        .await;

    let state = f.channels.0.lock().unwrap();
    assert!(state.added.is_empty());
    assert!(state.created.is_empty());
}

// -- Leaving and deleting --

#[tokio::test]
async fn a_member_who_leaves_is_removed_from_the_channel() {
    let f = fixture(config(), FakePoster::default());
    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    f.repo
        .0
        .lock()
        .unwrap()
        .teams
        .remove(&user("member@customer.test"));
    f.provisioner
        .member_removed(
            TEAM,
            user("member@customer.test"),
            vec![Uuid::from_u128(0x1001)],
        )
        .await;

    let state = f.channels.0.lock().unwrap();
    let [(_, channel_id, participants)] = state.removed.as_slice() else {
        panic!("expected one removal");
    };
    assert_eq!(*channel_id, Uuid::from_u128(0x1001));
    assert_eq!(*participants, ["macro|member@customer.test".to_owned()]);
    assert!(state.deleted.is_empty());
}

#[tokio::test]
async fn a_contact_who_still_belongs_to_the_operator_team_keeps_the_channel() {
    let f = fixture(config(), FakePoster::default());
    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    // Reconciliation observes the contact's current operator membership.
    f.provisioner
        .member_removed(TEAM, user("ops@example.test"), vec![])
        .await;

    assert!(f.channels.0.lock().unwrap().removed.is_empty());
}

#[tokio::test]
async fn removing_a_member_of_a_team_without_a_channel_does_nothing() {
    let f = fixture(config(), FakePoster::default());

    f.provisioner
        .member_removed(TEAM, user("member@customer.test"), vec![])
        .await;

    assert!(f.channels.0.lock().unwrap().removed.is_empty());
}

#[tokio::test]
async fn deleting_the_team_announces_the_feedback_channel_deletion() {
    let f = fixture(config(), FakePoster::default());
    f.provisioner
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;

    let channel = Uuid::from_u128(0x1001);
    f.provisioner
        .team_deleted(TEAM, channel, user("owner@customer.test"), Vec::new())
        .await;

    let state = f.channels.0.lock().unwrap();
    assert_eq!(state.deleted, [Uuid::from_u128(0x1001)]);
    assert_eq!(
        state.deleted_by,
        [Sender::new_from_user(user("owner@customer.test"))]
    );
    // Nothing else is touched: the marker is the team row's to drop.
    assert!(state.removed.is_empty());
}

#[tokio::test]
async fn a_team_without_a_channel_has_nothing_to_delete() {
    let f = fixture(config(), FakePoster::default());

    assert_eq!(f.repo.feedback_channel_id(TEAM).await.unwrap(), None);
    assert!(f.channels.0.lock().unwrap().deleted.is_empty());
}

#[tokio::test]
async fn the_noop_hook_does_nothing() {
    NoOpTeamFeedbackChannel
        .team_created(TEAM, "Acme".into(), user("owner@customer.test"))
        .await;
    NoOpTeamFeedbackChannel
        .member_joined(TEAM, user("member@customer.test"))
        .await;
    NoOpTeamFeedbackChannel
        .member_removed(TEAM, user("member@customer.test"), vec![])
        .await;
    NoOpTeamFeedbackChannel
        .team_deleted(
            TEAM,
            Uuid::from_u128(1),
            user("owner@customer.test"),
            Vec::new(),
        )
        .await;
}
