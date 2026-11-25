//! Axum router for the consent endpoints.

use std::sync::Arc;

use axum::{
    Json, Router,
    extract::{FromRef, State},
    http::StatusCode,
    response::IntoResponse,
    routing::get,
};
use macro_authorization::{
    MacroAuthorizationExtractor, MacroAuthorizationService, MacroAuthorizationState, UserOrInternal,
};
use model_error_response::ErrorResponse;

use crate::domain::{
    models::{ConsentDecision, ConsentState, UserConsentError},
    ports::UserConsentService,
};

/// Router state for the consent endpoints.
pub struct UserConsentRouterState<S, Auth> {
    service: Arc<S>,
    authorization_state: MacroAuthorizationState<Auth>,
}

impl<S, Auth> Clone for UserConsentRouterState<S, Auth> {
    fn clone(&self) -> Self {
        Self {
            service: self.service.clone(),
            authorization_state: self.authorization_state.clone(),
        }
    }
}

impl<S: UserConsentService, Auth> UserConsentRouterState<S, Auth> {
    /// Create router state from a shared service and authorization state.
    pub fn new(service: Arc<S>, authorization_state: MacroAuthorizationState<Auth>) -> Self {
        Self {
            service,
            authorization_state,
        }
    }
}

impl<S, Auth> FromRef<UserConsentRouterState<S, Auth>> for MacroAuthorizationState<Auth> {
    fn from_ref(state: &UserConsentRouterState<S, Auth>) -> Self {
        state.authorization_state.clone()
    }
}

/// Build the consent router.
///
/// Routes:
/// - `GET /consent` — the caller's current consent.
/// - `POST /consent` — record one decision.
pub fn user_consent_router<S, Auth, T>(state: UserConsentRouterState<S, Auth>) -> Router<T>
where
    S: UserConsentService,
    Auth: MacroAuthorizationService,
    T: Send + Sync + 'static,
{
    Router::new()
        .route(
            "/consent",
            get(get_user_consent_handler::<S, Auth>).post(post_user_consent_handler::<S, Auth>),
        )
        .with_state(state)
}

/// Get the caller's analytics consent. The analytics id is present only while
/// usage statistics are granted.
#[utoipa::path(
    get,
    tag = "user",
    operation_id = "get_user_consent",
    path = "/user/consent",
    responses(
        (status = 200, body = ConsentState),
        (status = 401, body = ErrorResponse),
        (status = 500, body = ErrorResponse),
    )
)]
#[tracing::instrument(err, skip_all)]
pub async fn get_user_consent_handler<S, Auth>(
    State(state): State<UserConsentRouterState<S, Auth>>,
    user: MacroAuthorizationExtractor<Auth, UserOrInternal>,
) -> Result<Json<ConsentState>, UserConsentError>
where
    S: UserConsentService,
    Auth: MacroAuthorizationService,
{
    let consent = state
        .service
        .state(&user.authorization.user.macro_user_id)
        .await?;
    Ok(Json(consent))
}

/// Record one analytics consent decision (grant, refusal or revocation) and
/// return the new state.
#[utoipa::path(
    post,
    tag = "user",
    operation_id = "post_user_consent",
    path = "/user/consent",
    request_body = ConsentDecision,
    responses(
        (status = 200, body = ConsentState),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 404, body = ErrorResponse),
        (status = 500, body = ErrorResponse),
    )
)]
#[tracing::instrument(err, skip_all)]
pub async fn post_user_consent_handler<S, Auth>(
    State(state): State<UserConsentRouterState<S, Auth>>,
    user: MacroAuthorizationExtractor<Auth, UserOrInternal>,
    Json(body): Json<ConsentDecision>,
) -> Result<Json<ConsentState>, UserConsentError>
where
    S: UserConsentService,
    Auth: MacroAuthorizationService,
{
    let consent = state
        .service
        .record(&user.authorization.user.macro_user_id, body)
        .await?;
    Ok(Json(consent))
}

impl IntoResponse for UserConsentError {
    fn into_response(self) -> axum::response::Response {
        let (status_code, message) = match &self {
            UserConsentError::UserNotFound => (StatusCode::NOT_FOUND, self.to_string()),
            UserConsentError::Invalid(_) => (StatusCode::BAD_REQUEST, self.to_string()),
            UserConsentError::Internal(_) => {
                tracing::error!(error=?self, "consent internal server error");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "internal server error".to_string(),
                )
            }
        };
        (
            status_code,
            Json(ErrorResponse {
                message: message.into(),
            }),
        )
            .into_response()
    }
}
