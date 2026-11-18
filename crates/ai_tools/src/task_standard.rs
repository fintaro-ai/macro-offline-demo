//! Resolves the team task standard for a user: their team, the skill the
//! team's admins picked, and that skill's instructions read with the user's
//! own access.
//!
//! Every failure (no team, no standard, a skill the user cannot read or that
//! is no longer a skill, storage errors) resolves to `None` with a warning:
//! a missing standard never stops a task write or an agent turn.

use std::sync::Arc;

use documents::domain::task_standard::{TaskStandard, TaskStandardSource};
use entity_access::domain::{models::AccessError, ports::EntityAccessService};
use macro_user_id::user_id::MacroUserIdStr;
use skills::domain::ports::SkillService;
use teams::domain::task_standard::TaskStandardService;
use uuid::Uuid;

#[cfg(test)]
mod test;

/// The team a user belongs to.
pub trait UserTeams: Send + Sync + 'static {
    /// The user's team, or `None` when they have none.
    fn user_team(
        &self,
        user_id: &MacroUserIdStr<'_>,
    ) -> impl Future<Output = Result<Option<Uuid>, AccessError>> + Send;
}

/// [`UserTeams`] through entity access, the same lookup task creation uses
/// to number a task.
pub struct EntityAccessUserTeams<E>(pub Arc<E>);

impl<E: EntityAccessService> UserTeams for EntityAccessUserTeams<E> {
    async fn user_team(&self, user_id: &MacroUserIdStr<'_>) -> Result<Option<Uuid>, AccessError> {
        Ok(self
            .0
            .get_user_team(user_id)
            .await?
            .map(|team| team.team_id))
    }
}

/// [`TaskStandardSource`] over the user's team, the team task settings and
/// the skills service.
pub struct TeamTaskStandard<U, T, S> {
    teams: U,
    settings: T,
    skills: Arc<S>,
}

impl<U, T, S> TeamTaskStandard<U, T, S> {
    /// Compose the resolver.
    pub fn new(teams: U, settings: T, skills: Arc<S>) -> Self {
        Self {
            teams,
            settings,
            skills,
        }
    }
}

#[async_trait::async_trait]
impl<U, T, S> TaskStandardSource for TeamTaskStandard<U, T, S>
where
    U: UserTeams,
    T: TaskStandardService,
    S: SkillService,
{
    #[tracing::instrument(name = "task_standard.resolve", skip_all, fields(team_id, document_id))]
    async fn task_standard(&self, user_id: &MacroUserIdStr<'_>) -> Option<TaskStandard> {
        let team_id = self
            .teams
            .user_team(user_id)
            .await
            .inspect_err(|error| {
                tracing::warn!(
                    ?error,
                    "could not look up the user's team for its task standard"
                );
            })
            .ok()??;
        tracing::Span::current().record("team_id", tracing::field::display(team_id));
        let skill = self
            .settings
            .task_standard_for_team(&team_id)
            .await
            .inspect_err(|error| {
                tracing::warn!(?error, "could not read the team's task standard");
            })
            .ok()??;
        tracing::Span::current().record("document_id", tracing::field::display(skill.document_id));
        let content = self
            .skills
            .read_skill(user_id, skill.document_id)
            .await
            .inspect_err(|error| {
                tracing::warn!(
                    ?error,
                    "the team's task standard skill is not readable for this user"
                );
            })
            .ok()?;
        Some(TaskStandard {
            document_id: content.document_id,
            name: content.name,
            markdown: content.content,
        })
    }
}
