//! MacroDB-backed adapter for
//! [`crate::domain::feedback_channel::FeedbackChannelRepository`].
//!
//! Owns `team.feedback_channel_id`, the marker that makes the feedback
//! channel idempotent.

#[cfg(test)]
mod test;

use std::collections::HashSet;

use macro_user_id::user_id::MacroUserIdStr;
use sqlx::PgPool;
use uuid::Uuid;

use crate::domain::feedback_channel::FeedbackChannelRepository;

/// [`FeedbackChannelRepository`] over MacroDB.
#[derive(Clone)]
pub struct FeedbackChannelRepositoryImpl {
    pool: PgPool,
}

impl FeedbackChannelRepositoryImpl {
    /// Creates a new instance of FeedbackChannelRepositoryImpl
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl FeedbackChannelRepository for FeedbackChannelRepositoryImpl {
    #[tracing::instrument(skip_all, err)]
    async fn existing_users(
        &self,
        users: &[MacroUserIdStr<'static>],
    ) -> Result<HashSet<MacroUserIdStr<'static>>, anyhow::Error> {
        let ids: Vec<String> = users.iter().map(|user| user.as_ref().to_owned()).collect();
        let existing = sqlx::query_scalar!(r#"SELECT id FROM "User" WHERE id = ANY($1)"#, &ids)
            .fetch_all(&self.pool)
            .await?;
        let existing: HashSet<String> = existing.into_iter().collect();
        Ok(users
            .iter()
            .filter(|user| existing.contains(user.as_ref()))
            .cloned()
            .collect())
    }

    #[tracing::instrument(skip(self), err)]
    async fn feedback_channel_id(&self, team_id: Uuid) -> Result<Option<Uuid>, anyhow::Error> {
        let channel_id = sqlx::query_scalar!(
            "SELECT feedback_channel_id FROM team WHERE id = $1",
            team_id
        )
        .fetch_optional(&self.pool)
        .await?;
        Ok(channel_id.flatten())
    }

    #[tracing::instrument(skip(self), err)]
    async fn claim_feedback_channel(
        &self,
        team_id: Uuid,
        channel_id: Uuid,
    ) -> Result<bool, anyhow::Error> {
        let claimed = sqlx::query!(
            r#"
            UPDATE team
            SET feedback_channel_id = $2
            WHERE id = $1 AND feedback_channel_id IS NULL
            "#,
            team_id,
            channel_id
        )
        .execute(&self.pool)
        .await?;
        Ok(claimed.rows_affected() == 1)
    }
}
