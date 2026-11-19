use super::*;
use crate::domain::voice_participant::{VoiceDesiredStatus, VoiceParticipantPhase};
use macro_db_migrator::MACRO_DB_MIGRATIONS;
use std::sync::Arc;
use tokio::sync::Barrier;

const CALL: Uuid = Uuid::from_u128(0xca110);

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn two_replicas_add_once_and_two_workers_claim_once(pool: PgPool) -> anyhow::Result<()> {
    let first = PgVoiceParticipantRepo::new(pool.clone());
    let second = PgVoiceParticipantRepo::new(pool);
    let barrier = Arc::new(Barrier::new(2));
    let gate = barrier.clone();
    let (a, b) = tokio::join!(
        async {
            gate.wait().await;
            first.ensure(CALL, None, 2).await
        },
        async {
            barrier.wait().await;
            second.ensure(CALL, None, 2).await
        }
    );
    let (a, created_a) = a?;
    let (b, created_b) = b?;
    assert_ne!(created_a, created_b);
    assert_eq!(a.generation, b.generation);
    let request_a = VoiceWorkerRequest {
        generation: a.generation,
        worker_id: Uuid::from_u128(11),
        dispatch_id: "dispatch".to_string(),
        observed_status: None,
        control_version: None,
    };
    let request_b = VoiceWorkerRequest {
        worker_id: Uuid::from_u128(12),
        ..request_a.clone()
    };
    let (a, b) = tokio::join!(
        first.worker(CALL, &request_a, VoiceWorkerOperation::Claim),
        second.worker(CALL, &request_b, VoiceWorkerOperation::Claim)
    );
    assert_ne!(a.is_ok(), b.is_ok());
    Ok(())
}

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn remove_before_join_rejects_delayed_worker_and_fences_stale_controls(
    pool: PgPool,
) -> anyhow::Result<()> {
    let repo = PgVoiceParticipantRepo::new(pool.clone());
    let (row, _) = repo.ensure(CALL, None, 2).await?;
    repo.remove(CALL, row.generation, None).await?;
    let delayed = VoiceWorkerRequest {
        generation: row.generation,
        worker_id: Uuid::from_u128(11),
        dispatch_id: "dispatch".to_string(),
        observed_status: None,
        control_version: None,
    };
    assert!(
        repo.worker(CALL, &delayed, VoiceWorkerOperation::Claim)
            .await
            .is_err()
    );
    assert!(
        !repo
            .set_dispatch(CALL, row.generation, "late-dispatch")
            .await?
    );
    sqlx::query!("UPDATE call_voice_sessions SET started_at = now() - interval '11 seconds' WHERE call_id = $1",CALL).execute(&pool).await?;
    let (new, created) = repo.ensure(CALL, Some(row.generation), 2).await?;
    assert!(created);
    assert_ne!(new.generation, row.generation);
    assert!(new.control_version > row.control_version);
    assert!(
        repo.update(
            CALL,
            VoiceParticipantUpdateRequest {
                generation: row.generation,
                expected_control_version: row.control_version,
                paused: true,
                muted: false
            }
        )
        .await
        .is_err()
    );
    assert!(repo.remove(CALL, row.generation, None).await.is_err());
    assert!(
        repo.worker(CALL, &delayed, VoiceWorkerOperation::Claim)
            .await
            .is_err()
    );
    Ok(())
}

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn stopping_provider_holds_global_capacity_until_release(pool: PgPool) -> anyhow::Result<()> {
    let repo = PgVoiceParticipantRepo::new(pool.clone());
    let (row, _) = repo.ensure(CALL, None, 1).await?;
    let request = VoiceWorkerRequest {
        generation: row.generation,
        worker_id: Uuid::from_u128(11),
        dispatch_id: "dispatch".to_string(),
        observed_status: Some(VoiceParticipantPhase::Listening),
        control_version: Some(row.control_version),
    };
    repo.worker(CALL, &request, VoiceWorkerOperation::Claim)
        .await?;
    let removed = repo.remove(CALL, row.generation, None).await?;
    assert_eq!(removed.status(true).status, VoiceParticipantPhase::Stopping);
    let other = Uuid::from_u128(0xca220);
    sqlx::query!("INSERT INTO calls (id,channel_id,room_name,created_by,share_permission_id) VALUES ($1,'00000000-0000-0000-0000-000000000c02','second-room','macro|user@example.com','00000000-0000-0000-0000-00000000sp01')",other).execute(&pool).await?;
    assert!(repo.ensure(other, None, 1).await.is_err());
    let release = VoiceWorkerRequest {
        observed_status: Some(VoiceParticipantPhase::Stopped),
        control_version: Some(removed.control_version),
        ..request
    };
    let stopped = repo
        .worker(CALL, &release, VoiceWorkerOperation::Release)
        .await?;
    assert_eq!(stopped.status(true).status, VoiceParticipantPhase::Stopped);
    assert!(repo.ensure(other, None, 1).await?.1);
    Ok(())
}

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn worker_restart_cannot_reclaim_expired_generation(pool: PgPool) -> anyhow::Result<()> {
    let repo = PgVoiceParticipantRepo::new(pool.clone());
    let (row, _) = repo.ensure(CALL, None, 2).await?;
    let request = VoiceWorkerRequest {
        generation: row.generation,
        worker_id: Uuid::from_u128(11),
        dispatch_id: "dispatch".to_string(),
        observed_status: None,
        control_version: None,
    };
    repo.worker(CALL, &request, VoiceWorkerOperation::Claim)
        .await?;
    sqlx::query!("UPDATE call_voice_sessions SET lease_until=now()-interval '1 second', started_at=now()-interval '11 seconds' WHERE call_id=$1",CALL).execute(&pool).await?;
    assert!(
        repo.worker(CALL, &request, VoiceWorkerOperation::Claim)
            .await
            .is_err()
    );
    let replacement = VoiceWorkerRequest {
        worker_id: Uuid::from_u128(12),
        ..request.clone()
    };
    assert!(
        repo.worker(CALL, &replacement, VoiceWorkerOperation::Claim)
            .await
            .is_err()
    );
    assert!(
        repo.worker(CALL, &request, VoiceWorkerOperation::Heartbeat)
            .await
            .is_err()
    );
    let (new, _) = repo.ensure(CALL, Some(row.generation), 2).await?;
    assert_ne!(new.generation, row.generation);
    Ok(())
}

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn expired_and_archived_calls_cannot_admit_and_release_survives_archival(
    pool: PgPool,
) -> anyhow::Result<()> {
    let repo = PgVoiceParticipantRepo::new(pool.clone());
    let (row, _) = repo.ensure(CALL, None, 2).await?;
    let request = VoiceWorkerRequest {
        generation: row.generation,
        worker_id: Uuid::from_u128(11),
        dispatch_id: "dispatch".to_string(),
        observed_status: None,
        control_version: None,
    };
    repo.worker(CALL, &request, VoiceWorkerOperation::Claim)
        .await?;
    sqlx::query!("DELETE FROM calls WHERE id=$1", CALL)
        .execute(&pool)
        .await?;
    assert!(
        repo.worker(CALL, &request, VoiceWorkerOperation::Heartbeat)
            .await
            .is_err()
    );
    let release = VoiceWorkerRequest {
        observed_status: Some(VoiceParticipantPhase::Stopped),
        ..request
    };
    assert_eq!(
        repo.worker(CALL, &release, VoiceWorkerOperation::Release)
            .await?
            .desired_status,
        VoiceDesiredStatus::Removed
    );
    assert!(repo.ensure(CALL, None, 2).await.is_err());
    Ok(())
}

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn pause_mute_versions_are_idempotent_and_hard_expiry_cannot_extend(
    pool: PgPool,
) -> anyhow::Result<()> {
    let repo = PgVoiceParticipantRepo::new(pool.clone());
    let (row, _) = repo.ensure(CALL, None, 2).await?;
    let paused = repo
        .update(
            CALL,
            VoiceParticipantUpdateRequest {
                generation: row.generation,
                expected_control_version: row.control_version,
                paused: true,
                muted: true,
            },
        )
        .await?;
    let repeated = repo
        .update(
            CALL,
            VoiceParticipantUpdateRequest {
                generation: row.generation,
                expected_control_version: paused.control_version,
                paused: true,
                muted: true,
            },
        )
        .await?;
    assert_eq!(paused.control_version, repeated.control_version);
    let request = VoiceWorkerRequest {
        generation: row.generation,
        worker_id: Uuid::from_u128(11),
        dispatch_id: "dispatch".to_string(),
        observed_status: Some(VoiceParticipantPhase::Paused),
        control_version: Some(paused.control_version),
    };
    let claimed = repo
        .worker(CALL, &request, VoiceWorkerOperation::Claim)
        .await?;
    assert_eq!(claimed.status(true).status, VoiceParticipantPhase::Paused);
    sqlx::query!(
        "UPDATE call_voice_sessions SET expires_at=now()-interval '1 second' WHERE call_id=$1",
        CALL
    )
    .execute(&pool)
    .await?;
    let expired = repo
        .worker(CALL, &request, VoiceWorkerOperation::Heartbeat)
        .await?;
    assert_eq!(expired.desired_status, VoiceDesiredStatus::Removed);
    assert!(expired.lease_until.is_some_and(|until| until <= Utc::now()));
    Ok(())
}

#[sqlx::test(migrator = "MACRO_DB_MIGRATIONS")]
async fn tombstone_pruning_is_bounded_and_never_deletes_an_active_lease(
    pool: PgPool,
) -> anyhow::Result<()> {
    let repo = PgVoiceParticipantRepo::new(pool.clone());
    let ids: Vec<Uuid> = (0..101).map(|_| macro_uuid::generate_uuid_v7()).collect();
    sqlx::query!("INSERT INTO call_voice_sessions (call_id,generation,bot_id,desired_status,expires_at,observed_status) SELECT id,id,id,'removed',now()-interval '7 hours','stopped' FROM unnest($1::uuid[]) AS id",&ids).execute(&pool).await?;
    let leased = macro_uuid::generate_uuid_v7();
    sqlx::query!("INSERT INTO call_voice_sessions (call_id,generation,bot_id,desired_status,expires_at,lease_until) VALUES ($1,$1,$1,'removed',now()-interval '7 hours',now()+interval '10 seconds')",leased).execute(&pool).await?;
    repo.prune().await?;
    assert!(repo.get(leased).await?.is_some());
    assert_eq!(
        sqlx::query_scalar!("SELECT COUNT(*) AS \"count!\" FROM call_voice_sessions")
            .fetch_one(&pool)
            .await?,
        2
    );
    Ok(())
}

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn long_active_calls_keep_versions_without_starving_orphan_retention(
    pool: PgPool,
) -> anyhow::Result<()> {
    let repo = PgVoiceParticipantRepo::new(pool.clone());
    let mut active: Vec<Uuid> = (0..99).map(|_| macro_uuid::generate_uuid_v7()).collect();
    active.push(CALL);
    sqlx::query!("INSERT INTO calls (id,room_name,created_by,share_permission_id) SELECT id,id::text,'macro|user@example.com','00000000-0000-0000-0000-00000000sp01' FROM unnest($1::uuid[]) AS id ON CONFLICT DO NOTHING",&active).execute(&pool).await?;
    sqlx::query!("INSERT INTO call_voice_sessions (call_id,generation,bot_id,desired_status,expires_at,started_at,control_version,observed_version,observed_status,prune_after) SELECT id,id,id,'removed',now()-interval '7 hours',now()-interval '8 hours',17,17,'stopped',now()-interval '2 days' FROM unnest($1::uuid[]) AS id",&active).execute(&pool).await?;
    let orphan = macro_uuid::generate_uuid_v7();
    sqlx::query!("INSERT INTO call_voice_sessions (call_id,generation,bot_id,desired_status,expires_at,observed_status,prune_after) VALUES ($1,$1,$1,'removed',now()-interval '7 hours','stopped',now()-interval '1 day')",orphan).execute(&pool).await?;
    repo.prune().await?;
    let retained = repo
        .get(CALL)
        .await?
        .expect("an active call retains its fencing row");
    assert_eq!(retained.generation, CALL);
    assert_eq!(retained.control_version, 17);
    assert!(repo.get(orphan).await?.is_some());
    repo.prune().await?;
    assert!(repo.get(orphan).await?.is_none());
    let (next, created) = repo.ensure(CALL, Some(CALL), 2).await?;
    assert!(created);
    assert_eq!(next.control_version, 18);
    Ok(())
}

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn stale_full_snapshots_cannot_undo_another_clients_controls(
    pool: PgPool,
) -> anyhow::Result<()> {
    let first = PgVoiceParticipantRepo::new(pool.clone());
    let second = PgVoiceParticipantRepo::new(pool);
    let (initial, _) = first.ensure(CALL, None, 2).await?;
    let snapshot = second.get(CALL).await?.unwrap();
    let muted = first
        .update(
            CALL,
            VoiceParticipantUpdateRequest {
                generation: initial.generation,
                expected_control_version: initial.control_version,
                paused: false,
                muted: true,
            },
        )
        .await?;
    assert!(matches!(
        second
            .update(
                CALL,
                VoiceParticipantUpdateRequest {
                    generation: snapshot.generation,
                    expected_control_version: snapshot.control_version,
                    paused: false,
                    muted: false,
                }
            )
            .await,
        Err(CallError::Conflict(_))
    ));
    assert!(second.get(CALL).await?.unwrap().muted);
    let paused = first
        .update(
            CALL,
            VoiceParticipantUpdateRequest {
                generation: initial.generation,
                expected_control_version: muted.control_version,
                paused: true,
                muted: true,
            },
        )
        .await?;
    assert!(matches!(
        second
            .update(
                CALL,
                VoiceParticipantUpdateRequest {
                    generation: initial.generation,
                    expected_control_version: muted.control_version,
                    paused: false,
                    muted: false,
                }
            )
            .await,
        Err(CallError::Conflict(_))
    ));
    let current = second.get(CALL).await?.unwrap();
    assert_eq!(current.desired_status, VoiceDesiredStatus::Paused);
    assert_eq!(current.control_version, paused.control_version);
    assert!(current.muted);
    Ok(())
}

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn stale_worker_observation_cannot_acknowledge_newer_controls(
    pool: PgPool,
) -> anyhow::Result<()> {
    let repo = PgVoiceParticipantRepo::new(pool);
    let (initial, _) = repo.ensure(CALL, None, 2).await?;
    let request = VoiceWorkerRequest {
        generation: initial.generation,
        worker_id: Uuid::from_u128(11),
        dispatch_id: "dispatch".into(),
        observed_status: Some(VoiceParticipantPhase::Listening),
        control_version: Some(initial.control_version),
    };
    repo.worker(CALL, &request, VoiceWorkerOperation::Claim)
        .await?;
    let paused = repo
        .update(
            CALL,
            VoiceParticipantUpdateRequest {
                generation: initial.generation,
                expected_control_version: initial.control_version,
                paused: true,
                muted: false,
            },
        )
        .await?;
    let acknowledged = VoiceWorkerRequest {
        observed_status: Some(VoiceParticipantPhase::Paused),
        control_version: Some(paused.control_version),
        ..request.clone()
    };
    repo.worker(CALL, &acknowledged, VoiceWorkerOperation::Heartbeat)
        .await?;
    let stale = repo
        .worker(CALL, &request, VoiceWorkerOperation::Heartbeat)
        .await?;
    assert_eq!(stale.observed_version, paused.control_version);
    assert_eq!(stale.observed_status, VoiceParticipantPhase::Paused);
    Ok(())
}

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn provider_error_requires_confirmed_release_then_explicit_fresh_generation(
    pool: PgPool,
) -> anyhow::Result<()> {
    let repo = PgVoiceParticipantRepo::new(pool.clone());
    let (initial, _) = repo.ensure(CALL, None, 2).await?;
    let request = VoiceWorkerRequest {
        generation: initial.generation,
        worker_id: Uuid::from_u128(11),
        dispatch_id: "dispatch".into(),
        observed_status: Some(VoiceParticipantPhase::Listening),
        control_version: Some(initial.control_version),
    };
    repo.worker(CALL, &request, VoiceWorkerOperation::Claim)
        .await?;
    let stopped = repo
        .worker(
            CALL,
            &VoiceWorkerRequest {
                observed_status: Some(VoiceParticipantPhase::Error),
                ..request.clone()
            },
            VoiceWorkerOperation::Release,
        )
        .await?;
    assert_eq!(
        stopped.failure,
        Some(crate::domain::voice_participant::VoiceFailure::ProviderError)
    );
    assert_eq!(stopped.desired_status, VoiceDesiredStatus::Removed);
    assert!(repo.ensure(CALL, None, 2).await.is_err());
    assert!(
        repo.worker(CALL, &request, VoiceWorkerOperation::Claim)
            .await
            .is_err()
    );
    sqlx::query!(
        "UPDATE call_voice_sessions SET started_at = now() - interval '11 seconds' WHERE call_id = $1",
        CALL
    )
    .execute(&pool)
    .await?;
    let (fresh, created) = repo.ensure(CALL, Some(initial.generation), 2).await?;
    assert!(created);
    assert_ne!(fresh.generation, initial.generation);
    assert!(fresh.failure.is_none());
    Ok(())
}

#[sqlx::test(
    fixtures(path = "../../../fixtures", scripts("call_repo")),
    migrator = "MACRO_DB_MIGRATIONS"
)]
async fn renewal_without_observation_preserves_speaking_and_does_not_ack_controls(
    pool: PgPool,
) -> anyhow::Result<()> {
    let repo = PgVoiceParticipantRepo::new(pool);
    let (row, _) = repo.ensure(CALL, None, 2).await?;
    let mut request = VoiceWorkerRequest {
        generation: row.generation,
        worker_id: Uuid::from_u128(11),
        dispatch_id: "dispatch".into(),
        observed_status: Some(VoiceParticipantPhase::Speaking),
        control_version: Some(row.control_version),
    };
    let speaking = repo
        .worker(CALL, &request, VoiceWorkerOperation::Claim)
        .await?;
    request.observed_status = None;
    let renewed = repo
        .worker(CALL, &request, VoiceWorkerOperation::Heartbeat)
        .await?;
    assert_eq!(renewed.status(true).status, VoiceParticipantPhase::Speaking);
    assert_eq!(renewed.observed_version, speaking.observed_version);
    let paused = repo
        .update(
            CALL,
            VoiceParticipantUpdateRequest {
                generation: row.generation,
                expected_control_version: row.control_version,
                paused: true,
                muted: false,
            },
        )
        .await?;
    request.control_version = Some(paused.control_version);
    let renewed = repo
        .worker(CALL, &request, VoiceWorkerOperation::Heartbeat)
        .await?;
    assert_eq!(renewed.observed_version, speaking.observed_version);
    assert_eq!(
        renewed.status(true).status,
        VoiceParticipantPhase::Connecting
    );
    request.observed_status = Some(VoiceParticipantPhase::Paused);
    let acknowledged = repo
        .worker(CALL, &request, VoiceWorkerOperation::Heartbeat)
        .await?;
    assert_eq!(
        acknowledged.status(true).status,
        VoiceParticipantPhase::Paused
    );
    Ok(())
}
