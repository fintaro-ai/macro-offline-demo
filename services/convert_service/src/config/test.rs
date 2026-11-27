use super::Config;
use serde_json::json;

#[test]
fn only_the_local_worker_can_start_without_a_job_update_lambda() {
    let config = json!({
        "LOK_PATH": "/app/lok/instdir/program",
        "DATABASE_URL": "postgres://test:test@localhost/test",
        "DOCUMENT_STORAGE_BUCKET": "documents",
        "INTERNAL_API_KEY": "test-key",
    });

    let result = serde_json::from_value::<Config>(config.clone());
    if cfg!(feature = "local_queue") {
        assert!(
            result
                .expect("local worker config")
                .job_update_lambda()
                .is_none()
        );
    } else {
        let error = result.err().expect("upstream requires a job update Lambda");
        assert!(error.to_string().contains("WEB_SOCKET_RESPONSE_LAMBDA"));
    }

    let mut config = config;
    config["WEB_SOCKET_RESPONSE_LAMBDA"] = json!("job-updates");
    let config = serde_json::from_value::<Config>(config).expect("config with a Lambda");
    assert_eq!(
        config.job_update_lambda().map(|function| function.as_ref()),
        Some("job-updates"),
    );
}
