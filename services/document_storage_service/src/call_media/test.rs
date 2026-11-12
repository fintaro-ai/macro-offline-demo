use super::*;

#[test]
fn configured_storage_with_capture_disabled_preserves_playback_only() {
    let configured = CallMediaConfiguration::new(
        Some(EgressS3Config {
            bucket: "test-recordings".to_string(),
            region: "test-region".to_string(),
            access_key: "test-access".to_string(),
            secret: "test-secret".to_string(),
            endpoint: None,
            force_path_style: false,
        }),
        false,
        Some("test-transcriber".to_string()),
    );

    assert_eq!(
        configured.storage.as_ref().map(|s| s.bucket.as_str()),
        Some("test-recordings")
    );
    assert!(configured.capture.is_none());
    assert!(configured.transcription_agent.is_none());
}
