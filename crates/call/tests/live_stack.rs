//! Live drive of the real LiveKit and storage adapters.
//!
//! These tests need the LiveKit + Egress + S3-compatible stack that
//! `services/transcription/e2e/run.sh` starts, so they are `#[ignore]`d. They
//! print `KEY=value` lines the script consumes. Configuration is read from
//! `MACRO_LIVE_*` environment variables; nothing here is a real secret.

use call::domain::models::EgressS3Config;
use call::domain::ports::{CallRtcClient, RecordingStorage};
use call::outbound::livekit_rtc_client::LivekitRtcClient;
use call::outbound::s3_recording_storage::{RecordingCloudFrontConfig, S3RecordingStorage};

fn var(name: &str) -> String {
    std::env::var(name).unwrap_or_else(|_| panic!("{name} must be set"))
}

fn rtc_client() -> LivekitRtcClient {
    LivekitRtcClient::new(
        &var("MACRO_LIVE_LIVEKIT_URL"),
        var("MACRO_LIVE_API_KEY"),
        var("MACRO_LIVE_API_SECRET"),
        Some(var("MACRO_LIVE_AGENT_NAME")),
    )
}

fn egress_config() -> EgressS3Config {
    let endpoint =
        EgressS3Config::validate_endpoint(&var("MACRO_LIVE_S3_ENDPOINT")).expect("valid endpoint");
    EgressS3Config {
        bucket: var("MACRO_LIVE_S3_BUCKET"),
        region: "us-east-1".to_owned(),
        access_key: var("MACRO_LIVE_S3_ACCESS_KEY"),
        secret: var("MACRO_LIVE_S3_SECRET"),
        force_path_style: true,
        endpoint: Some(endpoint),
    }
}

/// Prepare the room, dispatch the transcription agent and start the recording,
/// exactly as the call service does when a call starts.
#[tokio::test]
#[ignore = "needs the live stack from services/transcription/e2e/run.sh"]
async fn live_start_call_recording_and_transcription() {
    let client = rtc_client();
    let room = var("MACRO_LIVE_ROOM");
    client.prepare_room(&room).await.expect("prepare room");
    client
        .dispatch_transcription_agent(&room)
        .await
        .expect("dispatch transcription agent");
    let egress_id = client
        .start_room_composite_egress(&room, &egress_config())
        .await
        .expect("start egress");
    println!("EGRESS_ID={egress_id}");
}

#[tokio::test]
#[ignore = "needs the live stack from services/transcription/e2e/run.sh"]
async fn live_stop_call_recording() {
    rtc_client()
        .stop_egress(&var("MACRO_LIVE_EGRESS_ID"))
        .await
        .expect("stop egress");
}

/// Validate a webhook LiveKit really sent (body and `Authorization` header
/// captured by the script) and print what Macro derives from it.
#[tokio::test]
#[ignore = "needs the live stack from services/transcription/e2e/run.sh"]
async fn live_webhook_is_accepted_and_yields_recording_location() {
    let body = std::fs::read_to_string(var("MACRO_LIVE_WEBHOOK_BODY")).expect("webhook body");
    let auth = std::fs::read_to_string(var("MACRO_LIVE_WEBHOOK_AUTH")).expect("webhook auth");
    let event = rtc_client()
        .receive_webhook(&body, auth.trim())
        .expect("signature must validate with the shared LiveKit key");
    println!("WEBHOOK_EVENT={}", event.event);
    println!("WEBHOOK_EGRESS_ID={}", event.egress_id.unwrap_or_default());
    println!("WEBHOOK_FILE_URL={}", event.file_url.unwrap_or_default());
}

/// Presign a recording through the storage adapter as Macro serves it to the
/// Calls UI (`LOCAL_AWS_URL` mode, path-style S3).
#[tokio::test]
#[ignore = "needs the live stack from services/transcription/e2e/run.sh"]
async fn live_recording_is_presigned_by_macro_storage() {
    let storage = S3RecordingStorage::new(
        var("MACRO_LIVE_S3_BUCKET"),
        RecordingCloudFrontConfig {
            distribution_url: "https://unused.invalid".to_owned(),
            signer_public_key_id: "unused".to_owned(),
            signer_private_key: String::new(),
            presigned_url_expiry_seconds: 300,
        },
    )
    .await;
    let url = storage
        .presign_recording_url(&var("MACRO_LIVE_RECORDING_KEY"))
        .await
        .expect("presign");
    println!("PRESIGNED_URL={url}");
}
