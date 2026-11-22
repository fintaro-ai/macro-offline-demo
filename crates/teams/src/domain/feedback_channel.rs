//! A private feedback channel per customer team.
//!
//! When a team is created, the operator contacts named in the configuration
//! and the team owner get one private channel, optionally opened with a
//! welcome message from the first contact. Members who join the team later are
//! added to it. Nobody else can see it: it is an ordinary `private` channel,
//! not a team channel, so it never auto-joins teammates and is not tied to the
//! team's membership.
//!
//! The feature is off unless [`FeedbackChannelConfig::parse`] finds at least
//! one contact. Nothing here names a company: the contacts, the channel name
//! and the welcome text all come from configuration.
//!
//! Everything is best-effort. [`TeamFeedbackChannel`] has no error type: the
//! team service has already committed the team or the membership, so a failure
//! is logged with its team and user and never undoes them.
//!
//! # Idempotency
//!
//! `team.feedback_channel_id` is the marker. It is claimed with a single
//! `UPDATE ... WHERE feedback_channel_id IS NULL`, so of any number of
//! concurrent or repeated attempts exactly one keeps its channel; the others
//! delete the channel they just made. Joins never create a channel: they only
//! add the member to the channel the marker names. A team that has no marker
//! (created before the feature, or while it was off) stays without one.
//!
//! # Leaving and deleting
//!
//! A member who is removed or leaves is taken out of the channel, unless they
//! are one of the contacts. The team owner can never be removed from their
//! team (the repository refuses it), so the owner, who owns the channel and
//! cannot be taken out of it, only ever leaves by deleting the team. Deleting
//! the team deletes the channel: the owner may delete it, and every other
//! participant, whether customer or contact, loses it with it. The marker is
//! read before the team row goes, because the row takes the marker with it.
//!
//! # Owner is a contact
//!
//! A team owned by one of the contacts is the operator's own team, and
//! "feedback to yourself" is noise, so no channel is made for it.

use std::{collections::HashSet, fmt, future::Future, pin::Pin};

use channels::domain::{
    models::{
        AddParticipantsRequest, ChannelType, CreateChannelRequest, RemoveParticipantsRequest,
        Sender,
    },
    ports::ChannelService,
};
use macro_user_id::user_id::MacroUserIdStr;
use uuid::Uuid;

#[cfg(test)]
mod test;

/// The channel name used when no template is configured.
pub const DEFAULT_CHANNEL_NAME_TEMPLATE: &str = "{team} · Feedback";

/// The longest channel name the `comms_channels.name` column holds.
const MAX_CHANNEL_NAME_CHARS: usize = 255;

/// The placeholder in a channel name template that is replaced by the team's name.
const TEAM_PLACEHOLDER: &str = "{team}";

/// Which operators get a feedback channel with each customer team, and what it
/// looks like. Build it with [`FeedbackChannelConfig::parse`].
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FeedbackChannelConfig {
    /// Operator contacts, in configuration order, without duplicates. Never empty.
    contacts: Vec<MacroUserIdStr<'static>>,
    name_template: String,
    welcome: Option<String>,
}

impl FeedbackChannelConfig {
    /// Reads the raw configuration values. Returns `None`, which switches the
    /// feature off, unless `contacts` names at least one valid email address.
    ///
    /// - `contacts`: email addresses separated by commas, semicolons or
    ///   whitespace. Invalid entries are logged and skipped.
    /// - `name_template`: the channel name, `{team}` standing for the team's
    ///   name. Blank means [`DEFAULT_CHANNEL_NAME_TEMPLATE`].
    /// - `welcome`: the first message, markdown. `\n` stands for a line break
    ///   so it fits in an environment variable. Blank means no message.
    pub fn parse(
        contacts: Option<&str>,
        name_template: Option<&str>,
        welcome: Option<&str>,
    ) -> Option<Self> {
        let mut parsed: Vec<MacroUserIdStr<'static>> = Vec::new();
        for entry in contacts
            .unwrap_or_default()
            .split(|c: char| c == ',' || c == ';' || c.is_whitespace())
            .filter(|entry| !entry.is_empty())
        {
            match MacroUserIdStr::try_from_email(&entry.to_lowercase()) {
                Ok(contact) if !parsed.contains(&contact) => parsed.push(contact),
                Ok(_) => {}
                Err(error) => {
                    tracing::warn!(
                        ?error,
                        entry,
                        "ignoring an invalid team feedback channel contact"
                    );
                }
            }
        }
        if parsed.is_empty() {
            return None;
        }
        let name_template = name_template
            .map(str::trim)
            .filter(|template| !template.is_empty())
            .unwrap_or(DEFAULT_CHANNEL_NAME_TEMPLATE)
            .to_owned();
        let welcome = welcome
            .map(|text| text.replace("\\n", "\n"))
            .map(|text| text.trim().to_owned())
            .filter(|text| !text.is_empty());
        Some(Self {
            contacts: parsed,
            name_template,
            welcome,
        })
    }

    /// The operator contacts, in configuration order.
    pub fn contacts(&self) -> &[MacroUserIdStr<'static>] {
        &self.contacts
    }

    /// The first message, if one is configured.
    pub fn welcome(&self) -> Option<&str> {
        self.welcome.as_deref()
    }

    /// The channel name for a team, cut to the length a channel name may have.
    pub fn channel_name(&self, team_name: &str) -> String {
        self.name_template
            .replace(TEAM_PLACEHOLDER, team_name)
            .chars()
            .take(MAX_CHANNEL_NAME_CHARS)
            .collect()
    }
}

/// A boxed future, so the hook can be shared as a trait object.
pub type FeedbackChannelFuture<'a, T = ()> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

/// What the team service tells the feedback channel about. Infallible by
/// design: implementations log their own failures, and the team service never
/// waits on a result it could act on.
pub trait TeamFeedbackChannel: fmt::Debug + Send + Sync + 'static {
    /// A team was created by `owner`.
    fn team_created(
        &self,
        team_id: Uuid,
        team_name: String,
        owner: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_>;

    /// `member` joined the team by invite, domain auto-join or invite link
    /// (never as an agent).
    fn member_joined(
        &self,
        team_id: Uuid,
        member: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_>;

    /// `member` left the team or was removed from it, and every effect of
    /// that has been committed.
    fn member_removed(
        &self,
        team_id: Uuid,
        member: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_>;

    /// The team is about to be deleted: returns its feedback channel, which
    /// must be read now because the team row holds the marker. Pass the
    /// result to [`TeamFeedbackChannel::team_deleted`] once the team is gone.
    fn team_deleting(&self, team_id: Uuid) -> FeedbackChannelFuture<'_, Option<Uuid>>;

    /// The team was deleted. `channel_id` is what [`TeamFeedbackChannel::team_deleting`]
    /// returned and `owner` the team's owner, who owns the channel.
    fn team_deleted(
        &self,
        team_id: Uuid,
        channel_id: Uuid,
        owner: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_>;
}

/// Does nothing. The default until a composition root enables the feature.
#[derive(Debug, Clone, Copy)]
pub struct NoOpTeamFeedbackChannel;

impl TeamFeedbackChannel for NoOpTeamFeedbackChannel {
    fn team_created(
        &self,
        _: Uuid,
        _: String,
        _: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_> {
        Box::pin(async {})
    }

    fn member_joined(&self, _: Uuid, _: MacroUserIdStr<'static>) -> FeedbackChannelFuture<'_> {
        Box::pin(async {})
    }

    fn member_removed(&self, _: Uuid, _: MacroUserIdStr<'static>) -> FeedbackChannelFuture<'_> {
        Box::pin(async {})
    }

    fn team_deleting(&self, _: Uuid) -> FeedbackChannelFuture<'_, Option<Uuid>> {
        Box::pin(async { None })
    }

    fn team_deleted(
        &self,
        _: Uuid,
        _: Uuid,
        _: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_> {
        Box::pin(async {})
    }
}

/// Storage the feedback channel needs.
pub trait FeedbackChannelRepository: Send + Sync + 'static {
    /// The subset of `users` that have an account.
    fn existing_users(
        &self,
        users: &[MacroUserIdStr<'static>],
    ) -> impl Future<Output = Result<HashSet<MacroUserIdStr<'static>>, anyhow::Error>> + Send;

    /// The team's feedback channel, if it has one.
    fn feedback_channel_id(
        &self,
        team_id: Uuid,
    ) -> impl Future<Output = Result<Option<Uuid>, anyhow::Error>> + Send;

    /// Records `channel_id` as the team's feedback channel unless it already
    /// has one, atomically. Returns whether this call recorded it.
    fn claim_feedback_channel(
        &self,
        team_id: Uuid,
        channel_id: Uuid,
    ) -> impl Future<Output = Result<bool, anyhow::Error>> + Send;
}

/// Posts the configured first message.
pub trait FeedbackWelcomePoster: Send + Sync + 'static {
    /// Posts `markdown` to the channel as `sender`, who is a member of it.
    fn post_welcome(
        &self,
        sender: MacroUserIdStr<'static>,
        channel_id: Uuid,
        markdown: String,
    ) -> impl Future<Output = Result<(), anyhow::Error>> + Send;
}

/// Creates the feedback channel for new teams and adds joiners to it.
pub struct FeedbackChannelProvisioner<CS, R, P> {
    config: FeedbackChannelConfig,
    channels: CS,
    repo: R,
    welcome: P,
}

impl<CS, R, P> fmt::Debug for FeedbackChannelProvisioner<CS, R, P> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("FeedbackChannelProvisioner")
            .field("contacts", &self.config.contacts.len())
            .finish_non_exhaustive()
    }
}

impl<CS, R, P> FeedbackChannelProvisioner<CS, R, P>
where
    CS: ChannelService,
    R: FeedbackChannelRepository,
    P: FeedbackWelcomePoster,
{
    /// A provisioner for the configured contacts.
    pub fn new(config: FeedbackChannelConfig, channels: CS, repo: R, welcome: P) -> Self {
        Self {
            config,
            channels,
            repo,
            welcome,
        }
    }

    /// Creates the team's feedback channel unless it has one. Logs and returns
    /// on every failure.
    async fn create_for_team(
        &self,
        team_id: Uuid,
        team_name: &str,
        owner: MacroUserIdStr<'static>,
    ) {
        if self.config.contacts.contains(&owner) {
            tracing::info!(
                %team_id,
                "no team feedback channel: the team owner is one of the contacts"
            );
            return;
        }
        match self.repo.feedback_channel_id(team_id).await {
            Ok(None) => {}
            Ok(Some(channel_id)) => {
                tracing::info!(%team_id, %channel_id, "team already has a feedback channel");
                return;
            }
            Err(error) => {
                tracing::error!(?error, %team_id, "unable to look up the team feedback channel");
                return;
            }
        }
        let existing = match self.repo.existing_users(&self.config.contacts).await {
            Ok(existing) => existing,
            Err(error) => {
                tracing::error!(?error, %team_id, "unable to look up the team feedback channel contacts");
                return;
            }
        };
        let (present, missing): (Vec<_>, Vec<_>) = self
            .config
            .contacts
            .iter()
            .cloned()
            .partition(|contact| existing.contains(contact));
        for contact in &missing {
            tracing::warn!(%team_id, %contact, "team feedback channel contact has no account; skipping them");
        }
        let Some(sender) = present.first().cloned() else {
            tracing::warn!(%team_id, "no team feedback channel: none of the contacts has an account");
            return;
        };

        let channel_id = match self
            .channels
            .create_system_channel(
                owner.clone(),
                CreateChannelRequest {
                    name: Some(self.config.channel_name(team_name)),
                    channel_type: ChannelType::Private,
                    team_id: None,
                    auto_join_team: false,
                    participants: present.iter().cloned().collect(),
                },
            )
            .await
            .map_err(anyhow::Error::from)
            .and_then(|created| created.id.parse::<Uuid>().map_err(anyhow::Error::from))
        {
            Ok(channel_id) => channel_id,
            Err(error) => {
                tracing::error!(?error, %team_id, "unable to create the team feedback channel");
                return;
            }
        };

        match self.repo.claim_feedback_channel(team_id, channel_id).await {
            Ok(true) => {}
            outcome => {
                match outcome {
                    Ok(_) => tracing::info!(
                        %team_id, %channel_id,
                        "another call already made the team feedback channel; removing this one"
                    ),
                    Err(error) => tracing::error!(
                        ?error, %team_id, %channel_id,
                        "unable to record the team feedback channel; removing it"
                    ),
                }
                // The owner created it, so the owner may delete it. A failed
                // delete leaves an unreferenced private channel, nothing worse.
                if let Err(error) = self
                    .channels
                    .delete_channel(Sender::new_from_user(owner), channel_id)
                    .await
                {
                    tracing::error!(?error, %team_id, %channel_id, "unable to remove the surplus team feedback channel");
                }
                return;
            }
        }
        tracing::info!(
            %team_id, %channel_id, participants = present.len() + 1,
            "created the team feedback channel"
        );

        if let Some(welcome) = self.config.welcome()
            && let Err(error) = self
                .welcome
                .post_welcome(sender, channel_id, welcome.to_owned())
                .await
        {
            tracing::error!(?error, %team_id, %channel_id, "unable to post the team feedback channel welcome message");
        }
    }

    /// Adds `member` to the team's feedback channel, if it has one. Adding a
    /// participant who is already in the channel changes nothing.
    async fn add_member(&self, team_id: Uuid, member: MacroUserIdStr<'static>) {
        let channel_id = match self.repo.feedback_channel_id(team_id).await {
            Ok(Some(channel_id)) => channel_id,
            Ok(None) => return,
            Err(error) => {
                tracing::error!(?error, %team_id, %member, "unable to look up the team feedback channel");
                return;
            }
        };
        if let Err(error) = self
            .channels
            .add_participants(
                Sender::new_from_user(member.clone()),
                channel_id,
                AddParticipantsRequest {
                    participants: HashSet::from([member.clone()]),
                },
            )
            .await
        {
            tracing::error!(?error, %team_id, %channel_id, %member, "unable to add the new team member to the feedback channel");
        }
    }
}

impl<CS, R, P> FeedbackChannelProvisioner<CS, R, P>
where
    CS: ChannelService,
    R: FeedbackChannelRepository,
    P: FeedbackWelcomePoster,
{
    /// Takes `member` out of the team's feedback channel, if it has one,
    /// unless they are one of the contacts. Removing someone who is not in
    /// the channel changes nothing.
    async fn remove_member(&self, team_id: Uuid, member: MacroUserIdStr<'static>) {
        if self.config.contacts.contains(&member) {
            return;
        }
        let channel_id = match self.repo.feedback_channel_id(team_id).await {
            Ok(Some(channel_id)) => channel_id,
            Ok(None) => return,
            Err(error) => {
                tracing::error!(?error, %team_id, %member, "unable to look up the team feedback channel");
                return;
            }
        };
        if let Err(error) = self
            .channels
            .remove_participants(
                Sender::new_from_user(member.clone()),
                channel_id,
                RemoveParticipantsRequest {
                    participants: vec![member.as_ref().to_owned()],
                },
            )
            .await
        {
            tracing::error!(?error, %team_id, %channel_id, %member, "unable to remove the former team member from the feedback channel");
        }
    }

    /// The team's feedback channel, for the caller to hand back once the team is gone.
    async fn channel_before_deletion(&self, team_id: Uuid) -> Option<Uuid> {
        self.repo
            .feedback_channel_id(team_id)
            .await
            .inspect_err(|error| {
                tracing::error!(?error, %team_id, "unable to look up the team feedback channel before the team is deleted");
            })
            .ok()
            .flatten()
    }

    /// Deletes the channel of a deleted team. Only its owner may, and the
    /// owner of a team's channel is the team's owner.
    async fn delete_channel(
        &self,
        team_id: Uuid,
        channel_id: Uuid,
        owner: MacroUserIdStr<'static>,
    ) {
        if let Err(error) = self
            .channels
            .delete_channel(Sender::new_from_user(owner), channel_id)
            .await
        {
            tracing::error!(?error, %team_id, %channel_id, "unable to delete the feedback channel of a deleted team");
        }
    }
}

impl<CS, R, P> TeamFeedbackChannel for FeedbackChannelProvisioner<CS, R, P>
where
    CS: ChannelService,
    R: FeedbackChannelRepository,
    P: FeedbackWelcomePoster,
{
    fn team_created(
        &self,
        team_id: Uuid,
        team_name: String,
        owner: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_> {
        Box::pin(async move { self.create_for_team(team_id, &team_name, owner).await })
    }

    fn member_joined(
        &self,
        team_id: Uuid,
        member: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_> {
        Box::pin(async move { self.add_member(team_id, member).await })
    }

    fn member_removed(
        &self,
        team_id: Uuid,
        member: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_> {
        Box::pin(async move { self.remove_member(team_id, member).await })
    }

    fn team_deleting(&self, team_id: Uuid) -> FeedbackChannelFuture<'_, Option<Uuid>> {
        Box::pin(async move { self.channel_before_deletion(team_id).await })
    }

    fn team_deleted(
        &self,
        team_id: Uuid,
        channel_id: Uuid,
        owner: MacroUserIdStr<'static>,
    ) -> FeedbackChannelFuture<'_> {
        Box::pin(async move { self.delete_channel(team_id, channel_id, owner).await })
    }
}
