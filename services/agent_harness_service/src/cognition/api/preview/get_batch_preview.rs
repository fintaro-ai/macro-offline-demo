#[cfg(test)]
mod test;

use crate::cognition::api::context::{DcsAuthorizationService, DcsEntityAccessService};
use anyhow::Result;
use axum::extract::{Json, State};
use axum::{extract, http::StatusCode};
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
use model::chat::preview::{ChatPreview, ChatPreviewV2, WithChatId};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;
use std::{collections::HashSet, sync::Arc};
use utoipa::ToSchema;

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct GetBatchPreviewRequest {
    pub chat_ids: Vec<String>,
}

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct GetBatchPreviewResponse {
    pub previews: Vec<ChatPreview>,
}

/// Previews of the given chats, with details only for those the caller can
/// view.
#[utoipa::path(
        post,
        path = "/preview",
        operation_id = "get_batch_preview",
        responses(
            (status = 200, body=GetBatchPreviewResponse),
            (status = 401, body=String),
            (status = 500, body=String),
        )
    )]
#[tracing::instrument(skip(db, access_service, user))]
pub async fn handler(
    State(db): State<PgPool>,
    State(access_service): State<Arc<DcsEntityAccessService>>,
    // Anonymous access is allowed, but supplied invalid/expired credentials
    // are still rejected with a 401 (matches the pre-migration behavior of
    // the router-wide auth layer).
    user: OptionalMacroAuthorizationExtractor<DcsAuthorizationService, UserOrInternalService>,
    req: extract::Json<GetBatchPreviewRequest>,
) -> Result<(StatusCode, Json<GetBatchPreviewResponse>), (StatusCode, String)> {
    if req.chat_ids.len() > MAX_BATCH_PREVIEW_IDS {
        return Err((StatusCode::BAD_REQUEST, "too many chat ids".to_string()));
    }

    // Ensure the document ids are unique to prevent duplicate work
    let unique_chat_ids: HashSet<String> = req.chat_ids.iter().cloned().collect();
    let chat_ids: Vec<String> = unique_chat_ids.into_iter().collect();

    let viewer_id = user
        .authorization
        .as_ref()
        .and_then(UserOrInternalServiceAuthorization::acting_user)
        .map(|user| &user.macro_user_id);

    let chat_preview_results =
        macro_db_client::chat::preview::batch_get_document_preview_v2(&db, &chat_ids, viewer_id)
            .await
            .map_err(|e| {
                tracing::error!(error = %e,  "unable to get batch preview");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "unable to get chat previews".to_string(),
                )
            })?;

    let found: Vec<(&str, &str)> = chat_preview_results
        .iter()
        .filter_map(|preview| match preview {
            ChatPreviewV2::Found(data) => Some((data.chat_id.as_str(), data.owner.as_str())),
            ChatPreviewV2::InOthersTrash(_) | ChatPreviewV2::DoesNotExist(_) => None,
        })
        .collect();
    let viewable = viewable_ids(
        access_service.as_ref(),
        &optional_caller_auth(user.authorization.as_ref()),
        EntityType::Chat,
        &found,
    )
    .await
    .map_err(|e| {
        tracing::error!(error = ?e, "unable to check chat preview access");
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            "unable to get chat previews".to_string(),
        )
    })?;

    let result: Vec<ChatPreview> = chat_preview_results
        .into_iter()
        .map(|preview| match preview {
            ChatPreviewV2::Found(data) if viewable.contains(&data.chat_id) => {
                ChatPreview::Access(data)
            }
            ChatPreviewV2::Found(data) => ChatPreview::NoAccess(WithChatId {
                chat_id: data.chat_id,
            }),
            ChatPreviewV2::InOthersTrash(trashed) => ChatPreview::NoAccess(trashed),
            ChatPreviewV2::DoesNotExist(missing) => ChatPreview::DoesNotExist(missing),
        })
        .collect();

    Ok((
        StatusCode::OK,
        Json(GetBatchPreviewResponse { previews: result }),
    ))
}
