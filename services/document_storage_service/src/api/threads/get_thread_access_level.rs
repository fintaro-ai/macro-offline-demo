use std::sync::Arc;

use axum::http::StatusCode;
use axum::response::IntoResponse;
use axum::{Extension, Json};
use entity_access::domain::models::EntityPermission;
use model::response::GenericResponse;
use model::thread::response::GetThreadUserAccessLevelResponse;

use super::ViewThreadAccess;

#[tracing::instrument(skip_all, fields(thread_id = %access.entity_access_receipt.entity().entity_id))]
pub async fn handler(access: Extension<Arc<ViewThreadAccess>>) -> impl IntoResponse {
    let EntityPermission::AccessLevel { access_level } =
        *access.entity_access_receipt.entity_permission()
    else {
        return GenericResponse::builder()
            .message("failed to get user access level")
            .is_error(true)
            .send(StatusCode::INTERNAL_SERVER_ERROR);
    };

    (
        StatusCode::OK,
        Json(GetThreadUserAccessLevelResponse {
            user_access_level: access_level,
        }),
    )
        .into_response()
}
