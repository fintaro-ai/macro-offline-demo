//! Handler for `POST /internal/documents/{document_id}/content-uploaded`.

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use entity_access::domain::ports::EntityAccessService;
use macro_authorization::{InternalOnly, MacroAuthorizationExtractor, MacroAuthorizationService};
use model::document_storage_service_internal::ContentUploadedRequest;

use super::{DocumentRouterState, Params};
use crate::domain::{
    models::DocumentError,
    ports::{DocumentContentEventService, OriginalUpload},
};

/// Publishes a content-uploaded event for an existing document.
#[tracing::instrument(err, skip(state, _internal_authorization, request))]
pub async fn content_uploaded_handler<
    T: DocumentContentEventService,
    Svc: EntityAccessService,
    Auth: MacroAuthorizationService,
>(
    State(state): State<DocumentRouterState<T, Svc, Auth>>,
    _internal_authorization: MacroAuthorizationExtractor<Auth, InternalOnly>,
    Path(Params { document_id }): Path<Params>,
    Json(request): Json<ContentUploadedRequest>,
) -> Result<StatusCode, DocumentError> {
    let original_upload = request
        .original_mime_type
        .as_deref()
        .map(|mime_type| OriginalUpload {
            mime_type,
            size_bytes: request.original_size_bytes,
        });
    state
        .service
        .publish_content_uploaded(
            &document_id,
            request.file_type,
            request.document_version_id,
            original_upload,
        )
        .await?;

    Ok(StatusCode::OK)
}
