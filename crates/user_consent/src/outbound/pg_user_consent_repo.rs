//! PostgreSQL implementation of the [`UserConsentRepo`] port.

#[cfg(test)]
mod test;

use macro_user_id::user_id::MacroUserIdStr;
use sqlx::PgPool;

use crate::domain::models::{ConsentDecision, ConsentPurpose, PurposeState};
use crate::domain::ports::UserConsentRepo;
use crate::domain::terms::{AcceptWorkspaceTerms, TermsAcceptance, WorkspaceTermsRepo};

/// PostgreSQL-backed consent repository, on `user_consent_event`.
#[derive(Clone)]
pub struct PgUserConsentRepo {
    pool: PgPool,
}

impl PgUserConsentRepo {
    /// Create a repository backed by the given connection pool.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

impl UserConsentRepo for PgUserConsentRepo {
    type Err = sqlx::Error;

    #[tracing::instrument(err, skip_all)]
    async fn user_exists(&self, user_id: &MacroUserIdStr<'_>) -> Result<bool, Self::Err> {
        sqlx::query_scalar!(
            r#"SELECT EXISTS (SELECT 1 FROM "User" WHERE id = $1) AS "exists!""#,
            user_id.as_ref(),
        )
        .fetch_one(&self.pool)
        .await
    }

    #[tracing::instrument(err, skip_all)]
    async fn append(
        &self,
        user_id: &MacroUserIdStr<'_>,
        decision: &ConsentDecision,
    ) -> Result<(), Self::Err> {
        sqlx::query!(
            r#"
            INSERT INTO user_consent_event
                (user_id, purpose, granted, text_version, app_version, client, source)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            "#,
            user_id.as_ref(),
            decision.purpose.as_str(),
            decision.granted,
            decision.text_version,
            decision.app_version,
            decision.client,
            decision.source.as_str(),
        )
        .execute(&self.pool)
        .await?;
        Ok(())
    }

    #[tracing::instrument(err, skip_all)]
    async fn latest(
        &self,
        user_id: &str,
        purpose: ConsentPurpose,
    ) -> Result<Option<PurposeState>, Self::Err> {
        sqlx::query!(
            r#"
            SELECT granted, text_version, created_at
            FROM user_consent_event
            WHERE user_id = $1 AND purpose = $2
            ORDER BY created_at DESC, id DESC
            LIMIT 1
            "#,
            user_id,
            purpose.as_str(),
        )
        .map(|row| PurposeState {
            granted: row.granted,
            text_version: row.text_version,
            decided_at: row.created_at,
        })
        .fetch_optional(&self.pool)
        .await
    }

    #[tracing::instrument(err, skip_all)]
    async fn purge_ended(&self, retention_days: i32) -> Result<u64, Self::Err> {
        // Superseded rows older than the retention go. The latest row of
        // each purpose stays, even a refusal or withdrawal, until the account
        // is deleted, so the current decision remains provable. Terms acceptances are kept: each text
        // version is its own proof.
        let result = sqlx::query!(
            r#"
            DELETE FROM user_consent_event e
            WHERE e.purpose <> 'nutzungsbedingungen'
              AND e.created_at < now() - make_interval(days => $1)
              AND EXISTS (
                  SELECT 1
                  FROM user_consent_event newer
                  WHERE newer.user_id = e.user_id
                    AND newer.purpose = e.purpose
                    AND (newer.created_at, newer.id) > (e.created_at, e.id)
              )
            "#,
            retention_days,
        )
        .execute(&self.pool)
        .await?;
        Ok(result.rows_affected())
    }
}

impl WorkspaceTermsRepo for PgUserConsentRepo {
    #[tracing::instrument(err, skip_all)]
    async fn terms_acceptance(
        &self,
        user_id: &MacroUserIdStr<'_>,
        text_version: &str,
    ) -> Result<Option<TermsAcceptance>, Self::Err> {
        sqlx::query_as!(
            TermsAcceptance,
            r#"
            SELECT created_at AS accepted_at, client
            FROM user_consent_event
            WHERE user_id = $1
              AND text_version = $2
              AND purpose = 'nutzungsbedingungen'
            "#,
            user_id.as_ref(),
            text_version,
        )
        .fetch_optional(&self.pool)
        .await
    }

    #[tracing::instrument(err, skip_all)]
    async fn append_terms_acceptance(
        &self,
        user_id: &MacroUserIdStr<'_>,
        acceptance: &AcceptWorkspaceTerms,
    ) -> Result<(), Self::Err> {
        sqlx::query!(
            r#"
            INSERT INTO user_consent_event
                (user_id, purpose, granted, text_version, app_version, client, source)
            VALUES ($1, 'nutzungsbedingungen', true, $2, $3, $4, $5)
            ON CONFLICT (user_id, text_version) WHERE purpose = 'nutzungsbedingungen'
            DO NOTHING
            "#,
            user_id.as_ref(),
            acceptance.text_version,
            acceptance.app_version,
            acceptance.client.as_str(),
            acceptance.source.as_str(),
        )
        .execute(&self.pool)
        .await?;
        Ok(())
    }
}
