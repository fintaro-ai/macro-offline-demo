use std::collections::HashMap;

use channels::domain::participant_policy::{
    ParticipantChange, ParticipantPolicy, ParticipantPolicyError, ParticipantPolicyPermit,
    PolicyFuture,
};
use macro_user_id::user_id::MacroUserIdStr;
use uuid::Uuid;

use super::feedback_channel::FeedbackChannelConfig;

/// Team and account facts used by the feedback policy.
#[derive(Debug)]
pub struct TeamAccount {
    /// Current team membership.
    pub team_id: Uuid,
    /// Whether the account belongs to a hosted team agent.
    pub is_agent: bool,
}

/// Reads current authorization facts from the teams store.
pub trait FeedbackParticipantRepository: Send + Sync + 'static {
    /// Owning teams for any marked channel in the batch.
    fn feedback_teams(
        &self,
        channels: &[Uuid],
    ) -> impl Future<Output = anyhow::Result<Vec<Uuid>>> + Send;

    /// Accounts with current team membership, keyed by user ID. Keep the permit until
    /// the membership write finishes so these memberships cannot be removed in between.
    fn team_accounts(
        &self,
        users: &[String],
    ) -> impl Future<
        Output = anyhow::Result<(HashMap<String, TeamAccount>, ParticipantPolicyPermit)>,
    > + Send;
}

/// Authorizes membership and lifecycle actions for marked feedback channels.
pub struct FeedbackParticipantPolicy<R> {
    repo: R,
    contacts: Vec<String>,
}

impl<R> std::fmt::Debug for FeedbackParticipantPolicy<R> {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter
            .debug_struct("FeedbackParticipantPolicy")
            .finish_non_exhaustive()
    }
}

impl<R> FeedbackParticipantPolicy<R> {
    /// Build a policy even with no operator contacts so existing markers remain protected.
    pub fn new(repo: R, contacts: Option<&str>) -> Self {
        let contacts = FeedbackChannelConfig::parse(contacts, None, None)
            .map(|config| {
                config
                    .contacts()
                    .iter()
                    .map(|contact| contact.as_ref().to_owned())
                    .collect()
            })
            .unwrap_or_default();
        Self { repo, contacts }
    }
}

impl<R: FeedbackParticipantRepository> FeedbackParticipantPolicy<R> {
    async fn check_users<'a>(
        &self,
        customer_team: Uuid,
        mut users: impl Iterator<Item = &'a MacroUserIdStr<'static>> + Clone + Send,
        explicitly_added: bool,
    ) -> Result<ParticipantPolicyPermit, ParticipantPolicyError> {
        let mut ids = self.contacts.clone();
        ids.extend(users.clone().map(|user| user.as_ref().to_owned()));
        let (accounts, permit) = self.repo.team_accounts(&ids).await?;
        let operator_team = operator_team(&self.contacts, &accounts);

        let all_allowed = users.all(|user| {
            accounts.get(user.as_ref()).is_some_and(|account| {
                is_eligible(account, customer_team, operator_team, explicitly_added)
            })
        });
        if !all_allowed {
            return Err(ParticipantPolicyError::Forbidden(
                "Only eligible members of the customer or operator team can join a feedback channel",
            ));
        }
        Ok(permit)
    }

    async fn check_removals(
        &self,
        customer_team: Uuid,
        actor: &MacroUserIdStr<'static>,
        targets: &[String],
    ) -> Result<ParticipantPolicyPermit, ParticipantPolicyError> {
        let mut ids = self.contacts.clone();
        ids.extend_from_slice(targets);
        ids.push(actor.as_ref().to_owned());
        let (accounts, permit) = self.repo.team_accounts(&ids).await?;
        let operator_team =
            operator_team(&self.contacts, &accounts).filter(|&team| team != customer_team);
        let actor_is_operator = accounts
            .get(actor.as_ref())
            .is_some_and(|account| Some(account.team_id) == operator_team);
        let all_allowed = targets.iter().all(|target| {
            if target == actor.as_ref() || actor_is_operator {
                return true;
            }
            match accounts.get(target) {
                Some(account) => {
                    account.team_id == customer_team
                        || operator_team.is_some_and(|team| account.team_id != team)
                }
                None => false,
            }
        });
        if !all_allowed {
            return Err(ParticipantPolicyError::Forbidden(
                "Only members of the operator team can remove operator participants from a feedback channel",
            ));
        }
        Ok(permit)
    }
}

pub(crate) fn operator_team(
    contacts: &[String],
    accounts: &HashMap<String, TeamAccount>,
) -> Option<Uuid> {
    let mut teams = contacts
        .iter()
        .filter_map(|contact| accounts.get(contact))
        .map(|account| account.team_id);
    let team = teams.next()?;
    teams.all(|id| id == team).then_some(team)
}

pub(crate) fn is_eligible(
    account: &TeamAccount,
    customer_team: Uuid,
    operator_team: Option<Uuid>,
    explicitly_added: bool,
) -> bool {
    if account.team_id == customer_team {
        return !account.is_agent;
    }
    Some(account.team_id) == operator_team && (!account.is_agent || explicitly_added)
}

impl<R: FeedbackParticipantRepository> ParticipantPolicy for FeedbackParticipantPolicy<R> {
    fn check<'a>(
        &'a self,
        channels: &'a [Uuid],
        change: ParticipantChange<'a>,
    ) -> PolicyFuture<'a, Result<ParticipantPolicyPermit, ParticipantPolicyError>> {
        Box::pin(async move {
            let Some(customer_team) = self.repo.feedback_teams(channels).await?.into_iter().next()
            else {
                return Ok(ParticipantPolicyPermit::default());
            };
            match change {
                ParticipantChange::AddUsers(users) => {
                    self.check_users(customer_team, users.iter(), true).await
                }
                ParticipantChange::JoinUser(user) => {
                    self.check_users(customer_team, std::iter::once(user), false)
                        .await
                }
                ParticipantChange::Remove { actor, targets } => {
                    self.check_removals(customer_team, actor, targets).await
                }
                ParticipantChange::AddBot => Err(ParticipantPolicyError::Forbidden(
                    "Bots cannot join feedback channels",
                )),
                ParticipantChange::ModifyChannel => Err(ParticipantPolicyError::Forbidden(
                    "Feedback channels cannot be renamed, converted or deleted separately from their team",
                )),
            }
        })
    }

    fn manages_membership(&self, channel_id: Uuid) -> PolicyFuture<'_, anyhow::Result<bool>> {
        Box::pin(async move { Ok(!self.repo.feedback_teams(&[channel_id]).await?.is_empty()) })
    }
}

#[cfg(test)]
mod test;
