use model::document::FileType;
use model::document::response::{CreateDocumentRequest, EMAIL_ATTACHMENT_NOT_FOUND_CODE};
use model::document_storage_service_internal::ContentUploadedRequest;
use serde_json::json;
use wiremock::{
    Mock, MockServer, ResponseTemplate,
    matchers::{body_json, method, path, query_param},
};

use super::CreateDocumentInternalError;
use crate::DocumentStorageServiceClient;

#[tokio::test]
async fn content_upload_notifies_with_the_original_file_metadata() {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/internal/documents/doc-1/content-uploaded"))
        .and(body_json(json!({
            "file_type": "docx",
            "document_version_id": "converted",
            "original_mime_type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        })))
        .respond_with(ResponseTemplate::new(200))
        .expect(1)
        .mount(&server)
        .await;

    DocumentStorageServiceClient::new("internal-key".into(), server.uri())
        .publish_document_content_uploaded(
            "doc-1",
            &ContentUploadedRequest {
                file_type: FileType::Docx,
                document_version_id: Some("converted".into()),
                original_mime_type: Some(FileType::Docx.mime_type().into()),
                original_size_bytes: None,
            },
        )
        .await
        .unwrap();
}

#[tokio::test]
async fn basic_document_read_accepts_a_response_from_an_old_service() {
    let server = MockServer::start().await;
    Mock::given(method("GET"))
        .and(path("/internal/documents/doc-1/basic"))
        .and(query_param("include_initial_version", "true"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "documentId": "doc-1",
            "documentName": "test",
            "owner": "00000000-0000-0000-0000-000000000001",
            "fileType": "pdf",
            "deletedAt": null,
        })))
        .expect(1)
        .mount(&server)
        .await;

    let response = DocumentStorageServiceClient::new("internal-key".into(), server.uri())
        .get_document_basic_with_version("doc-1", true)
        .await
        .unwrap()
        .unwrap();
    assert_eq!(response.document.try_file_type(), Some(FileType::Pdf));
    assert_eq!(response.initial_version_id, None);
}

async fn create_answered_by(response: ResponseTemplate) -> Result<(), CreateDocumentInternalError> {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path("/internal/documents"))
        .respond_with(response)
        .expect(1)
        .mount(&server)
        .await;
    let request = CreateDocumentRequest {
        id: None,
        sha: "sha".to_string(),
        document_name: "contract".to_string(),
        file_type: Some("pdf".to_string()),
        mime_type: Some("application/pdf".to_string()),
        document_family_id: None,
        branched_from_id: None,
        branched_from_version_id: None,
        job_id: None,
        project_id: None,
        team_id: None,
        created_at: None,
        email_attachment_id: Some(uuid::Uuid::from_u128(0xA77)),
        is_task: false,
        skip_history: true,
    };
    DocumentStorageServiceClient::new("internal-key".into(), server.uri())
        .create_document_internal(request, "macro|user@example.com")
        .await
        .map(|_| ())
}

#[tokio::test]
async fn a_missing_email_attachment_is_its_own_error() {
    let result = create_answered_by(ResponseTemplate::new(404).set_body_json(json!({
        "code": EMAIL_ATTACHMENT_NOT_FOUND_CODE,
        "message": "email attachment not found",
    })))
    .await;

    assert!(
        matches!(
            result,
            Err(CreateDocumentInternalError::EmailAttachmentNotFound)
        ),
        "got {result:?}"
    );
}

#[tokio::test]
async fn any_other_not_found_stays_a_failure() {
    let result = create_answered_by(
        ResponseTemplate::new(404).set_body_json(json!({ "message": "document not found: x" })),
    )
    .await;

    assert!(
        matches!(result, Err(CreateDocumentInternalError::Internal(_))),
        "got {result:?}"
    );
}
