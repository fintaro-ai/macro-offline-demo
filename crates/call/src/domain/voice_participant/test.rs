use super::*;

#[test]
fn removed_generation_waits_for_provider_shutdown_acknowledgment() {
    let now = Utc::now();
    let mut row = VoiceParticipantSession {
        as_of: now,
        call_id: Uuid::from_u128(1),
        generation: Uuid::from_u128(2),
        desired_status: VoiceDesiredStatus::Removed,
        muted: false,
        bot_id: Uuid::from_u128(2),
        dispatch_id: Some("dispatch".to_string()),
        worker_id: Some(Uuid::from_u128(3)),
        lease_until: Some(now + chrono::Duration::seconds(10)),
        expires_at: now + chrono::Duration::minutes(10),
        started_at: now,
        control_version: 3,
        observed_version: 2,
        observed_status: VoiceParticipantPhase::Listening,
        failure: None,
    };
    assert_eq!(row.status(true).status, VoiceParticipantPhase::Stopping);
    row.observed_version = 3;
    row.observed_status = VoiceParticipantPhase::Stopped;
    assert_eq!(row.status(true).status, VoiceParticipantPhase::Stopped);
    row.observed_version = 2;
    row.observed_status = VoiceParticipantPhase::Listening;
    row.as_of = now + chrono::Duration::seconds(11);
    assert_eq!(row.status(true).status, VoiceParticipantPhase::Stopped);
}

#[test]
fn canonical_worker_response_has_relative_deadline_and_remaining_lease() {
    // Deliberately old wall time: workers must use relative fields, not their own UTC clock.
    let response = VoiceWorkerControl {
        generation: Uuid::from_u128(2),
        control_version: 7,
        desired_status: VoiceDesiredStatus::Running,
        muted: false,
        bot_identity: "bot|00000000-0000-0000-0000-000000000002".into(),
        room_name: "isolated-contract-room".into(),
        expires_at: chrono::DateTime::from_timestamp(1_600_000_000, 0).unwrap(),
        lease_seconds: 7.25,
        expires_in_seconds: 123.5,
        human_identities: vec!["macro|synthetic@example.invalid".into()],
    };
    let value = serde_json::to_value(&response).unwrap();
    assert_eq!(value["expiresInSeconds"], 123.5);
    assert_eq!(value["leaseSeconds"], 7.25);
}
