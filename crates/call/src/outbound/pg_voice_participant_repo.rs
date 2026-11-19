//! Postgres fences one speaking worker across all DSS replicas.

use crate::domain::models::CallError;
use crate::domain::voice_participant::{
    LEASE_SECONDS, MAX_SESSION_SECONDS, STARTUP_SECONDS, VoiceDesiredStatus, VoiceFailure,
    VoiceParticipantPhase, VoiceParticipantRepository, VoiceParticipantSession,
    VoiceParticipantUpdateRequest, VoiceWorkerOperation, VoiceWorkerRequest,
};
use chrono::{DateTime, Duration, Utc};
use sqlx::{PgPool, Postgres, Transaction};
use uuid::Uuid;

/// Dedicated call-scoped metadata repository; no conversation content is persisted.
#[derive(Clone)]
pub struct PgVoiceParticipantRepo {
    pool: PgPool,
}

impl PgVoiceParticipantRepo {
    /// Use the host service's primary database pool.
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }

    async fn transaction(&self) -> Result<Transaction<'_, Postgres>, CallError> {
        let mut tx = self.pool.begin().await?;
        sqlx::query!("SET LOCAL statement_timeout = '3s'")
            .execute(tx.as_mut())
            .await?;
        sqlx::query!("SET LOCAL lock_timeout = '2s'")
            .execute(tx.as_mut())
            .await?;
        Ok(tx)
    }
}

struct VoiceRow {
    as_of: DateTime<Utc>,
    call_id: Uuid,
    generation: Uuid,
    desired_status: String,
    muted: bool,
    bot_id: Uuid,
    dispatch_id: Option<String>,
    worker_id: Option<Uuid>,
    lease_until: Option<DateTime<Utc>>,
    expires_at: DateTime<Utc>,
    started_at: DateTime<Utc>,
    control_version: i64,
    observed_version: i64,
    observed_status: String,
    failure: Option<String>,
}

impl TryFrom<VoiceRow> for VoiceParticipantSession {
    type Error = CallError;
    fn try_from(row: VoiceRow) -> Result<Self, Self::Error> {
        Ok(Self {
            as_of: row.as_of,
            call_id: row.call_id,
            generation: row.generation,
            desired_status: row.desired_status.parse().map_err(|_| stale())?,
            muted: row.muted,
            bot_id: row.bot_id,
            dispatch_id: row.dispatch_id,
            worker_id: row.worker_id,
            lease_until: row.lease_until,
            expires_at: row.expires_at,
            started_at: row.started_at,
            control_version: row.control_version,
            observed_version: row.observed_version,
            observed_status: row.observed_status.parse().map_err(|_| stale())?,
            failure: row
                .failure
                .map(|value| value.parse().map_err(|_| stale()))
                .transpose()?,
        })
    }
}

fn stale() -> CallError {
    CallError::Conflict("voice generation or lease is no longer current".to_string())
}

async fn locked(
    tx: &mut Transaction<'_, Postgres>,
    call_id: Uuid,
) -> Result<Option<VoiceParticipantSession>, CallError> {
    sqlx::query_as!(VoiceRow,
        "SELECT clock_timestamp() AS \"as_of!\", call_id, generation, desired_status, muted, bot_id, dispatch_id, worker_id, lease_until, expires_at, started_at, control_version, observed_version, observed_status, failure FROM call_voice_sessions WHERE call_id = $1 FOR UPDATE", call_id)
        .fetch_optional(tx.as_mut()).await?.map(TryInto::try_into).transpose()
}

#[async_trait::async_trait]
impl VoiceParticipantRepository for PgVoiceParticipantRepo {
    #[tracing::instrument(skip_all, fields(call_id = %call_id), err)]
    async fn get(&self, call_id: Uuid) -> Result<Option<VoiceParticipantSession>, CallError> {
        sqlx::query_as!(VoiceRow,
            "SELECT clock_timestamp() AS \"as_of!\", call_id, generation, desired_status, muted, bot_id, dispatch_id, worker_id, lease_until, expires_at, started_at, control_version, observed_version, observed_status, failure FROM call_voice_sessions WHERE call_id = $1", call_id)
            .fetch_optional(&self.pool).await?.map(TryInto::try_into).transpose()
    }

    #[tracing::instrument(skip_all, fields(call_id = %call_id), err)]
    async fn ensure(
        &self,
        call_id: Uuid,
        expected: Option<Uuid>,
        max_sessions: i64,
    ) -> Result<(VoiceParticipantSession, bool), CallError> {
        if !(1..=16).contains(&max_sessions) {
            return Err(CallError::InvalidRequest(
                "invalid voice capacity".to_string(),
            ));
        }
        let mut tx = self.transaction().await?;
        // A global admission guard covers the bounded capacity check and allocation across replicas.
        sqlx::query!("SELECT pg_advisory_xact_lock(782350617)")
            .execute(tx.as_mut())
            .await?;
        // Serialize with call archival; never allocate voice for a call that already ended.
        let active = sqlx::query_scalar!("SELECT id FROM calls WHERE id = $1 FOR UPDATE", call_id)
            .fetch_optional(tx.as_mut())
            .await?;
        if active.is_none() {
            return Err(CallError::Ended);
        }
        let previous = locked(&mut tx, call_id).await?;
        let now = sqlx::query_scalar!("SELECT clock_timestamp() AS \"now!\"")
            .fetch_one(tx.as_mut())
            .await?;
        let mut version = 1;
        if let Some(row) = &previous {
            if expected.is_some_and(|generation| generation != row.generation) {
                return Err(stale());
            }
            let lease_active = row.lease_until.is_some_and(|until| until > now);
            let starting = row.worker_id.is_none()
                && row.started_at + Duration::seconds(STARTUP_SECONDS) > now;
            if row.desired_status != VoiceDesiredStatus::Removed
                && row.expires_at > now
                && (lease_active || starting)
            {
                tx.commit().await?;
                return Ok((row.clone(), false));
            }
            if expected != Some(row.generation) || lease_active {
                return Err(stale());
            }
            if row.started_at + Duration::seconds(10) > now {
                return Err(CallError::RateLimited);
            }
            version = row.control_version + 1;
        } else if expected.is_some() {
            return Err(stale());
        }
        let capacity = sqlx::query_scalar!(
            "SELECT COUNT(*) AS \"count!\" FROM (SELECT call_id FROM (SELECT call_id FROM call_voice_sessions WHERE lease_until > now() AND observed_status <> 'stopped' UNION ALL SELECT call_id FROM call_voice_sessions WHERE desired_status <> 'removed' AND expires_at > now() AND worker_id IS NULL AND started_at > now() - interval '30 seconds') AS leased LIMIT $1) AS active", max_sessions)
            .fetch_one(tx.as_mut()).await?;
        if capacity >= max_sessions {
            return Err(CallError::Conflict("voice capacity reached".to_string()));
        }
        let generation = macro_uuid::generate_uuid_v7();
        let bot_id = Uuid::new_v4();
        let expires_at = now + Duration::seconds(MAX_SESSION_SECONDS);
        sqlx::query!(
            "INSERT INTO call_voice_sessions (call_id, generation, desired_status, bot_id, expires_at, control_version, prune_after) VALUES ($1,$2,'running',$3,$4,$5,$4::timestamptz + interval '6 hours') ON CONFLICT (call_id) DO UPDATE SET generation = EXCLUDED.generation, desired_status = 'running', muted = false, bot_id = EXCLUDED.bot_id, dispatch_id = NULL, worker_id = NULL, lease_until = NULL, expires_at = EXCLUDED.expires_at, prune_after = EXCLUDED.prune_after, started_at = now(), control_version = EXCLUDED.control_version, observed_version = 0, observed_status = 'connecting', failure = NULL, updated_at = now()",
            call_id, generation, bot_id, expires_at, version).execute(tx.as_mut()).await?;
        let row = locked(&mut tx, call_id).await?.ok_or_else(stale)?;
        tx.commit().await?;
        Ok((row, true))
    }

    #[tracing::instrument(skip_all, fields(call_id = %call_id), err)]
    async fn update(
        &self,
        call_id: Uuid,
        request: VoiceParticipantUpdateRequest,
    ) -> Result<VoiceParticipantSession, CallError> {
        let mut tx = self.transaction().await?;
        let row = locked(&mut tx, call_id).await?.ok_or_else(stale)?;
        if row.generation != request.generation
            || row.control_version != request.expected_control_version
            || row.desired_status == VoiceDesiredStatus::Removed
            || row.expires_at
                <= sqlx::query_scalar!("SELECT clock_timestamp() AS \"now!\"")
                    .fetch_one(tx.as_mut())
                    .await?
        {
            return Err(stale());
        }
        let desired = if request.paused { "paused" } else { "running" };
        sqlx::query!("UPDATE call_voice_sessions SET desired_status = $3, muted = $4, control_version = control_version + CASE WHEN desired_status <> $3 OR muted <> $4 THEN 1 ELSE 0 END, updated_at = now() WHERE call_id = $1 AND generation = $2", call_id, request.generation, desired, request.muted)
            .execute(tx.as_mut()).await?;
        let row = locked(&mut tx, call_id).await?.ok_or_else(stale)?;
        tx.commit().await?;
        Ok(row)
    }

    #[tracing::instrument(skip_all, fields(call_id = %call_id), err)]
    async fn remove(
        &self,
        call_id: Uuid,
        generation: Uuid,
        failure: Option<VoiceFailure>,
    ) -> Result<VoiceParticipantSession, CallError> {
        let mut tx = self.transaction().await?;
        let row = locked(&mut tx, call_id).await?.ok_or_else(stale)?;
        if row.generation != generation {
            return Err(stale());
        }
        sqlx::query!("UPDATE call_voice_sessions SET desired_status = 'removed', control_version = control_version + CASE WHEN desired_status <> 'removed' THEN 1 ELSE 0 END, failure = COALESCE($3,failure), updated_at = now() WHERE call_id = $1 AND generation = $2", call_id, generation, failure.map(|value| value.as_ref().to_string()))
            .execute(tx.as_mut()).await?;
        let row = locked(&mut tx, call_id).await?.ok_or_else(stale)?;
        tx.commit().await?;
        Ok(row)
    }

    #[tracing::instrument(skip_all, fields(call_id = %call_id), err)]
    async fn set_dispatch(
        &self,
        call_id: Uuid,
        generation: Uuid,
        dispatch_id: &str,
    ) -> Result<bool, CallError> {
        let result = sqlx::query!("UPDATE call_voice_sessions SET dispatch_id = $3, updated_at = now() WHERE call_id = $1 AND generation = $2 AND desired_status <> 'removed' AND expires_at > now() AND (dispatch_id IS NULL OR dispatch_id = $3)", call_id, generation, dispatch_id)
            .execute(&self.pool).await?;
        Ok(result.rows_affected() == 1)
    }

    #[tracing::instrument(skip_all, err)]
    async fn prune(&self) -> Result<(), CallError> {
        let mut tx = self.transaction().await?;
        // Materialize the bounded due set before checking active calls. Deferring retained rows
        // advances the cursor so a long-running call cannot starve orphan cleanup behind it.
        sqlx::query!(r#"
            WITH due AS MATERIALIZED (
                SELECT call_id, expires_at, lease_until FROM call_voice_sessions
                WHERE prune_after <= now()
                ORDER BY prune_after, call_id LIMIT 100 FOR UPDATE SKIP LOCKED
            ), eligibility AS MATERIALIZED (
                SELECT due.call_id,
                    (due.expires_at < now() - interval '6 hours'
                     AND (due.lease_until IS NULL OR due.lease_until < now())
                     AND NOT EXISTS (SELECT 1 FROM calls WHERE calls.id = due.call_id)) AS eligible
                FROM due
            ), deferred AS (
                UPDATE call_voice_sessions AS retained
                SET prune_after = GREATEST(now() + interval '1 hour', retained.expires_at + interval '6 hours', COALESCE(retained.lease_until, now()))
                FROM eligibility WHERE retained.call_id = eligibility.call_id AND NOT eligibility.eligible
            )
            DELETE FROM call_voice_sessions AS expired USING eligibility
            WHERE expired.call_id = eligibility.call_id AND eligibility.eligible
        "#).execute(tx.as_mut()).await?;
        tx.commit().await?;
        Ok(())
    }

    #[tracing::instrument(skip_all, fields(call_id = %call_id), err)]
    async fn worker(
        &self,
        call_id: Uuid,
        request: &VoiceWorkerRequest,
        operation: VoiceWorkerOperation,
    ) -> Result<VoiceParticipantSession, CallError> {
        if request.dispatch_id.is_empty() || request.dispatch_id.len() > 128 {
            return Err(stale());
        }
        if request.observed_status.is_some_and(|status| {
            !matches!(
                status,
                VoiceParticipantPhase::Connecting
                    | VoiceParticipantPhase::Listening
                    | VoiceParticipantPhase::Speaking
                    | VoiceParticipantPhase::Paused
                    | VoiceParticipantPhase::Stopped
                    | VoiceParticipantPhase::Error
            )
        }) {
            return Err(CallError::InvalidRequest(
                "invalid voice observation".to_string(),
            ));
        }
        let mut tx = self.transaction().await?;
        if !matches!(operation, VoiceWorkerOperation::Release) {
            let active =
                sqlx::query_scalar!("SELECT id FROM calls WHERE id = $1 FOR UPDATE", call_id)
                    .fetch_optional(tx.as_mut())
                    .await?;
            if active.is_none() {
                return Err(CallError::Ended);
            }
        }
        let row = locked(&mut tx, call_id).await?.ok_or_else(stale)?;
        let now = sqlx::query_scalar!("SELECT clock_timestamp() AS \"now!\"")
            .fetch_one(tx.as_mut())
            .await?;
        if row.generation != request.generation
            || row
                .dispatch_id
                .as_deref()
                .is_some_and(|id| id != request.dispatch_id)
        {
            return Err(stale());
        }
        match operation {
            VoiceWorkerOperation::Claim => {
                if row.desired_status == VoiceDesiredStatus::Removed
                    || row.expires_at <= now
                    || row.started_at + Duration::seconds(STARTUP_SECONDS) <= now
                    || row.worker_id.is_some_and(|id| id != request.worker_id)
                {
                    return Err(stale());
                }
                if row.worker_id.is_some() && row.lease_until.is_none_or(|until| until <= now) {
                    return Err(stale());
                }
            }
            VoiceWorkerOperation::Heartbeat | VoiceWorkerOperation::Release => {
                if row.worker_id != Some(request.worker_id)
                    || row.lease_until.is_none_or(|until| until <= now)
                {
                    return Err(stale());
                }
            }
        }
        let version = request.control_version.unwrap_or(0);
        if version < 0 || version > row.control_version {
            return Err(stale());
        }
        let release = matches!(operation, VoiceWorkerOperation::Release);
        if release
            && !matches!(
                request.observed_status,
                Some(VoiceParticipantPhase::Stopped | VoiceParticipantPhase::Error)
            )
        {
            return Err(stale());
        }
        // A room-grant/policy renewal is not an observation or a control
        // acknowledgment. Preserve both fields until the worker reports them.
        let version = if request.observed_status.is_some() {
            version
        } else {
            row.observed_version
        };
        let observed = request.observed_status.unwrap_or(row.observed_status);
        let desired = if release || row.expires_at <= now {
            VoiceDesiredStatus::Removed
        } else {
            row.desired_status
        };
        let lease_until = if release {
            now
        } else if row.desired_status == VoiceDesiredStatus::Removed {
            row.lease_until.unwrap_or(now)
        } else {
            std::cmp::min(now + Duration::seconds(LEASE_SECONDS), row.expires_at)
        };
        sqlx::query!("UPDATE call_voice_sessions SET worker_id = $3, dispatch_id = $4, lease_until = $5, control_version = control_version + CASE WHEN desired_status <> $6 THEN 1 ELSE 0 END, desired_status = $6, failure = CASE WHEN $8 = 'error' THEN 'provider_error' ELSE failure END, observed_status = CASE WHEN $7 >= observed_version THEN $8 ELSE observed_status END, observed_version = GREATEST(observed_version,$7), updated_at = now() WHERE call_id = $1 AND generation = $2", call_id, request.generation, request.worker_id, request.dispatch_id, lease_until, desired.as_ref(), version, observed.as_ref())
            .execute(tx.as_mut()).await?;
        let row = locked(&mut tx, call_id).await?.ok_or_else(stale)?;
        tx.commit().await?;
        Ok(row)
    }
}

#[cfg(test)]
mod test;
