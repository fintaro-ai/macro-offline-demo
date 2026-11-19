use super::*;
use crate::domain::ports::ProgrammaticCallGate;
use crate::domain::voice_participant::*;

struct EnabledCalls(bool);
#[async_trait::async_trait]
impl ProgrammaticCallGate for EnabledCalls {
    async fn enabled_for(&self, _: MacroUserIdStr<'_>) -> bool {
        self.0
    }
}
struct VoiceGate(bool);
#[async_trait::async_trait]
impl VoiceParticipantGate for VoiceGate {
    async fn enabled_for(&self, _: MacroUserIdStr<'_>) -> bool {
        self.0
    }
}

fn voice_service(
    repo: MockCallRepository,
    rtc: MockCallRtcClient,
    lifecycle: MockVoiceParticipantRepository,
    enabled: bool,
    provider: bool,
) -> BaseWebhookCallService<StubConnectionService> {
    CallServiceImpl::new(
        repo,
        rtc,
        StubConnectionService,
        NoOpEntityAccessService,
        StubNotificationIngress,
        StubRecordingStorage,
        "ws://localhost",
    )
    .with_programmatic_call_gate(EnabledCalls(true))
    .with_speaking_participant(
        lifecycle,
        VoiceGate(enabled),
        "macro-voice".to_string(),
        "dedicated-test-only-control-secret".to_string(),
        provider,
        2,
    )
}

#[tokio::test]
async fn program_credentials_and_disabled_flags_never_read_room_state() {
    for (personal, enabled) in [(false, true), (true, false)] {
        let service = voice_service(
            MockCallRepository::new(),
            MockCallRtcClient::new(),
            MockVoiceParticipantRepository::new(),
            enabled,
            true,
        );
        let result = service
            .add_voice_participant(
                STARTED_EVENT_CALL_ID,
                user("requester@example.com"),
                personal,
                VoiceParticipantAddRequest { generation: None },
            )
            .await;
        if personal {
            assert!(matches!(result, Err(CallError::NotFound(_))));
        } else {
            assert!(matches!(result, Err(CallError::Forbidden(_))));
        }
    }
}

#[tokio::test]
async fn view_only_agent_and_disconnected_users_cannot_control_voice() {
    for (join, agent, present) in [
        (false, false, true),
        (true, true, true),
        (true, false, false),
    ] {
        let mut repo = MockCallRepository::new();
        repo.expect_can_join_call()
            .returning(move |_, _| Box::pin(async move { Ok(join) }));
        if join {
            repo.expect_is_agent_account()
                .returning(move |_| Box::pin(async move { Ok(agent) }));
        }
        repo.expect_authorized_voice_humans()
            .returning(|_, _| Box::pin(async { Ok(Vec::new()) }));
        let mut rtc = MockCallRtcClient::new();
        if join && !agent {
            repo.expect_get_call_by_id().returning(|_| {
                Box::pin(async { Ok(Some(started_event_call(STARTED_EVENT_CREATOR))) })
            });
            rtc.expect_voice_human_identities().returning(move |_| {
                Box::pin(async move {
                    Ok(if present {
                        vec![user("requester@example.com").to_string()]
                    } else {
                        Vec::new()
                    })
                })
            });
        }
        let service = voice_service(repo, rtc, MockVoiceParticipantRepository::new(), true, true);
        assert!(matches!(
            service
                .add_voice_participant(
                    STARTED_EVENT_CALL_ID,
                    user("requester@example.com"),
                    true,
                    VoiceParticipantAddRequest { generation: None }
                )
                .await,
            Err(CallError::Forbidden(_))
        ));
    }
}

#[tokio::test]
async fn unconfigured_gateway_reports_unavailable_and_never_dispatches() {
    let mut repo = MockCallRepository::new();
    repo.expect_can_join_call()
        .returning(|_, _| Box::pin(async { Ok(true) }));
    repo.expect_is_agent_account()
        .returning(|_| Box::pin(async { Ok(false) }));
    repo.expect_authorized_voice_humans()
        .returning(|_, _| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
    repo.expect_get_call_by_id()
        .returning(|_| Box::pin(async { Ok(Some(started_event_call(STARTED_EVENT_CREATOR))) }));
    let mut rtc = MockCallRtcClient::new();
    rtc.expect_voice_human_identities()
        .returning(|_| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
    rtc.expect_create_voice_dispatch().never();
    let mut lifecycle = MockVoiceParticipantRepository::new();
    lifecycle.expect_get().returning(|_| Ok(None));
    let service = voice_service(repo, rtc, lifecycle, true, false);
    let status = service
        .get_voice_participant(STARTED_EVENT_CALL_ID, user("requester@example.com"), true)
        .await
        .unwrap();
    assert_eq!(status.status, VoiceParticipantPhase::Unavailable);
    assert!(!status.provider_available);
    assert!(matches!(
        service
            .add_voice_participant(
                STARTED_EVENT_CALL_ID,
                user("requester@example.com"),
                true,
                VoiceParticipantAddRequest { generation: None }
            )
            .await,
        Err(CallError::InvalidRequest(_))
    ));
    assert!(!service.validate_voice_worker("wrong"));
    assert!(!service.validate_voice_worker(""));
    assert!(service.validate_voice_worker("dedicated-test-only-control-secret"));
}

#[tokio::test]
async fn provider_error_retry_evicts_prior_bot_before_creating_a_new_dispatch() {
    let old = VoiceParticipantSession {
        as_of: Utc::now(),
        call_id: STARTED_EVENT_CALL_ID,
        generation: Uuid::from_u128(1),
        desired_status: VoiceDesiredStatus::Removed,
        muted: false,
        bot_id: Uuid::from_u128(1),
        dispatch_id: Some("old-dispatch".to_string()),
        worker_id: Some(Uuid::from_u128(3)),
        lease_until: Some(Utc::now() - chrono::Duration::seconds(1)),
        expires_at: Utc::now() + chrono::Duration::minutes(1),
        started_at: Utc::now() - chrono::Duration::minutes(1),
        control_version: 3,
        observed_version: 3,
        observed_status: VoiceParticipantPhase::Error,
        failure: Some(VoiceFailure::ProviderError),
    };
    let current = VoiceParticipantSession {
        generation: Uuid::from_u128(2),
        bot_id: Uuid::from_u128(2),
        desired_status: VoiceDesiredStatus::Running,
        worker_id: None,
        lease_until: None,
        dispatch_id: None,
        control_version: 4,
        observed_version: 0,
        observed_status: VoiceParticipantPhase::Connecting,
        failure: None,
        ..old.clone()
    };
    let mut repo = MockCallRepository::new();
    repo.expect_can_join_call()
        .returning(|_, _| Box::pin(async { Ok(true) }));
    repo.expect_is_agent_account()
        .returning(|_| Box::pin(async { Ok(false) }));
    repo.expect_get_call_by_id()
        .returning(|_| Box::pin(async { Ok(Some(started_event_call(STARTED_EVENT_CREATOR))) }));
    repo.expect_authorized_voice_humans()
        .returning(|_, _| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
    let mut rtc = MockCallRtcClient::new();
    rtc.expect_voice_human_identities()
        .returning(|_| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
    let mut sequence = mockall::Sequence::new();
    rtc.expect_voice_dispatches()
        .times(1)
        .in_sequence(&mut sequence)
        .returning(|_, _| {
            Box::pin(async {
                Ok(vec![VoiceDispatch {
                    id: "old-dispatch".to_string(),
                    call_id: STARTED_EVENT_CALL_ID,
                    generation: Uuid::from_u128(1),
                }])
            })
        });
    rtc.expect_delete_voice_dispatch()
        .times(1)
        .in_sequence(&mut sequence)
        .returning(|_, id| {
            assert_eq!(id, "old-dispatch");
            Box::pin(async { Ok(()) })
        });
    rtc.expect_remove_voice_identity()
        .times(1)
        .in_sequence(&mut sequence)
        .returning(|_, id| {
            assert_eq!(id, format!("bot|{}", Uuid::from_u128(1)));
            Box::pin(async { Ok(()) })
        });
    rtc.expect_create_voice_dispatch()
        .times(1)
        .in_sequence(&mut sequence)
        .returning(|_, name, call, generation| {
            assert_eq!(name, "macro-voice");
            assert_eq!(call, STARTED_EVENT_CALL_ID);
            assert_eq!(generation, Uuid::from_u128(2));
            Box::pin(async { Ok("new-dispatch".to_string()) })
        });
    rtc.expect_delete_room().never();
    let mut lifecycle = MockVoiceParticipantRepository::new();
    let mut lifecycle_sequence = mockall::Sequence::new();
    lifecycle
        .expect_get()
        .times(1)
        .in_sequence(&mut lifecycle_sequence)
        .return_once(move |_| Ok(Some(old)));
    let created = current.clone();
    lifecycle
        .expect_ensure()
        .times(1)
        .in_sequence(&mut lifecycle_sequence)
        .return_once(move |_, _, _| Ok((created, true)));
    lifecycle
        .expect_set_dispatch()
        .times(1)
        .in_sequence(&mut lifecycle_sequence)
        .returning(|_, _, _| Ok(true));
    lifecycle
        .expect_get()
        .times(1)
        .in_sequence(&mut lifecycle_sequence)
        .return_once(move |_| Ok(Some(current)));
    let service = voice_service(repo, rtc, lifecycle, true, true);
    let status = service
        .add_voice_participant(
            STARTED_EVENT_CALL_ID,
            user("requester@example.com"),
            true,
            VoiceParticipantAddRequest {
                generation: Some(Uuid::from_u128(1)),
            },
        )
        .await
        .unwrap();
    assert_eq!(status.generation, Some(Uuid::from_u128(2)));
}

#[tokio::test]
async fn uncertain_create_reconciles_existing_dispatch_without_a_second_create() {
    let current = VoiceParticipantSession {
        as_of: Utc::now(),
        call_id: STARTED_EVENT_CALL_ID,
        generation: Uuid::from_u128(2),
        desired_status: VoiceDesiredStatus::Running,
        muted: false,
        bot_id: Uuid::from_u128(2),
        dispatch_id: None,
        worker_id: None,
        lease_until: None,
        expires_at: Utc::now() + chrono::Duration::minutes(10),
        started_at: Utc::now(),
        control_version: 1,
        observed_version: 0,
        observed_status: VoiceParticipantPhase::Connecting,
        failure: None,
    };
    let mut repo = MockCallRepository::new();
    repo.expect_can_join_call()
        .returning(|_, _| Box::pin(async { Ok(true) }));
    repo.expect_is_agent_account()
        .returning(|_| Box::pin(async { Ok(false) }));
    repo.expect_get_call_by_id()
        .returning(|_| Box::pin(async { Ok(Some(started_event_call(STARTED_EVENT_CREATOR))) }));
    repo.expect_authorized_voice_humans()
        .returning(|_, _| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
    let mut rtc = MockCallRtcClient::new();
    rtc.expect_voice_human_identities()
        .returning(|_| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
    rtc.expect_create_voice_dispatch()
        .times(1)
        .returning(|_, _, _, _| Box::pin(async { Err(anyhow::anyhow!("uncertain timeout")) }));
    rtc.expect_voice_dispatches().times(1).returning(|_, _| {
        Box::pin(async {
            Ok(vec![VoiceDispatch {
                id: "created-before-timeout".to_string(),
                call_id: STARTED_EVENT_CALL_ID,
                generation: Uuid::from_u128(2),
            }])
        })
    });
    rtc.expect_delete_room().never();
    let mut lifecycle = MockVoiceParticipantRepository::new();
    let mut sequence = mockall::Sequence::new();
    lifecycle
        .expect_get()
        .times(1)
        .in_sequence(&mut sequence)
        .return_once(|_| Ok(None));
    let created = current.clone();
    lifecycle
        .expect_ensure()
        .times(1)
        .in_sequence(&mut sequence)
        .return_once(move |_, _, _| Ok((created, true)));
    lifecycle
        .expect_set_dispatch()
        .times(1)
        .in_sequence(&mut sequence)
        .returning(|_, _, id| {
            assert_eq!(id, "created-before-timeout");
            Ok(true)
        });
    lifecycle
        .expect_get()
        .times(1)
        .in_sequence(&mut sequence)
        .return_once(move |_| Ok(Some(current)));
    let service = voice_service(repo, rtc, lifecycle, true, true);
    let status = service
        .add_voice_participant(
            STARTED_EVENT_CALL_ID,
            user("requester@example.com"),
            true,
            VoiceParticipantAddRequest { generation: None },
        )
        .await
        .unwrap();
    assert_eq!(status.generation, Some(Uuid::from_u128(2)));
}

#[tokio::test]
async fn public_remove_ack_uses_database_clock_even_when_dss_wall_clock_is_ahead() {
    let database_now = chrono::DateTime::from_timestamp(1_600_000_000, 0).unwrap();
    let row = VoiceParticipantSession {
        as_of: database_now,
        call_id: STARTED_EVENT_CALL_ID,
        generation: Uuid::from_u128(2),
        desired_status: VoiceDesiredStatus::Removed,
        muted: false,
        bot_id: Uuid::from_u128(2),
        dispatch_id: Some("dispatch".to_string()),
        worker_id: Some(Uuid::from_u128(3)),
        lease_until: Some(database_now + chrono::Duration::seconds(10)),
        expires_at: database_now + chrono::Duration::minutes(10),
        started_at: database_now,
        control_version: 2,
        observed_version: 1,
        observed_status: VoiceParticipantPhase::Listening,
        failure: None,
    };
    let mut repo = MockCallRepository::new();
    repo.expect_can_join_call()
        .returning(|_, _| Box::pin(async { Ok(true) }));
    repo.expect_is_agent_account()
        .returning(|_| Box::pin(async { Ok(false) }));
    repo.expect_get_call_by_id()
        .returning(|_| Box::pin(async { Ok(Some(started_event_call(STARTED_EVENT_CREATOR))) }));
    repo.expect_authorized_voice_humans()
        .returning(|_, _| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
    let mut rtc = MockCallRtcClient::new();
    rtc.expect_voice_human_identities()
        .returning(|_| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
    let mut lifecycle = MockVoiceParticipantRepository::new();
    lifecycle
        .expect_get()
        .times(1)
        .return_once(move |_| Ok(Some(row)));
    let service = voice_service(repo, rtc, lifecycle, true, true);
    let status = service
        .get_voice_participant(STARTED_EVENT_CALL_ID, user("requester@example.com"), true)
        .await
        .unwrap();
    assert_eq!(status.status, VoiceParticipantPhase::Stopping);
}

fn cleanup_row() -> VoiceParticipantSession {
    let now = Utc::now();
    VoiceParticipantSession {
        as_of: now,
        call_id: STARTED_EVENT_CALL_ID,
        generation: Uuid::from_u128(2),
        desired_status: VoiceDesiredStatus::Removed,
        muted: false,
        bot_id: Uuid::from_u128(2),
        dispatch_id: Some("stored-dispatch".into()),
        worker_id: None,
        lease_until: None,
        expires_at: now + chrono::Duration::minutes(10),
        started_at: now,
        control_version: 2,
        observed_version: 2,
        observed_status: VoiceParticipantPhase::Stopped,
        failure: None,
    }
}

#[tokio::test]
async fn failed_dispatch_listing_still_removes_stored_dispatch_and_exact_bot() {
    let mut rtc = MockCallRtcClient::new();
    rtc.expect_voice_dispatches()
        .times(1)
        .returning(|_, _| Box::pin(async { Err(anyhow::anyhow!("listing unavailable")) }));
    rtc.expect_delete_voice_dispatch()
        .times(1)
        .returning(|_, id| {
            assert_eq!(id, "stored-dispatch");
            Box::pin(async { Ok(()) })
        });
    rtc.expect_remove_voice_identity()
        .times(1)
        .returning(|_, id| {
            assert_eq!(id, format!("bot|{}", Uuid::from_u128(2)));
            Box::pin(async { Ok(()) })
        });
    rtc.expect_delete_room().never();
    let service = voice_service(
        MockCallRepository::new(),
        rtc,
        MockVoiceParticipantRepository::new(),
        true,
        true,
    );
    assert!(matches!(
        service
            .remove_voice_media(&started_event_call(STARTED_EVENT_CREATOR), &cleanup_row())
            .await,
        Err(CallError::Conflict(_))
    ));
}

#[tokio::test]
async fn failed_dispatch_delete_does_not_skip_other_matching_dispatches_or_bot() {
    let mut rtc = MockCallRtcClient::new();
    rtc.expect_voice_dispatches().times(1).returning(|_, _| {
        Box::pin(async {
            Ok(vec![
                VoiceDispatch {
                    id: "another-current".into(),
                    call_id: STARTED_EVENT_CALL_ID,
                    generation: Uuid::from_u128(2),
                },
                VoiceDispatch {
                    id: "different-generation".into(),
                    call_id: STARTED_EVENT_CALL_ID,
                    generation: Uuid::from_u128(9),
                },
                VoiceDispatch {
                    id: "different-call".into(),
                    call_id: Uuid::from_u128(9),
                    generation: Uuid::from_u128(2),
                },
            ])
        })
    });
    rtc.expect_delete_voice_dispatch()
        .times(2)
        .returning(|_, id| {
            assert!(matches!(id, "stored-dispatch" | "another-current"));
            Box::pin(async { Err(anyhow::anyhow!("delete unavailable")) })
        });
    rtc.expect_remove_voice_identity()
        .times(1)
        .returning(|_, id| {
            assert_eq!(id, format!("bot|{}", Uuid::from_u128(2)));
            Box::pin(async { Ok(()) })
        });
    rtc.expect_delete_room().never();
    let service = voice_service(
        MockCallRepository::new(),
        rtc,
        MockVoiceParticipantRepository::new(),
        true,
        true,
    );
    assert!(matches!(
        service
            .remove_voice_media(&started_event_call(STARTED_EVENT_CREATOR), &cleanup_row())
            .await,
        Err(CallError::Conflict(_))
    ));
}

#[tokio::test]
async fn disabled_rollout_preserves_existing_status_and_fenced_removal() {
    let mut repo = MockCallRepository::new();
    repo.expect_can_join_call()
        .times(2)
        .returning(|_, _| Box::pin(async { Ok(true) }));
    repo.expect_is_agent_account()
        .times(2)
        .returning(|_| Box::pin(async { Ok(false) }));
    repo.expect_get_call_by_id()
        .times(2)
        .returning(|_| Box::pin(async { Ok(Some(started_event_call(STARTED_EVENT_CREATOR))) }));
    repo.expect_authorized_voice_humans()
        .times(2)
        .returning(|_, _| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
    let mut rtc = MockCallRtcClient::new();
    rtc.expect_voice_human_identities()
        .times(2)
        .returning(|_| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
    rtc.expect_voice_dispatches()
        .times(1)
        .returning(|_, _| Box::pin(async { Ok(Vec::new()) }));
    rtc.expect_delete_voice_dispatch()
        .times(1)
        .returning(|_, _| Box::pin(async { Ok(()) }));
    rtc.expect_remove_voice_identity()
        .times(1)
        .returning(|_, _| Box::pin(async { Ok(()) }));
    rtc.expect_delete_room().never();
    let mut lifecycle = MockVoiceParticipantRepository::new();
    lifecycle
        .expect_get()
        .times(1)
        .returning(|_| Ok(Some(cleanup_row())));
    lifecycle
        .expect_remove()
        .times(1)
        .returning(|call, generation, _| {
            assert_eq!(call, STARTED_EVENT_CALL_ID);
            assert_eq!(generation, Uuid::from_u128(2));
            Ok(cleanup_row())
        });
    lifecycle.expect_ensure().never();
    let service = voice_service(repo, rtc, lifecycle, false, true)
        .with_programmatic_call_gate(EnabledCalls(false));
    assert!(
        service
            .get_voice_participant(STARTED_EVENT_CALL_ID, user("requester@example.com"), true)
            .await
            .is_ok()
    );
    assert!(
        service
            .remove_voice_participant(
                STARTED_EVENT_CALL_ID,
                user("requester@example.com"),
                true,
                VoiceParticipantRemoveRequest {
                    generation: Uuid::from_u128(2)
                }
            )
            .await
            .is_ok()
    );
    assert!(matches!(
        service
            .add_voice_participant(
                STARTED_EVENT_CALL_ID,
                user("requester@example.com"),
                true,
                VoiceParticipantAddRequest {
                    generation: Some(Uuid::from_u128(2))
                }
            )
            .await,
        Err(CallError::NotFound(_))
    ));
}

#[tokio::test]
async fn release_notifies_active_call_even_when_provider_unavailable_and_survives_archive() {
    for active in [true, false] {
        let mut repo = MockCallRepository::new();
        repo.expect_get_call_by_id().times(1).returning(move |_| {
            Box::pin(async move { Ok(active.then(|| started_event_call(STARTED_EVENT_CREATOR))) })
        });
        let mut lifecycle = MockVoiceParticipantRepository::new();
        lifecycle
            .expect_worker()
            .times(1)
            .returning(|_, _, operation| {
                assert!(matches!(operation, VoiceWorkerOperation::Release));
                Ok(cleanup_row())
            });
        let connection = RecordingConnectionService::default();
        let service = CallServiceImpl::<_, _, _, _, _, _, NoopCallSummarizer>::new(
            repo,
            MockCallRtcClient::new(),
            connection.clone(),
            super::access::TeamAccessService::default(),
            StubNotificationIngress,
            StubRecordingStorage,
            "ws://localhost",
        )
        .with_speaking_participant(
            lifecycle,
            VoiceGate(false),
            "macro-voice".into(),
            "dedicated-test-only-control-secret".into(),
            false,
            2,
        );
        service
            .control_voice_worker(
                STARTED_EVENT_CALL_ID,
                VoiceWorkerRequest {
                    generation: Uuid::from_u128(2),
                    worker_id: Uuid::from_u128(3),
                    dispatch_id: "stored-dispatch".into(),
                    observed_status: Some(VoiceParticipantPhase::Stopped),
                    control_version: Some(2),
                },
                VoiceWorkerOperation::Release,
            )
            .await
            .unwrap();
        assert_eq!(connection.messages().len(), usize::from(active));
        if active {
            assert_eq!(connection.messages()[0].message_type, "call_voice_changed");
        }
    }
}

#[tokio::test]
async fn worker_claim_rejects_foreign_call_generation_and_dispatch() {
    for (call_id, generation, dispatch_id) in [
        (Uuid::from_u128(99), Uuid::from_u128(2), "dispatch"),
        (STARTED_EVENT_CALL_ID, Uuid::from_u128(99), "dispatch"),
        (
            STARTED_EVENT_CALL_ID,
            Uuid::from_u128(2),
            "foreign-dispatch",
        ),
    ] {
        let mut repo = MockCallRepository::new();
        repo.expect_get_call_by_id()
            .times(1)
            .returning(|_| Box::pin(async { Ok(Some(started_event_call(STARTED_EVENT_CREATOR))) }));
        repo.expect_authorized_voice_humans().never();
        let mut rtc = MockCallRtcClient::new();
        rtc.expect_voice_dispatches()
            .times(1)
            .returning(move |_, _| {
                Box::pin(async move {
                    Ok(vec![VoiceDispatch {
                        id: dispatch_id.into(),
                        call_id,
                        generation,
                    }])
                })
            });
        let mut lifecycle = MockVoiceParticipantRepository::new();
        lifecycle.expect_worker().never();
        let service = voice_service(repo, rtc, lifecycle, true, true);
        assert!(matches!(
            service
                .control_voice_worker(
                    STARTED_EVENT_CALL_ID,
                    VoiceWorkerRequest {
                        generation: Uuid::from_u128(2),
                        worker_id: Uuid::from_u128(3),
                        dispatch_id: "dispatch".into(),
                        observed_status: None,
                        control_version: None,
                    },
                    VoiceWorkerOperation::Claim
                )
                .await,
            Err(CallError::Forbidden(_))
        ));
    }
}

#[tokio::test]
async fn disabled_programmatic_rollout_also_blocks_new_voice_admission() {
    let service = voice_service(
        MockCallRepository::new(),
        MockCallRtcClient::new(),
        MockVoiceParticipantRepository::new(),
        true,
        true,
    )
    .with_programmatic_call_gate(EnabledCalls(false));
    assert!(matches!(
        service
            .add_voice_participant(
                STARTED_EVENT_CALL_ID,
                user("requester@example.com"),
                true,
                VoiceParticipantAddRequest { generation: None }
            )
            .await,
        Err(CallError::NotFound(_))
    ));
}

#[tokio::test]
async fn worker_response_uses_database_relative_budgets_despite_wall_clock_offset() {
    let mut repo = MockCallRepository::new();
    repo.expect_get_call_by_id()
        .times(1)
        .returning(|_| Box::pin(async { Ok(Some(started_event_call(STARTED_EVENT_CREATOR))) }));
    repo.expect_authorized_voice_humans()
        .times(1)
        .returning(|_, _| Box::pin(async { Ok(vec!["macro|synthetic@example.invalid".into()]) }));
    let mut rtc = MockCallRtcClient::new();
    rtc.expect_voice_human_identities()
        .times(1)
        .returning(|_| Box::pin(async { Ok(vec!["macro|synthetic@example.invalid".into()]) }));
    let database_now = chrono::DateTime::from_timestamp(1_600_000_000, 0).unwrap();
    let mut lifecycle = MockVoiceParticipantRepository::new();
    lifecycle
        .expect_worker()
        .times(1)
        .returning(move |_, _, _| {
            Ok(VoiceParticipantSession {
                as_of: database_now,
                desired_status: VoiceDesiredStatus::Running,
                control_version: 7,
                lease_until: Some(database_now + chrono::Duration::milliseconds(7250)),
                expires_at: database_now + chrono::Duration::milliseconds(123500),
                ..cleanup_row()
            })
        });
    let service = voice_service(repo, rtc, lifecycle, true, true);
    let response = service
        .control_voice_worker(
            STARTED_EVENT_CALL_ID,
            VoiceWorkerRequest {
                generation: Uuid::from_u128(2),
                worker_id: Uuid::from_u128(3),
                dispatch_id: "stored-dispatch".into(),
                observed_status: Some(VoiceParticipantPhase::Listening),
                control_version: Some(7),
            },
            VoiceWorkerOperation::Heartbeat,
        )
        .await
        .unwrap();
    assert_eq!(response.expires_in_seconds, 123.5);
    assert_eq!(response.lease_seconds, 7.25);
    if let Ok(path) = std::env::var("VOICE_INTEROP_FIXTURE_PATH") {
        std::fs::write(path, serde_json::to_vec_pretty(&response).unwrap()).unwrap();
    }
}

struct ApprovedOwner;
#[async_trait::async_trait]
impl crate::domain::voice_bridge::VoiceOwnerVerifier for ApprovedOwner {
    async fn verify(&self, token: &str) -> Result<chrono::DateTime<chrono::Utc>, CallError> {
        if token == "synthetic-owner-proof" {
            Ok(Utc::now() + chrono::Duration::seconds(60))
        } else {
            Err(CallError::Forbidden("owner denied".into()))
        }
    }
}

#[tokio::test]
async fn grant_requires_separate_verified_owner_before_reading_call_state() {
    let service = voice_service(
        MockCallRepository::new(),
        MockCallRtcClient::new(),
        MockVoiceParticipantRepository::new(),
        true,
        true,
    )
    .with_voice_bridge(crate::domain::voice_bridge::VoiceBridge {
        owner_sub: "regular-owner".into(),
        target: "macro".into(),
        verifier: Arc::new(ApprovedOwner),
    });
    let request = VoiceWorkerRequest {
        generation: Uuid::new_v4(),
        worker_id: Uuid::new_v4(),
        dispatch_id: "dispatch".into(),
        control_version: Some(1),
        observed_status: None,
    };
    assert!(matches!(
        service
            .voice_room_grant(STARTED_EVENT_CALL_ID, request, "foreign-proof")
            .await,
        Err(CallError::Forbidden(_))
    ));
}

#[tokio::test]
async fn room_grant_fences_stale_controls_pause_mute_expiry_and_legacy_nonce() {
    for case in ["valid", "stale", "paused", "muted", "expired", "legacy"] {
        let mut row = cleanup_row();
        row.bot_id = Uuid::new_v4();
        row.control_version = 3;
        row.worker_id = Some(Uuid::from_u128(3));
        row.lease_until = Some(row.as_of + chrono::Duration::seconds(10));
        row.desired_status = if case == "paused" {
            VoiceDesiredStatus::Paused
        } else {
            VoiceDesiredStatus::Running
        };
        row.muted = case == "muted";
        if case == "expired" {
            row.expires_at = row.as_of;
        }
        if case == "legacy" {
            row.bot_id = Uuid::from_u128(2);
        }
        let request = VoiceWorkerRequest {
            generation: row.generation,
            worker_id: Uuid::from_u128(3),
            dispatch_id: "dispatch".into(),
            control_version: Some(if case == "stale" { 2 } else { 3 }),
            // Deployed workers used Connecting even during speaking renewal.
            observed_status: Some(VoiceParticipantPhase::Connecting),
        };
        let mut repo = MockCallRepository::new();
        repo.expect_get_call_by_id()
            .returning(|_| Box::pin(async { Ok(Some(started_event_call(STARTED_EVENT_CREATOR))) }));
        repo.expect_authorized_voice_humans()
            .returning(|_, _| Box::pin(async { Ok(vec!["human".into()]) }));
        let mut rtc = MockCallRtcClient::new();
        rtc.expect_voice_human_identities()
            .returning(|_| Box::pin(async { Ok(vec!["human".into()]) }));
        if case == "valid" {
            rtc.expect_generate_voice_room_token().times(1).returning(
                |room, identity, ttl, metadata, _| {
                    assert!(!room.is_empty() && identity.starts_with("vcd-"));
                    assert!(ttl > 0 && ttl <= 10);
                    assert_eq!(
                        serde_json::from_str::<serde_json::Value>(metadata).unwrap()["macroVoice"]
                            ["humanIdentities"],
                        serde_json::json!(["human"])
                    );
                    Box::pin(async { Ok("synthetic-room-grant".into()) })
                },
            );
        }
        let mut lifecycle = MockVoiceParticipantRepository::new();
        let leased = row.clone();
        lifecycle.expect_worker().return_once(move |_, request, _| {
            assert_eq!(request.observed_status, None);
            Ok(leased)
        });
        lifecycle.expect_get().return_once(move |_| Ok(Some(row)));
        let service = voice_service(repo, rtc, lifecycle, true, true).with_voice_bridge(
            crate::domain::voice_bridge::VoiceBridge {
                owner_sub: "regular-owner".into(),
                target: "macro".into(),
                verifier: Arc::new(ApprovedOwner),
            },
        );
        let result = service
            .voice_room_grant(STARTED_EVENT_CALL_ID, request, "synthetic-owner-proof")
            .await;
        assert_eq!(result.is_ok(), case == "valid", "{case}");
    }
}

#[tokio::test]
async fn remove_waits_for_release_before_evicting_and_falls_back_on_read_failure() {
    for released in [true, false] {
        let mut row = cleanup_row();
        row.worker_id = Some(Uuid::from_u128(3));
        row.lease_until = Some(row.as_of + chrono::Duration::seconds(10));
        row.observed_status = VoiceParticipantPhase::Speaking;
        row.observed_version = row.control_version - 1;
        let mut stopped = row.clone();
        stopped.lease_until = Some(stopped.as_of);
        stopped.observed_status = VoiceParticipantPhase::Stopped;
        stopped.observed_version = stopped.control_version;
        let mut sequence = mockall::Sequence::new();
        let mut repo = MockCallRepository::new();
        repo.expect_can_join_call()
            .returning(|_, _| Box::pin(async { Ok(true) }));
        repo.expect_is_agent_account()
            .returning(|_| Box::pin(async { Ok(false) }));
        repo.expect_get_call_by_id()
            .returning(|_| Box::pin(async { Ok(Some(started_event_call(STARTED_EVENT_CREATOR))) }));
        repo.expect_authorized_voice_humans().returning(|_, _| {
            Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) })
        });
        let mut rtc = MockCallRtcClient::new();
        rtc.expect_voice_human_identities()
            .returning(|_| Box::pin(async { Ok(vec![user("requester@example.com").to_string()]) }));
        let mut lifecycle = MockVoiceParticipantRepository::new();
        lifecycle
            .expect_remove()
            .times(1)
            .in_sequence(&mut sequence)
            .return_once(move |_, _, _| Ok(row));
        lifecycle
            .expect_get()
            .times(1)
            .in_sequence(&mut sequence)
            .return_once(move |_| {
                if released {
                    Ok(Some(stopped))
                } else {
                    Err(CallError::Conflict("synthetic database failure".into()))
                }
            });
        rtc.expect_voice_dispatches()
            .times(1)
            .in_sequence(&mut sequence)
            .returning(|_, _| Box::pin(async { Ok(Vec::new()) }));
        rtc.expect_delete_voice_dispatch()
            .times(1)
            .in_sequence(&mut sequence)
            .returning(|_, _| Box::pin(async { Ok(()) }));
        rtc.expect_remove_voice_identity()
            .times(1)
            .in_sequence(&mut sequence)
            .returning(|_, _| Box::pin(async { Ok(()) }));
        rtc.expect_delete_room().never();
        let service = voice_service(repo, rtc, lifecycle, true, true);
        let result = service
            .remove_voice_participant(
                STARTED_EVENT_CALL_ID,
                user("requester@example.com"),
                true,
                VoiceParticipantRemoveRequest {
                    generation: Uuid::from_u128(2),
                },
            )
            .await
            .unwrap();
        assert_eq!(
            result.status,
            if released {
                VoiceParticipantPhase::Stopped
            } else {
                // SFU eviction alone cannot claim the provider acknowledged shutdown.
                VoiceParticipantPhase::Stopping
            }
        );
    }
}
