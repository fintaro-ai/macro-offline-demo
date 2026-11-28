use super::*;

fn lookup_service(
    recording_enabled: bool,
    meeting: crate::domain::meetings::Meeting,
) -> impl CallService {
    let mut repo = MockCallRepository::new();
    repo.expect_get_meeting()
        .times(1)
        .return_once(move |_| Box::pin(async move { Ok(Some(meeting)) }));
    let service: BaseWebhookCallService<StubConnectionService> = CallServiceImpl::new(
        repo,
        MockCallRtcClient::new(),
        StubConnectionService,
        NoOpEntityAccessService,
        StubNotificationIngress,
        StubRecordingStorage,
        "wss://example.com",
    );
    if recording_enabled {
        service.with_egress(egress_config())
    } else {
        service
    }
}

#[tokio::test]
async fn meeting_lookup_reports_whether_capture_is_enabled() {
    for enabled in [true, false] {
        let meeting = invitation_for_test();
        let token = meeting.share_token.clone();
        let lookup = lookup_service(enabled, meeting)
            .get_meeting(token)
            .await
            .expect("lookup succeeds");
        assert_eq!(lookup.recording_enabled, enabled);
    }
}

#[tokio::test]
async fn channel_call_token_reports_whether_capture_is_enabled() {
    for enabled in [true, false] {
        let response = get_or_create_call(
            GetOrCreateScenario::ExistingCall,
            STARTED_EVENT_CREATOR,
            RecordingEventBroker::default(),
            enabled,
        )
        .await
        .expect("join succeeds");
        assert_eq!(response.recording_enabled, enabled);
    }
}

fn egress_config() -> EgressS3Config {
    EgressS3Config {
        bucket: "recordings".to_string(),
        region: "us-east-1".to_string(),
        access_key: "access-key".to_string(),
        secret: "secret".to_string(),
        endpoint: None,
        force_path_style: false,
    }
}

/// A service whose meeting already has an active call, so a join only mints a token.
fn meeting_join_service(
    recording_enabled: bool,
    meeting: crate::domain::meetings::Meeting,
) -> impl CallService {
    let mut call = active_call_for_archived_event(ARCHIVED_EVENT_CREATOR, None);
    call.channel_id = None;
    let mut meeting = meeting;
    meeting.call_id = Some(call.id);
    let mut repo = MockCallRepository::new();
    repo.expect_get_meeting().returning(move |_| {
        let meeting = meeting.clone();
        Box::pin(async move { Ok(Some(meeting)) })
    });
    repo.expect_get_call_by_id().returning(move |_| {
        let call = call.clone();
        Box::pin(async move { Ok(Some(call)) })
    });
    repo.expect_find_active_call_for_user()
        .returning(|_| Box::pin(async { Ok(None) }));
    repo.expect_set_participant_client()
        .returning(|_, _, _| Box::pin(async { Ok(()) }));
    repo.expect_add_meeting_participant()
        .returning(|call_id, actor| {
            let participant = CallParticipant {
                call_id: *call_id,
                user_id: actor.to_string(),
                joined_at: Utc::now(),
            };
            Box::pin(async move { Ok(participant) })
        });
    repo.expect_add_guest()
        .returning(|_, _, _| Box::pin(async { Ok(()) }));
    let mut rtc = MockCallRtcClient::new();
    rtc.expect_generate_token()
        .returning(|_, _| Box::pin(async { Ok("member-token".to_string()) }));
    rtc.expect_generate_guest_token()
        .returning(|_, _, _| Box::pin(async { Ok("guest-token".to_string()) }));
    let service: BaseWebhookCallService<StubConnectionService> = CallServiceImpl::new(
        repo,
        rtc,
        StubConnectionService,
        NoOpEntityAccessService,
        StubNotificationIngress,
        StubRecordingStorage,
        "wss://example.com",
    );
    if recording_enabled {
        service.with_egress(egress_config())
    } else {
        service
    }
}

#[tokio::test]
async fn meeting_member_token_reports_whether_capture_is_enabled() {
    for enabled in [true, false] {
        let meeting = invitation_for_test();
        let token = meeting.share_token.clone();
        let response = meeting_join_service(enabled, meeting)
            .join_meeting(token, user(ARCHIVED_EVENT_CREATOR))
            .await
            .expect("member join succeeds");
        assert_eq!(response.token, "member-token");
        assert_eq!(response.recording_enabled, enabled);
    }
}

#[tokio::test]
async fn meeting_guest_token_reports_whether_capture_is_enabled() {
    for enabled in [true, false] {
        let meeting = invitation_for_test();
        let token = meeting.share_token.clone();
        let response = meeting_join_service(enabled, meeting)
            .join_meeting_guest(
                token,
                crate::domain::meetings::GuestJoinRequest {
                    display_name: "Guest".to_string(),
                },
            )
            .await
            .expect("guest join succeeds");
        assert_eq!(response.token, "guest-token");
        assert_eq!(response.recording_enabled, enabled);
    }
}
