//! The agents a user owns, for an MCP client the user signed in that asks to
//! act as one of them (`?agent=` on the public MCP URL).

#[cfg(test)]
mod test;

use anyhow::Context;
use bots::domain::models::{Bot, BotOwner};
use bots::domain::ports::BotRepo;
use macro_user_id::user_id::MacroUserIdStr;
use mcp_auth_proxy::domain::{
    agent_selector::{AgentSelector, OwnAgent},
    ports::{OwnAgentFuture, OwnAgents},
};
use tracing::Instrument;

/// Looks a user's own agents up in the bots repository.
pub struct RepoOwnAgents<Repo> {
    repo: Repo,
}

impl<Repo> RepoOwnAgents<Repo> {
    /// Build over the bots repository.
    pub fn new(repo: Repo) -> Self {
        Self { repo }
    }
}

impl<Repo: BotRepo> OwnAgents for RepoOwnAgents<Repo> {
    fn find<'a>(&'a self, user_id: &'a str, selector: &'a AgentSelector) -> OwnAgentFuture<'a> {
        let span = tracing::info_span!(
            "mcp.own_agent_lookup",
            by_id = matches!(selector, AgentSelector::Id(_)),
            outcome = tracing::field::Empty,
        );

        Box::pin(
            async move {
                let owner = MacroUserIdStr::try_from(user_id.to_owned())
                    .context("invalid macro user id")?;
                let bots = self
                    .repo
                    .list_owned_agent_bots(owner)
                    .await
                    .map_err(Into::<anyhow::Error>::into)
                    .inspect_err(|error| {
                        tracing::error!(error=?error, "could not list the user's own agents");
                    })?;

                let answer = own_agent(user_id, selector, &bots);
                tracing::Span::current().record("outcome", tracing::field::debug(&answer));
                Ok(answer)
            }
            .instrument(span),
        )
    }
}

/// The agent among `bots` that `selector` names, counting only live agents
/// `user_id` owns personally: a team agent or one shared through a channel
/// would let a request write under an identity the user does not own. The
/// repository already lists only those; the check here keeps the rule in one
/// readable place should the listing ever widen.
fn own_agent(user_id: &str, selector: &AgentSelector, bots: &[Bot]) -> OwnAgent {
    let matches = bots
        .iter()
        .filter(|bot| bot.has_agent && bot.deleted_at.is_none())
        .filter(|bot| {
            matches!(
                &bot.owner,
                Some(BotOwner::User { user_id: owner }) if owner == user_id
            )
        })
        .filter(|bot| selector.names(bot.id.as_uuid(), &bot.handle))
        .map(|bot| bot.id.as_uuid())
        .collect::<Vec<_>>();

    OwnAgent::from_matches(&matches)
}
