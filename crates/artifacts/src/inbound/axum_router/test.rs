use super::CreateArtifactRequest;

fn request(json: serde_json::Value) -> CreateArtifactRequest {
    serde_json::from_value(json).expect("a valid create request")
}

#[test]
fn create_request_serializes_its_folder_as_the_shared_extractor_reads_it() {
    let folder = uuid::Uuid::new_v4();
    let serialized = serde_json::to_value(request(serde_json::json!({
        "name": "Report",
        "project_id": folder,
        "files": [{
            "path": "index.html",
            "content_type": "text/html",
            "sha256": "00",
            "content_base64": "PHA+aGk8L3A+",
        }],
    })))
    .expect("serializes");

    assert_eq!(
        serialized,
        serde_json::json!({ "projectId": folder.to_string() })
    );
}

#[test]
fn create_request_without_a_folder_serializes_no_project() {
    let serialized =
        serde_json::to_value(request(serde_json::json!({ "name": "Report" }))).expect("serializes");

    assert_eq!(serialized, serde_json::json!({}));
}
