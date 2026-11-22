use super::UpdateThreadProjectRequest;

/// The project extractor finds a body's project by this key in its serialized form.
#[test]
fn update_thread_project_serializes_its_project_as_project_id() {
    let body = serde_json::json!({ "projectId": "project-1" });
    let typed: UpdateThreadProjectRequest = serde_json::from_value(body.clone()).unwrap();

    assert_eq!(serde_json::to_value(typed).unwrap(), body);
}
