use crate::api::context::ApiContext;
use crate::api::context::{AuthorizationService, EntityAccessService};
use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::{Extension, Json, extract};
use entity_access::inbound::axum_extractors::ProjectBodyAccessLevelExtractorV2;
use macro_db_client::share_permission::edit::edit_thread_permission;
use macro_middleware::cloud_storage::thread::ensure_thread_exists::ThreadSharePermissionId;
use model::response::{
    ErrorResponse, GenericErrorResponse, GenericSuccessResponse, SuccessResponse,
};
use models_permissions::share_permission::access_level::EditAccessLevel;
use std::sync::Arc;

use super::EditThreadAccess;

#[derive(serde::Deserialize)]
pub struct ThreadParams {
    pub thread_id: uuid::Uuid,
}

#[derive(serde::Serialize, serde::Deserialize, Debug, utoipa::ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PatchThreadRequestV2 {
    /// The new project that the thread will belong to.
    pub project_id: Option<String>,
    /// The share permissions for the thread.
    pub share_permission:
        Option<models_permissions::share_permission::UpdateSharePermissionRequestV2>,
}

/// Edits the share permissions of a thread.
#[utoipa::path(
    tag = "threads",
    patch,
    operation_id="edit_thread_v2",
    path = "/threads/{thread_id}",
    params(
            ("thread_id" = String, Path, description = "thread ID")
    ),
    request_body = PatchThreadRequestV2,
    responses(
            (status = 200, body=SuccessResponse),
            (status = 401, body=GenericErrorResponse),
            (status = 500, body=GenericErrorResponse),
    )
)]
#[tracing::instrument(skip_all, fields(thread_id = %thread.thread_id))]
pub async fn edit_thread_handler(
    _thread_access: Extension<Arc<EditThreadAccess>>,
    State(ctx): State<ApiContext>,
    Extension(ThreadSharePermissionId(share_permission_id)): Extension<ThreadSharePermissionId>,
    thread: extract::Path<ThreadParams>,
    project: ProjectBodyAccessLevelExtractorV2<
        EditAccessLevel,
        PatchThreadRequestV2,
        EntityAccessService,
        AuthorizationService,
    >,
) -> Result<Response, Response> {
    let req = project.into_inner();

    // A scoped session shares nothing; this route's path can't say whether
    // its body does.
    if let Err(refused) = agent_correlation::context::refuse_sharing(req.share_permission.is_some())
    {
        return Err((
            StatusCode::FORBIDDEN,
            Json(ErrorResponse {
                message: refused.to_string().into(),
            }),
        )
            .into_response());
    }

    if let Some(share_permission) = req.share_permission {
        let mut tx = ctx.db.begin().await.map_err(|e| {
            tracing::error!(error=?e, "unable to edit thread");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorResponse {
                    message: "unable to edit thread".into(),
                }),
            )
                .into_response()
        })?;

        edit_thread_permission(
            &mut tx,
            &thread.thread_id,
            &share_permission_id,
            &share_permission,
        )
        .await
        .map_err(|e| {
            tracing::error!(error=?e, "unable to update thread share permissions");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorResponse {
                    message: "unable to update thread share permissions".into(),
                }),
            )
                .into_response()
        })?;

        tx.commit().await.map_err(|e| {
            tracing::error!(error=?e, "unable to edit thread");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                Json(ErrorResponse {
                    message: "unable to edit thread".into(),
                }),
            )
                .into_response()
        })?;
    }

    Ok((
        StatusCode::OK,
        Json(SuccessResponse {
            error: false,
            data: GenericSuccessResponse::default(),
        }),
    )
        .into_response())
}
