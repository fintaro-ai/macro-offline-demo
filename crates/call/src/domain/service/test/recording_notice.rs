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
        service.with_egress(EgressS3Config {
            bucket: "recordings".to_string(),
            region: "us-east-1".to_string(),
            access_key: "access-key".to_string(),
            secret: "secret".to_string(),
            endpoint: None,
            force_path_style: false,
        })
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
