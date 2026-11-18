//! The team's task standard: one skill document that AI agents follow when
//! they create or change the team's tasks.
//!
//! Team admins pick the skill; every member can read which skill it is.
//! Agents load its instructions through the skills service, with the
//! caller's own access, so the setting itself never discloses the skill's
//! content.

#[cfg(test)]
mod test;

use entity_access::domain::models::{AdminTeamRole, EntityAccessReceipt, MemberTeamRole};
use rootcause::{Report, prelude::*};
use uuid::Uuid;

/// The skill a team picked as its task standard.
#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
#[cfg_attr(feature = "axum", derive(utoipa::ToSchema))]
#[serde(rename_all = "camelCase")]
pub struct TaskStandardSkill {
    /// The skill document's id.
    pub document_id: Uuid,
    /// The skill document's name.
    pub name: String,
}

/// Errors from reading or changing a team's task standard.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum TaskStandardError {
    /// The receipt does not name a team.
    #[error("the request does not name a team")]
    InvalidReceipt,
    /// The document is not an active markdown skill.
    #[error("the document is not an active skill")]
    NotASkill,
    /// Reading or saving the setting failed.
    #[error("reading or saving the task standard failed")]
    Storage,
}

/// Storage for the team task settings.
pub trait TaskStandardRepository: Send + Sync + 'static {
    /// The team's task standard skill, or `None` when the team has none or
    /// the document is no longer an active markdown skill.
    fn task_skill(
        &self,
        team_id: &Uuid,
    ) -> impl Future<Output = Result<Option<TaskStandardSkill>, Report>> + Send;

    /// The document as a task standard candidate, or `None` when it is not
    /// an active markdown skill.
    fn skill_document(
        &self,
        document_id: &Uuid,
    ) -> impl Future<Output = Result<Option<TaskStandardSkill>, Report>> + Send;

    /// Set the team's task standard skill; `None` clears it.
    fn set_task_skill(
        &self,
        team_id: &Uuid,
        document_id: Option<&Uuid>,
    ) -> impl Future<Output = Result<(), Report>> + Send;
}

/// Reads and changes a team's task standard.
pub trait TaskStandardService: Send + Sync + 'static {
    /// The task standard of the receipt's team, for any member.
    fn task_standard(
        &self,
        receipt: EntityAccessReceipt<MemberTeamRole>,
    ) -> impl Future<Output = Result<Option<TaskStandardSkill>, Report<TaskStandardError>>> + Send;

    /// Set the receipt's team's task standard to `document_id`, or clear it
    /// with `None`. Only admins hold the receipt; the caller must already
    /// have checked that the admin can view the document.
    fn set_task_standard(
        &self,
        receipt: EntityAccessReceipt<AdminTeamRole>,
        document_id: Option<Uuid>,
    ) -> impl Future<Output = Result<Option<TaskStandardSkill>, Report<TaskStandardError>>> + Send;

    /// The task standard of `team_id`, for internal callers that resolve the
    /// team themselves and read the skill with the caller's own access.
    fn task_standard_for_team(
        &self,
        team_id: &Uuid,
    ) -> impl Future<Output = Result<Option<TaskStandardSkill>, Report<TaskStandardError>>> + Send;
}

/// The [`TaskStandardService`] over a repository.
#[derive(Clone)]
pub struct TaskStandardServiceImpl<R> {
    repository: R,
}

impl<R> TaskStandardServiceImpl<R> {
    /// Creates the service.
    pub fn new(repository: R) -> Self {
        Self { repository }
    }
}

fn team_id<P: entity_access::domain::models::RequiredPermission>(
    receipt: &EntityAccessReceipt<P>,
) -> Result<Uuid, Report<TaskStandardError>> {
    macro_uuid::string_to_uuid(&receipt.entity().entity_id)
        .map_err(|_| Report::new(TaskStandardError::InvalidReceipt))
}

impl<R: TaskStandardRepository> TaskStandardService for TaskStandardServiceImpl<R> {
    #[tracing::instrument(name = "teams.task_standard.get", skip_all, err)]
    async fn task_standard(
        &self,
        receipt: EntityAccessReceipt<MemberTeamRole>,
    ) -> Result<Option<TaskStandardSkill>, Report<TaskStandardError>> {
        let team_id = team_id(&receipt)?;
        self.task_standard_for_team(&team_id).await
    }

    #[tracing::instrument(
        name = "teams.task_standard.set",
        skip_all,
        fields(team_id, document_id = ?document_id),
        err
    )]
    async fn set_task_standard(
        &self,
        receipt: EntityAccessReceipt<AdminTeamRole>,
        document_id: Option<Uuid>,
    ) -> Result<Option<TaskStandardSkill>, Report<TaskStandardError>> {
        let team_id = team_id(&receipt)?;
        tracing::Span::current().record("team_id", tracing::field::display(team_id));
        let skill = match document_id {
            Some(document_id) => Some(
                self.repository
                    .skill_document(&document_id)
                    .await
                    .context(TaskStandardError::Storage)?
                    .ok_or_else(|| Report::new(TaskStandardError::NotASkill))?,
            ),
            None => None,
        };
        self.repository
            .set_task_skill(&team_id, document_id.as_ref())
            .await
            .context(TaskStandardError::Storage)?;
        Ok(skill)
    }

    async fn task_standard_for_team(
        &self,
        team_id: &Uuid,
    ) -> Result<Option<TaskStandardSkill>, Report<TaskStandardError>> {
        self.repository
            .task_skill(team_id)
            .await
            .context(TaskStandardError::Storage)
    }
}
