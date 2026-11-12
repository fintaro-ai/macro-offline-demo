//! Thin personal-session and dedicated-worker HTTP adapters for voice controls.

use super::*;
use crate::domain::voice_participant::*;
use macro_authorization::UserOnly;

/// Read current generation and observed controls.
#[utoipa::path(get, operation_id = "get_voice_participant", path = "/call/record/{call_id}/voice", params(("call_id" = Uuid, Path)), responses((status = 200, body = VoiceParticipantStatus), (status = 403), (status = 404)))]
#[tracing::instrument(skip_all, err)]
pub async fn get<S: CallService, Svc: EntityAccessService, Auth: MacroAuthorizationService>(
    State(state): State<CallRouterState<S, Svc, Auth>>,
    axum::extract::Path(call_id): axum::extract::Path<Uuid>,
    user: MacroAuthorizationExtractor<Auth, UserOnly>,
    headers: HeaderMap,
) -> Result<Json<VoiceParticipantStatus>, CallError> {
    refuse_code_execution_token(&headers)?;
    let personal = user.authorization.origin == CredentialOrigin::Session
        && !is_agent_run(user.authorization.agent_id.is_some(), &headers);
    Ok(Json(
        state
            .service
            .get_voice_participant(call_id, user.authorization.macro_user_id, personal)
            .await?,
    ))
}

/// Add one explicit named participant.
#[utoipa::path(put, operation_id = "add_voice_participant", path = "/call/record/{call_id}/voice", params(("call_id" = Uuid, Path)), request_body = VoiceParticipantAddRequest, responses((status = 200, body = VoiceParticipantStatus), (status = 403), (status = 409), (status = 429)))]
#[tracing::instrument(skip_all, err)]
pub async fn add<S: CallService, Svc: EntityAccessService, Auth: MacroAuthorizationService>(
    State(state): State<CallRouterState<S, Svc, Auth>>,
    axum::extract::Path(call_id): axum::extract::Path<Uuid>,
    user: MacroAuthorizationExtractor<Auth, UserOnly>,
    headers: HeaderMap,
    Json(request): Json<VoiceParticipantAddRequest>,
) -> Result<Json<VoiceParticipantStatus>, CallError> {
    refuse_code_execution_token(&headers)?;
    let personal = user.authorization.origin == CredentialOrigin::Session
        && !is_agent_run(user.authorization.agent_id.is_some(), &headers);
    Ok(Json(
        state
            .service
            .add_voice_participant(call_id, user.authorization.macro_user_id, personal, request)
            .await?,
    ))
}

/// Apply fenced pause and global output controls.
#[utoipa::path(patch, operation_id = "update_voice_participant", path = "/call/record/{call_id}/voice", params(("call_id" = Uuid, Path)), request_body = VoiceParticipantUpdateRequest, responses((status = 200, body = VoiceParticipantStatus), (status = 403), (status = 409)))]
#[tracing::instrument(skip_all, err)]
pub async fn update<S: CallService, Svc: EntityAccessService, Auth: MacroAuthorizationService>(
    State(state): State<CallRouterState<S, Svc, Auth>>,
    axum::extract::Path(call_id): axum::extract::Path<Uuid>,
    user: MacroAuthorizationExtractor<Auth, UserOnly>,
    headers: HeaderMap,
    Json(request): Json<VoiceParticipantUpdateRequest>,
) -> Result<Json<VoiceParticipantStatus>, CallError> {
    refuse_code_execution_token(&headers)?;
    let personal = user.authorization.origin == CredentialOrigin::Session
        && !is_agent_run(user.authorization.agent_id.is_some(), &headers);
    Ok(Json(
        state
            .service
            .update_voice_participant(call_id, user.authorization.macro_user_id, personal, request)
            .await?,
    ))
}

/// Invalidate the generation before deleting its dispatch and participant.
#[utoipa::path(delete, operation_id = "remove_voice_participant", path = "/call/record/{call_id}/voice", params(("call_id" = Uuid, Path)), request_body = VoiceParticipantRemoveRequest, responses((status = 200, body = VoiceParticipantStatus), (status = 403), (status = 409)))]
#[tracing::instrument(skip_all, err)]
pub async fn remove<S: CallService, Svc: EntityAccessService, Auth: MacroAuthorizationService>(
    State(state): State<CallRouterState<S, Svc, Auth>>,
    axum::extract::Path(call_id): axum::extract::Path<Uuid>,
    user: MacroAuthorizationExtractor<Auth, UserOnly>,
    headers: HeaderMap,
    Json(request): Json<VoiceParticipantRemoveRequest>,
) -> Result<Json<VoiceParticipantStatus>, CallError> {
    refuse_code_execution_token(&headers)?;
    let personal = user.authorization.origin == CredentialOrigin::Session
        && !is_agent_run(user.authorization.agent_id.is_some(), &headers);
    Ok(Json(
        state
            .service
            .remove_voice_participant(call_id, user.authorization.macro_user_id, personal, request)
            .await?,
    ))
}

/// Dedicated bearer extraction; this secret is never accepted by browser call routes.
pub struct VoiceWorkerAccess;
impl<S: CallService> FromRequestParts<InternalCallRouterState<S>> for VoiceWorkerAccess {
    type Rejection = StatusCode;
    async fn from_request_parts(
        parts: &mut Parts,
        state: &InternalCallRouterState<S>,
    ) -> Result<Self, Self::Rejection> {
        let token = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|value| value.to_str().ok())
            .and_then(|value| value.strip_prefix("Bearer "))
            .ok_or(StatusCode::UNAUTHORIZED)?;
        if state.service.validate_voice_worker(token) {
            Ok(Self)
        } else {
            Err(StatusCode::UNAUTHORIZED)
        }
    }
}

/// Claim this generation before any provider connection opens.
#[tracing::instrument(skip_all, err)]
pub async fn claim<S: CallService>(
    State(state): State<InternalCallRouterState<S>>,
    _: VoiceWorkerAccess,
    axum::extract::Path(call_id): axum::extract::Path<Uuid>,
    Json(request): Json<VoiceWorkerRequest>,
) -> Result<Json<VoiceWorkerControl>, CallError> {
    Ok(Json(
        state
            .service
            .control_voice_worker(call_id, request, VoiceWorkerOperation::Claim)
            .await?,
    ))
}
/// Renew the same process's bounded lease and retrieve authoritative controls.
#[tracing::instrument(skip_all, err)]
pub async fn heartbeat<S: CallService>(
    State(state): State<InternalCallRouterState<S>>,
    _: VoiceWorkerAccess,
    axum::extract::Path(call_id): axum::extract::Path<Uuid>,
    Json(request): Json<VoiceWorkerRequest>,
) -> Result<Json<VoiceWorkerControl>, CallError> {
    Ok(Json(
        state
            .service
            .control_voice_worker(call_id, request, VoiceWorkerOperation::Heartbeat)
            .await?,
    ))
}
/// Acknowledge fully stopped media/provider work.
#[tracing::instrument(skip_all, err)]
pub async fn release<S: CallService>(
    State(state): State<InternalCallRouterState<S>>,
    _: VoiceWorkerAccess,
    axum::extract::Path(call_id): axum::extract::Path<Uuid>,
    Json(request): Json<VoiceWorkerRequest>,
) -> Result<Json<VoiceWorkerControl>, CallError> {
    Ok(Json(
        state
            .service
            .control_voice_worker(call_id, request, VoiceWorkerOperation::Release)
            .await?,
    ))
}

/// Separate worker and Zitadel credentials; no caller-supplied owner or room.
#[tracing::instrument(skip_all, err)]
pub async fn room_grant<S: CallService>(
    State(state): State<InternalCallRouterState<S>>,
    _: VoiceWorkerAccess,
    axum::extract::Path(call_id): axum::extract::Path<Uuid>,
    headers: HeaderMap,
    Json(request): Json<VoiceWorkerRequest>,
) -> Result<impl axum::response::IntoResponse, CallError> {
    let token = headers
        .get("x-vcd-authorization")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("Bearer "))
        .ok_or_else(|| CallError::Forbidden("vcd owner authorization required".into()))?;
    let grant = state
        .service
        .voice_room_grant(call_id, request, token)
        .await?;
    Ok(([(header::CACHE_CONTROL, "no-store")], Json(grant)))
}
