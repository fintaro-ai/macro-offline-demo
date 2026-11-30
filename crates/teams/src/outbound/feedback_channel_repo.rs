//! MacroDB-backed adapter for
//! [`crate::domain::feedback_channel::FeedbackChannelRepository`].
//!
//! Owns `team.feedback_channel_id`, the marker that makes the feedback
//! channel idempotent.

#[cfg(test)]
mod test;

use std::collections::{HashMap, HashSet};
use std::sync::Arc;

use channels::domain::participant_policy::{ParticipantPolicy, ParticipantPolicyPermit};
use chrono::Utc;
use macro_user_id::user_id::MacroUserIdStr;
use sqlx::{PgPool, Postgres, Transaction, postgres::PgPoolOptions};
use uuid::Uuid;

use crate::domain::{
    feedback_channel::FeedbackChannelRepository,
    feedback_participant_policy::{
        FeedbackParticipantPolicy, FeedbackParticipantRepository, TeamAccount,
    },
    model::{DeletedTeamFeedback, RevokedFeedbackMemberships},
};

/// Construct the shared feedback policy over the primary database.
pub fn participant_policy(pool: PgPool, contacts: Option<&str>) -> Arc<dyn ParticipantPolicy> {
    Arc::new(FeedbackParticipantPolicy::new(
        FeedbackChannelRepositoryImpl::new(pool),
        contacts,
    ))
}

/// [`FeedbackChannelRepository`] over MacroDB.
#[derive(Debug, Clone)]
pub struct FeedbackChannelRepositoryImpl {
    pool: PgPool,
    membership_locks: PgPool,
}

struct TeamAccountRow {
    user_id: String,
    team_id: Uuid,
    is_agent: bool,
}

fn accounts_by_user(rows: Vec<TeamAccountRow>) -> HashMap<String, TeamAccount> {
    rows.into_iter()
        .map(|row| {
            (
                row.user_id,
                TeamAccount {
                    team_id: row.team_id,
                    is_agent: row.is_agent,
                },
            )
        })
        .collect()
}

impl FeedbackParticipantRepository for FeedbackChannelRepositoryImpl {
    #[tracing::instrument(skip_all, fields(channel_count = channels.len()), err)]
    async fn feedback_teams(&self, channels: &[Uuid]) -> anyhow::Result<Vec<Uuid>> {
        Ok(sqlx::query_scalar!(
            "SELECT id FROM team WHERE feedback_channel_id = ANY($1) AND feedback_channel_id IS NOT NULL",
            channels,
        ).fetch_all(&self.pool).await?)
    }

    #[tracing::instrument(skip_all, fields(user_count = users.len()), err)]
    async fn team_accounts(
        &self,
        users: &[String],
    ) -> anyhow::Result<(HashMap<String, TeamAccount>, ParticipantPolicyPermit)> {
        let mut tx = self.membership_locks.begin().await?;
        let rows = sqlx::query_as!(
            TeamAccountRow,
            r#"SELECT tu.user_id, tu.team_id, u."isAgent" AS is_agent
               FROM team_user tu JOIN "User" u ON u.id = tu.user_id
               WHERE tu.user_id = ANY($1)
               ORDER BY tu.user_id
               FOR SHARE OF tu, u"#,
            users,
        )
        .fetch_all(&mut *tx)
        .await?;
        Ok((accounts_by_user(rows), ParticipantPolicyPermit::holding(tx)))
    }
}

impl FeedbackChannelRepositoryImpl {
    /// Creates a new instance of FeedbackChannelRepositoryImpl
    pub fn new(pool: PgPool) -> Self {
        // Lock holders must leave room in the primary pool to save membership.
        let membership_locks = PgPoolOptions::new().max_connections(4).connect_lazy_with(
            pool.connect_options()
                .as_ref()
                .clone()
                .options([("lock_timeout", "5s"), ("statement_timeout", "10s")]),
        );
        Self {
            pool,
            membership_locks,
        }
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
}

/// Suspend every active feedback membership of an account whose team row was removed.
#[tracing::instrument(skip_all, err)]
pub(super) async fn suspend_feedback_memberships(
    transaction: &mut Transaction<'_, Postgres>,
    user: &MacroUserIdStr<'_>,
) -> Result<Option<RevokedFeedbackMemberships>, sqlx::Error> {
    // Postgres stores timestamps at microsecond precision.
    let revoked_at = Utc::now();
    let channel_ids = sqlx::query_scalar!(
        r#"UPDATE comms_channel_participants participant
           SET left_at = $2
           FROM team
           WHERE participant.user_id = $1 AND participant.left_at IS NULL
             AND participant.channel_id = team.feedback_channel_id
           RETURNING participant.channel_id"#,
        user.as_ref(),
        revoked_at,
    )
    .fetch_all(&mut **transaction)
    .await?;
    Ok(
        (!channel_ids.is_empty()).then_some(RevokedFeedbackMemberships {
            channel_ids,
            revoked_at,
        }),
    )
}

/// Restore only the memberships changed by the operation being compensated.
#[tracing::instrument(skip_all, err)]
pub(super) async fn restore_feedback_memberships(
    transaction: &mut Transaction<'_, Postgres>,
    user: &MacroUserIdStr<'_>,
    feedback: &RevokedFeedbackMemberships,
) -> Result<(), sqlx::Error> {
    sqlx::query!(
        r#"UPDATE comms_channel_participants
           SET left_at = NULL
           WHERE user_id = $1 AND channel_id = ANY($2) AND left_at = $3"#,
        user.as_ref(),
        &feedback.channel_ids,
        feedback.revoked_at,
    )
    .execute(&mut **transaction)
    .await?;
    Ok(())
}

/// Revoke feedback memberships for all accounts in a deleted team.
#[tracing::instrument(skip_all, fields(%team_id), err)]
pub(super) async fn suspend_deleting_team_memberships(
    transaction: &mut Transaction<'_, Postgres>,
    team_id: Uuid,
) -> Result<DeletedTeamFeedback, sqlx::Error> {
    sqlx::query!("SET LOCAL statement_timeout = '15s'")
        .execute(&mut **transaction)
        .await?;
    // Block new team members before freezing the existing memberships.
    let channel_id = sqlx::query_scalar!(
        "SELECT feedback_channel_id FROM team WHERE id = $1 FOR UPDATE",
        team_id
    )
    .fetch_optional(&mut **transaction)
    .await?
    .flatten();
    let members = sqlx::query_scalar!(
        "SELECT user_id FROM team_user WHERE team_id = $1 ORDER BY user_id FOR UPDATE",
        team_id,
    )
    .fetch_all(&mut **transaction)
    .await?;
    // Bound each participant update to indexed lookups, even for a large team.
    let mut revoked = Vec::new();
    for members in members.chunks(128) {
        let rows = sqlx::query!(
            r#"UPDATE comms_channel_participants participant
               SET left_at = NOW()
               FROM team
               WHERE participant.user_id = ANY($1) AND participant.left_at IS NULL AND team.id <> $2
                 AND participant.channel_id = team.feedback_channel_id
               RETURNING participant.user_id, participant.channel_id"#,
            members,
            team_id,
        )
        .fetch_all(&mut **transaction)
        .await?;
        revoked.extend(rows.into_iter().filter_map(|row| {
            MacroUserIdStr::try_from(row.user_id)
                .ok()
                .map(|user| (user, row.channel_id))
        }));
    }
    Ok(DeletedTeamFeedback {
        channel_id,
        revoked,
        participant_ids: Vec::new(),
    })
}

/// Delete the locked team's feedback channel inside the team deletion transaction.
#[tracing::instrument(skip_all, fields(%channel_id), err)]
pub(super) async fn delete_team_feedback_channel(
    transaction: &mut Transaction<'_, Postgres>,
    channel_id: Uuid,
) -> Result<Vec<MacroUserIdStr<'static>>, sqlx::Error> {
    let participant_ids = sqlx::query_scalar!(
        r#"
            SELECT user_id
            FROM comms_channel_participants
            WHERE channel_id = $1 AND left_at IS NULL
            ORDER BY user_id
            "#,
        channel_id,
    )
    .fetch_all(&mut **transaction)
    .await?;

    sqlx::query!(
        r#"
            DELETE FROM comms_channels
            WHERE id = $1
            "#,
        channel_id,
    )
    .execute(&mut **transaction)
    .await?;

    Ok(participant_ids
        .into_iter()
        .filter_map(|id| MacroUserIdStr::try_from(id).ok())
        .collect())
}
