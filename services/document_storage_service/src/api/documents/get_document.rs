use crate::api::context::{ApiContext, AuthorizationService};
use axum::{
    Extension, Json,
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
};
use macro_authorization::{InternalOnly, MacroAuthorizationExtractor};
use model::document::DocumentBasic;
use model::document_storage_service_internal::{DocumentBasicQuery, DocumentBasicResponse};
use model::response::GenericErrorResponse;
use serde::Deserialize;

#[derive(Deserialize)]
pub struct Params {
    pub document_id: String,
}

/// Gets the basic document info for a document id.
#[utoipa::path(
        tag = "document",
        get,
        path = "/documents/{document_id}/basic",
        operation_id = "get_document_basic",
        params(
            ("document_id" = String, Path, description = "Document ID")
        ),
        responses(
            (status = 200, body=DocumentBasic),
            (status = 401, body=GenericErrorResponse),
            (status = 404, body=GenericErrorResponse),
            (status = 500, body=GenericErrorResponse),
        )
    )]
#[tracing::instrument(skip(state, document_basic, _auth))]
pub(crate) async fn get_document_basic_handler(
    _auth: MacroAuthorizationExtractor<AuthorizationService, InternalOnly>,
    State(state): State<ApiContext>,
    Extension(document_basic): Extension<DocumentBasic>,
    Path(Params { document_id }): Path<Params>,
    Query(query): Query<DocumentBasicQuery>,
) -> impl IntoResponse {
    let initial_version_id = if query.include_initial_version == Some(true) {
        state
            .documents_state
            .service
            .initial_version_id(&document_id)
            .await
    } else {
        None
    };

    (
        StatusCode::OK,
        Json(DocumentBasicResponse {
            document: document_basic,
            initial_version_id,
        }),
    )
        .into_response()
}
