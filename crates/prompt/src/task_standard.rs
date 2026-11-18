//! Names the team's task standard skill, so the agent reads it before it
//! creates or changes tasks.
//!
//! The standard is per team and only known at request time, so this line is
//! rendered by [`render`]. It carries the skill's name and id, never its
//! text: the agent reads the skill (`ReadSkill`, or `macro.tasks.standard()`
//! in code mode) only when it writes a task, with the user's own access.

/// The team task standard skill to name in the prompt.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TaskStandardSkill {
    /// The skill document's id.
    pub document_id: String,
    /// The skill's name.
    pub name: String,
}

/// One line telling the agent to read the team's task standard skill before
/// it creates or changes tasks.
#[must_use]
pub fn render(skill: &TaskStandardSkill) -> String {
    format!(
        "Your team's task standard is the skill \"{name}\" (id {id}). Before you create or change a task, read it (ReadSkill, or macro.tasks.standard() in code) and make the task follow it.\n",
        name = skill.name,
        id = skill.document_id,
    )
}

#[cfg(test)]
mod test;
