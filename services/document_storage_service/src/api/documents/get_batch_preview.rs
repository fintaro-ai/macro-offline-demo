#[cfg(test)]
pub(crate) mod test;

use std::{collections::HashSet, sync::Arc};

use crate::api::context::{AuthorizationService, EntityAccessService};
use crate::model::{
    request::documents::preview::GetBatchPreviewRequest,
    response::documents::preview::GetBatchPreviewResponse,
};
use anyhow::Result;
use axum::extract::Json;
use axum::extract::State;
use axum::response::{IntoResponse, Response};
use entity_access::{
    domain::{
        batch_view::{MAX_BATCH_PREVIEW_IDS, viewable_ids},
        models::EntityType,
    },
    inbound::axum_extractors::optional_caller_auth,
};
use macro_authorization::{
    OptionalMacroAuthorizationExtractor, UserOrInternalService, UserOrInternalServiceAuthorization,
};
use model::document::{DocumentPreview, DocumentPreviewV2, WithDocumentId};
use model::response::{GenericErrorResponse, GenericResponse};
use reqwest::StatusCode;
use sqlx::PgPool;

/// Previews of the given documents, with details only for those the caller can
/// view.
#[tracing::instrument(
    skip(db, access_service, user, req),
    fields(actor = tracing::field::Empty)
)]
#[utoipa::path(
    tag = "document",
    post,
    path = "/documents/preview",
    responses(
        (status = 200, body=GetBatchPreviewResponse),
        (status = 401, body=GenericErrorResponse),
        (status = 404, body=GenericErrorResponse),
        (status = 500, body=GenericErrorResponse),
    )
)]
pub async fn get_batch_preview_handler(
    State(db): State<PgPool>,
    State(access_service): State<Arc<EntityAccessService>>,
    user: OptionalMacroAuthorizationExtractor<AuthorizationService, UserOrInternalService>,
    Json(req): Json<GetBatchPreviewRequest>,
) -> Result<(StatusCode, Json<GetBatchPreviewResponse>), Response> {
    if let Some(actor) = user.acting_entity() {
        tracing::Span::current().record("actor", tracing::field::display(actor));
    }

    if req.document_ids.len() > MAX_BATCH_PREVIEW_IDS {
        return Err(GenericResponse::builder()
            .message("too many document ids")
            .is_error(true)
            .send(StatusCode::BAD_REQUEST)
            .into_response());
    }

    // Ensure the document ids are unique to prevent duplicate work
    let unique_document_ids: HashSet<String> = req.document_ids.iter().cloned().collect();
    let document_ids: Vec<String> = unique_document_ids.into_iter().collect();

    let viewer_id = user
        .authorization
        .as_ref()
        .and_then(UserOrInternalServiceAuthorization::acting_user)
        .map(|user| &user.macro_user_id);

    let document_preview_results =
        macro_db_client::document::preview::batch_get_document_preview_v2(
            &db,
            &document_ids,
            viewer_id,
        )
        .await
        .map_err(|err| {
            tracing::error!(error=?err, "unable to get document preview");
            GenericResponse::builder()
                .message("failed to retrive document previews")
                .is_error(true)
                .send(StatusCode::INTERNAL_SERVER_ERROR)
                .into_response()
        })?;

    let found: Vec<(&str, &str)> = document_preview_results
        .iter()
        .filter_map(|preview| match preview {
            DocumentPreviewV2::Found(data) => {
                Some((data.document_id.as_str(), data.owner.as_str()))
            }
            DocumentPreviewV2::DoesNotExist(_) => None,
        })
        .collect();
    let viewable = viewable_ids(
        access_service.as_ref(),
        &optional_caller_auth(user.authorization.as_ref()),
        EntityType::Document,
        &found,
    )
    .await
    .map_err(|err| {
        tracing::error!(error=?err, "unable to check document preview access");
        GenericResponse::builder()
            .message("failed to retrive document previews")
            .is_error(true)
            .send(StatusCode::INTERNAL_SERVER_ERROR)
            .into_response()
    })?;

    let result: Vec<DocumentPreview> = document_preview_results
        .into_iter()
        .map(|preview| match preview {
            DocumentPreviewV2::Found(data) if viewable.contains(&data.document_id) => {
                DocumentPreview::Access(data)
            }
            DocumentPreviewV2::Found(data) => DocumentPreview::NoAccess(WithDocumentId {
                document_id: data.document_id,
            }),
            DocumentPreviewV2::DoesNotExist(missing) => DocumentPreview::DoesNotExist(missing),
        })
        .collect();

    Ok((
        StatusCode::OK,
        Json(GetBatchPreviewResponse { previews: result }),
    ))
}
