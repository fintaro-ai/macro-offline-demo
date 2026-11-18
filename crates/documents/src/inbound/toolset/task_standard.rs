//! The team task standard attached to the results of tools that create or
//! change a task, so the agent checks its write against it.

use macro_user_id::user_id::MacroUserIdStr;
use schemars::JsonSchema;
use serde::Serialize;

use crate::domain::task_standard::TaskStandardSource;

#[cfg(test)]
mod test;

/// What the tool did to the task.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) enum TaskWrite {
    /// The tool created the task.
    Created,
    /// The tool changed an existing task.
    Changed,
}

/// The team's task standard skill, attached when the tool wrote a task.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, JsonSchema)]
#[serde(rename_all = "camelCase")]
pub struct TaskStandardNote {
    /// What to do with the standard.
    pub instruction: String,
    /// The skill document's id.
    pub document_id: uuid::Uuid,
    /// The skill's name.
    pub name: String,
    /// The skill's complete markdown instructions.
    pub markdown: String,
}

fn instruction(write: TaskWrite) -> String {
    let verb = match write {
        TaskWrite::Created => "created",
        TaskWrite::Changed => "changed",
    };
    format!(
        "Apply this team task standard to the task you just {verb} and fix the task if it does not comply."
    )
}

/// The user's team task standard for a task the tool just wrote, or `None`
/// when the team has none.
pub(super) async fn task_standard_note(
    source: &dyn TaskStandardSource,
    user_id: &MacroUserIdStr<'_>,
    write: TaskWrite,
) -> Option<TaskStandardNote> {
    let standard = source.task_standard(user_id).await?;
    Some(TaskStandardNote {
        instruction: instruction(write),
        document_id: standard.document_id,
        name: standard.name,
        markdown: standard.markdown,
    })
}
