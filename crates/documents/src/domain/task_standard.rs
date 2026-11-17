//! The team task standard the AI document tools hand to an agent that
//! creates or changes a task.
//!
//! A team admin picks one skill document as the team's task standard. The
//! source resolves it for the calling user, with that user's own access, so
//! agents only ever see a skill the user could read themselves.

use macro_user_id::user_id::MacroUserIdStr;

/// A team's task standard skill, as the calling user may read it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TaskStandard {
    /// The skill document's id.
    pub document_id: uuid::Uuid,
    /// The skill's name.
    pub name: String,
    /// The skill's complete markdown instructions.
    pub markdown: String,
}

/// Resolves the task standard of the user's team.
///
/// Object-safe (`#[async_trait]`) because the document tool context holds it
/// as `Arc<dyn TaskStandardSource>`.
#[async_trait::async_trait]
pub trait TaskStandardSource: Send + Sync + 'static {
    /// The task standard of `user_id`'s team, or `None` when the user has no
    /// team, the team has no task standard, or it cannot be read. Never
    /// fails: a missing standard must not stop a task write.
    async fn task_standard(&self, user_id: &MacroUserIdStr<'_>) -> Option<TaskStandard>;
}

/// The source for hosts that do not wire task standards: never one.
#[derive(Debug, Clone, Copy, Default)]
pub struct NoTaskStandard;

#[async_trait::async_trait]
impl TaskStandardSource for NoTaskStandard {
    async fn task_standard(&self, _user_id: &MacroUserIdStr<'_>) -> Option<TaskStandard> {
        None
    }
}
