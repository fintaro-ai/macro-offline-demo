//! MacroDB-backed adapter for
//! [`crate::domain::task_standard::TaskStandardRepository`].
//!
//! Owns the `team_task_settings` row for each team. Skill documents are read
//! only to name them and to check they are still active markdown skills.

use rootcause::{Report, prelude::*};
use sqlx::PgPool;
use uuid::Uuid;

use crate::domain::task_standard::{TaskStandardRepository, TaskStandardSkill};

#[cfg(test)]
mod test;

/// Macrodb-backed [`TaskStandardRepository`].
#[derive(Clone, Debug)]
pub struct TaskStandardRepositoryImpl {
    pool: PgPool,
}

impl TaskStandardRepositoryImpl {
    /// Creates a new repository wrapping the given macrodb pool.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

fn skill(document_id: &str, name: String) -> Result<TaskStandardSkill, Report> {
    Ok(TaskStandardSkill {
        document_id: Uuid::parse_str(document_id).context("skill document id is not a uuid")?,
        name,
    })
}

impl TaskStandardRepository for TaskStandardRepositoryImpl {
    #[tracing::instrument(skip(self), err)]
    async fn task_skill(&self, team_id: &Uuid) -> Result<Option<TaskStandardSkill>, Report> {
        let row = sqlx::query!(
            r#"
            SELECT d.id, d.name
            FROM team_task_settings tts
            JOIN "Document" d ON d.id = tts.task_skill_document_id
            JOIN document_sub_type st ON st.document_id = d.id
            WHERE tts.team_id = $1
              AND d."deletedAt" IS NULL
              AND d."fileType" = 'md'
              AND st.sub_type = 'skill'
            "#,
            team_id,
        )
        .fetch_optional(&self.pool)
        .await?;

        row.map(|row| skill(&row.id, row.name)).transpose()
    }

    #[tracing::instrument(skip(self), err)]
    async fn skill_document(
        &self,
        document_id: &Uuid,
    ) -> Result<Option<TaskStandardSkill>, Report> {
        let row = sqlx::query!(
            r#"
            SELECT d.id, d.name
            FROM "Document" d
            JOIN document_sub_type st ON st.document_id = d.id
            WHERE d.id = $1
              AND d."deletedAt" IS NULL
              AND d."fileType" = 'md'
              AND st.sub_type = 'skill'
            "#,
            document_id.to_string(),
        )
        .fetch_optional(&self.pool)
        .await?;

        row.map(|row| skill(&row.id, row.name)).transpose()
    }

    #[tracing::instrument(skip(self), err)]
    async fn set_task_skill(
        &self,
        team_id: &Uuid,
        document_id: Option<&Uuid>,
    ) -> Result<(), Report> {
        sqlx::query!(
            r#"
            INSERT INTO team_task_settings (team_id, task_skill_document_id)
            VALUES ($1, $2)
            ON CONFLICT (team_id) DO UPDATE
            SET task_skill_document_id = EXCLUDED.task_skill_document_id,
                updated_at             = now()
            "#,
            team_id,
            document_id.map(Uuid::to_string),
        )
        .execute(&self.pool)
        .await?;

        Ok(())
    }
}
