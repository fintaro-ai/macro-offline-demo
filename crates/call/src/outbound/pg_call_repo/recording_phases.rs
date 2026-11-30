//! Native recording phases survive the transition from active to archived calls.

use super::*;
use crate::domain::models::CallRecordingPhase;

pub(super) async fn attach(
    pool: &PgPool,
    call_id: &Uuid,
    egress_id: &str,
    started_at: Option<DateTime<Utc>>,
    from_webhook: bool,
) -> Result<bool, sqlx::Error> {
    let mut tx = pool.begin().await?;

    // Take the same lock as archival before touching phase or compatibility rows.
    let active = sqlx::query_scalar!(
        "SELECT egress_id FROM calls WHERE id = $1 FOR UPDATE",
        call_id
    )
    .fetch_optional(tx.as_mut())
    .await?;
    let archived = if active.is_none() {
        sqlx::query_scalar!(
            "SELECT egress_id FROM call_records WHERE id = $1 FOR UPDATE",
            call_id
        )
        .fetch_optional(tx.as_mut())
        .await?
    } else {
        None
    };
    let Some(current_egress_id) = active.as_ref().or(archived.as_ref()) else {
        return Ok(false);
    };

    let known = sqlx::query!(
        "SELECT call_id, started_at FROM call_recording_phases WHERE id = $1",
        egress_id,
    )
    .fetch_optional(tx.as_mut())
    .await?;
    if known
        .as_ref()
        .is_some_and(|phase| phase.call_id != *call_id)
    {
        return Ok(false);
    }

    let current_started_at = sqlx::query_scalar!(
        "SELECT started_at FROM call_recording_phases WHERE id = $1",
        current_egress_id.as_deref(),
    )
    .fetch_optional(tx.as_mut())
    .await?;

    // A delayed webhook can register an unknown phase, including one whose
    // start response was lost. Only an explicit start can replace the pointer.
    let replace_current = match (
        current_egress_id.as_deref(),
        known.as_ref(),
        current_started_at,
    ) {
        (None, _, _) => true,
        (Some(current), _, _) if current == egress_id || from_webhook => false,
        (_, Some(phase), Some(current_start)) => phase.started_at > current_start,
        _ => true,
    };

    if replace_current && active.is_some() {
        sqlx::query!(
            r#"UPDATE calls
               SET egress_id = $2, recording_key = NULL, preview_url = NULL,
                   recording_started_at = CASE WHEN egress_id IS NULL THEN recording_started_at END
               WHERE id = $1"#,
            call_id,
            egress_id,
        )
        .execute(tx.as_mut())
        .await?;
    } else if replace_current {
        sqlx::query!(
            r#"UPDATE call_records
               SET egress_id = $2, recording_key = NULL, preview_url = NULL,
                   recording_started_at = CASE WHEN egress_id IS NULL THEN recording_started_at END
               WHERE id = $1"#,
            call_id,
            egress_id,
        )
        .execute(tx.as_mut())
        .await?;
    } else if known.is_none() {
        sqlx::query!(
            r#"INSERT INTO call_recording_phases (id, call_id, started_at)
               VALUES ($1, $2, COALESCE($3, clock_timestamp()))
               ON CONFLICT (id) DO NOTHING"#,
            egress_id,
            call_id,
            started_at,
        )
        .execute(tx.as_mut())
        .await?;
    }

    tx.commit().await?;
    Ok(active.is_some())
}

pub(super) async fn complete(
    pool: &PgPool,
    egress_id: &str,
    recording_key: Option<&str>,
    ended_at: DateTime<Utc>,
) -> Result<Option<CallRecordingCompletion>, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let Some(call_id) = sqlx::query_scalar!(
        "SELECT call_id FROM call_recording_phases WHERE id = $1",
        egress_id,
    )
    .fetch_optional(tx.as_mut())
    .await?
    else {
        return Ok(None);
    };

    // Keep the legacy single-file fields readable while the egress is current.
    // Acquire the parent row before the phase row, just as attachment does.
    let active = sqlx::query_scalar!(
        "SELECT channel_id FROM calls WHERE id = $1 FOR UPDATE",
        call_id
    )
    .fetch_optional(tx.as_mut())
    .await?;
    let archived = if active.is_none() {
        sqlx::query_scalar!(
            "SELECT channel_id FROM call_records WHERE id = $1 FOR UPDATE",
            call_id
        )
        .fetch_optional(tx.as_mut())
        .await?
    } else {
        None
    };
    let Some(channel_id) = active.or(archived) else {
        return Ok(None);
    };

    let file_ready = sqlx::query!(
        r#"
        UPDATE call_recording_phases
        SET ended_at = $2, recording_key = COALESCE(recording_key, $3)
        WHERE id = $1 AND recording_key IS NULL
        "#,
        egress_id,
        ended_at,
        recording_key,
    )
    .execute(tx.as_mut())
    .await?
    .rows_affected()
        > 0
        && recording_key.is_some();

    if file_ready {
        if active.is_some() {
            sqlx::query!(
                "UPDATE calls SET recording_key = $3 WHERE id = $1 AND egress_id = $2",
                call_id,
                egress_id,
                recording_key,
            )
            .execute(tx.as_mut())
            .await?;
        } else {
            sqlx::query!(
                "UPDATE call_records SET recording_key = $3 WHERE id = $1 AND egress_id = $2",
                call_id,
                egress_id,
                recording_key,
            )
            .execute(tx.as_mut())
            .await?;
        }
    }

    tx.commit().await?;
    Ok(file_ready.then_some(CallRecordingCompletion {
        call_id,
        channel_id,
        archived: archived.is_some(),
    }))
}

pub(super) async fn list(
    conn: &mut sqlx::PgConnection,
    call_id: &Uuid,
) -> Result<Vec<CallRecordingPhase>, sqlx::Error> {
    sqlx::query_as!(
        CallRecordingPhase,
        r#"
        SELECT id, COALESCE(media_started_at, started_at) AS "started_at!",
               started_at AS capture_started_at, ended_at,
               recording_key, NULL::text AS recording_url
        FROM call_recording_phases
        WHERE call_id = $1
        ORDER BY started_at, id
        "#,
        call_id,
    )
    .fetch_all(conn)
    .await
}
