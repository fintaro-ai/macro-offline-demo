use std::{collections::BTreeSet, sync::Arc};

use axum::{
    Json, Router,
    extract::{FromRef, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::post,
};

use macro_authorization::{
    MacroAuthorizationExtractor, MacroAuthorizationService, MacroAuthorizationState, UserOrInternal,
};

use crate::domain::{
    models::{BulkWakeupRequest, BulkWakeupResponse},
    ports::{SyncWakeupService, WakeupAccess},
};

/// The web client batches at most this many documents per request.
const MAX_WAKEUP_DOCUMENTS: usize = 100;

pub struct SyncServiceRouterState<Svc, Access, Auth> {
    pub service: Arc<Svc>,
    pub access: Arc<Access>,
    pub authorization_state: MacroAuthorizationState<Auth>,
}

impl<Svc, Access, Auth> Clone for SyncServiceRouterState<Svc, Access, Auth> {
    fn clone(&self) -> Self {
        Self {
            service: self.service.clone(),
            access: self.access.clone(),
            authorization_state: self.authorization_state.clone(),
        }
    }
}

impl<Svc, Access, Auth> FromRef<SyncServiceRouterState<Svc, Access, Auth>>
    for MacroAuthorizationState<Auth>
{
    fn from_ref(state: &SyncServiceRouterState<Svc, Access, Auth>) -> Self {
        state.authorization_state.clone()
    }
}

pub fn sync_service_router<Svc, Access, Auth, S>(
    state: SyncServiceRouterState<Svc, Access, Auth>,
) -> Router<S>
where
    Svc: SyncWakeupService,
    Access: WakeupAccess,
    Auth: MacroAuthorizationService,
    S: Send + Sync + 'static,
{
    Router::new()
        .route("/wakeup", post(bulk_wakeup_handler::<Svc, Access, Auth>))
        .with_state(state)
}

#[utoipa::path(
    tag = "sync_service",
    post,
    path = "/sync_service/wakeup",
    operation_id = "bulk_wakeup_sync_service_documents",
    request_body = BulkWakeupRequest,
    responses(
        (status = 202, description = "Wakeups accepted for fire-and-forget dispatch", body = BulkWakeupResponse),
        (status = 401, description = "Authentication required (JSON error response)"),
    )
)]
pub async fn bulk_wakeup_handler<Svc, Access, Auth>(
    State(state): State<SyncServiceRouterState<Svc, Access, Auth>>,
    user: MacroAuthorizationExtractor<Auth, UserOrInternal>,
    Json(request): Json<BulkWakeupRequest>,
) -> Response
where
    Svc: SyncWakeupService,
    Access: WakeupAccess,
    Auth: MacroAuthorizationService,
{
    let document_ids: BTreeSet<String> = request
        .document_ids
        .iter()
        .take(MAX_WAKEUP_DOCUMENTS)
        .filter_map(|id| uuid::Uuid::parse_str(id).ok())
        .map(|id| id.to_string())
        .collect();
    let user_id = &user.authorization.user.macro_user_id;
    let Ok(viewable) = state
        .access
        .viewable_documents(user_id, document_ids.into_iter().collect())
        .await
    else {
        return StatusCode::INTERNAL_SERVER_ERROR.into_response();
    };
    let dispatched = state.service.bulk_wakeup(viewable);

    (
        StatusCode::ACCEPTED,
        Json(BulkWakeupResponse { dispatched }),
    )
        .into_response()
}
