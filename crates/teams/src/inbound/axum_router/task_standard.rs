//! `GET`/`PATCH /team/task-standard`: the skill AI agents follow when they
//! create or change the team's tasks.

use std::sync::Arc;

use axum::{
    Json, Router,
    extract::{FromRef, State},
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::get,
};
use entity_access::{
    domain::{
        models::{AdminTeamRole, EntityType, MemberTeamRole, ViewAccessLevel},
        ports::EntityAccessService,
    },
    inbound::axum_extractors::{MacroUserTeamExtractorV2, OptionalMacroUserTeamExtractorV2},
};
use macro_authorization::{MacroAuthorizationService, MacroAuthorizationState};
use model_error_response::ErrorResponse;
use rootcause::Report;

use crate::domain::task_standard::{TaskStandardError, TaskStandardService, TaskStandardSkill};

/// Router state for the task standard endpoints.
pub struct TaskStandardRouterState<S, Eas, Auth> {
    /// The task standard service.
    pub service: Arc<S>,
    /// The entity access service.
    pub entity_access_service: Arc<Eas>,
    /// State for request authorization.
    pub authorization_state: MacroAuthorizationState<Auth>,
}

impl<S, Eas, Auth> Clone for TaskStandardRouterState<S, Eas, Auth> {
    fn clone(&self) -> Self {
        Self {
            service: self.service.clone(),
            entity_access_service: self.entity_access_service.clone(),
            authorization_state: self.authorization_state.clone(),
        }
    }
}

impl<S, Eas, Auth> FromRef<TaskStandardRouterState<S, Eas, Auth>> for Arc<Eas> {
    fn from_ref(state: &TaskStandardRouterState<S, Eas, Auth>) -> Self {
        state.entity_access_service.clone()
    }
}

impl<S, Eas, Auth> FromRef<TaskStandardRouterState<S, Eas, Auth>>
    for MacroAuthorizationState<Auth>
{
    fn from_ref(state: &TaskStandardRouterState<S, Eas, Auth>) -> Self {
        state.authorization_state.clone()
    }
}

/// The team's task standard, `null` when it has none.
#[derive(Debug, serde::Serialize, utoipa::ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct TaskStandardResponse {
    /// The skill agents follow for the team's tasks.
    pub skill: Option<TaskStandardSkill>,
}

/// Request body for `PATCH /team/task-standard`.
#[derive(Debug, serde::Deserialize, utoipa::ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PatchTaskStandardRequest {
    /// The skill document to use, or `null` to clear the task standard.
    pub document_id: Option<uuid::Uuid>,
}

/// Routes for the task standard, to merge at the service root.
pub fn task_standard_router<S, Eas, Auth, St>(
    state: TaskStandardRouterState<S, Eas, Auth>,
) -> Router<St>
where
    S: TaskStandardService,
    Eas: EntityAccessService,
    Auth: MacroAuthorizationService,
    St: Send + Sync + 'static,
{
    Router::new()
        .route(
            "/team/task-standard",
            get(get_handler::<S, Eas, Auth>).patch(patch_handler::<S, Eas, Auth>),
        )
        .with_state(state)
}

/// The skill AI agents follow when they create or change the caller's team's
/// tasks. Any team member may read it; `skill` is `null` when the caller has
/// no team, the team has none, or the skill is no longer an active skill.
#[utoipa::path(
    get,
    path = "/team/task-standard",
    operation_id = "get_team_task_standard",
    responses(
        (status = 200, body = TaskStandardResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 500, body = ErrorResponse),
    ),
)]
#[tracing::instrument(skip_all, err)]
pub async fn get_handler<
    S: TaskStandardService,
    Eas: EntityAccessService,
    Auth: MacroAuthorizationService,
>(
    access: OptionalMacroUserTeamExtractorV2<MemberTeamRole, Eas, Auth>,
    State(state): State<TaskStandardRouterState<S, Eas, Auth>>,
) -> Result<Json<TaskStandardResponse>, TaskStandardHttpError> {
    let Some(receipt) = access.entity_access_receipt else {
        return Ok(Json(TaskStandardResponse { skill: None }));
    };
    let skill = state
        .service
        .task_standard(receipt)
        .await
        .map_err(TaskStandardHttpError::Domain)?;
    Ok(Json(TaskStandardResponse { skill }))
}

/// Set the skill AI agents follow when they create or change the team's
/// tasks, or clear it with `documentId: null`. The document must be an active
/// markdown skill the caller can view; share it with the team so every
/// member's agents can read it. Requires the caller to be an Admin or Owner
/// of the team.
#[utoipa::path(
    patch,
    path = "/team/task-standard",
    operation_id = "patch_team_task_standard",
    request_body = PatchTaskStandardRequest,
    responses(
        (status = 200, body = TaskStandardResponse),
        (status = 400, body = ErrorResponse),
        (status = 401, body = ErrorResponse),
        (status = 403, body = ErrorResponse),
        (status = 500, body = ErrorResponse),
    ),
)]
#[tracing::instrument(skip_all, fields(document_id = ?req.document_id), err)]
pub async fn patch_handler<
    S: TaskStandardService,
    Eas: EntityAccessService,
    Auth: MacroAuthorizationService,
>(
    access: MacroUserTeamExtractorV2<AdminTeamRole, Eas, Auth>,
    State(state): State<TaskStandardRouterState<S, Eas, Auth>>,
    Json(req): Json<PatchTaskStandardRequest>,
) -> Result<Json<TaskStandardResponse>, TaskStandardHttpError> {
    let receipt = access.entity_access_receipt;
    if let Some(document_id) = req.document_id {
        // An admin may only pick a skill they can read, so the setting never
        // names a document to members its admin could not see.
        let user_id = receipt
            .acting_user_id()
            .ok_or(TaskStandardHttpError::Domain(Report::new(
                TaskStandardError::InvalidReceipt,
            )))?;
        state
            .entity_access_service
            .generate_entity_access_receipt::<ViewAccessLevel>(
                user_id,
                None,
                &document_id.to_string(),
                EntityType::Document,
            )
            .await
            .map_err(|_| TaskStandardHttpError::NoDocumentAccess)?;
    }
    let skill = state
        .service
        .set_task_standard(receipt, req.document_id)
        .await
        .map_err(TaskStandardHttpError::Domain)?;
    Ok(Json(TaskStandardResponse { skill }))
}

/// An HTTP view of [`TaskStandardError`].
#[derive(Debug)]
pub enum TaskStandardHttpError {
    /// The service refused or failed.
    Domain(Report<TaskStandardError>),
    /// The caller cannot view the document.
    NoDocumentAccess,
}

const NO_DOCUMENT_ACCESS: &str = "the document does not exist or you cannot view it";

impl std::fmt::Display for TaskStandardHttpError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Domain(report) => write!(f, "{}", report.current_context()),
            Self::NoDocumentAccess => f.write_str(NO_DOCUMENT_ACCESS),
        }
    }
}

impl IntoResponse for TaskStandardHttpError {
    fn into_response(self) -> Response {
        let status = match &self {
            Self::NoDocumentAccess => StatusCode::BAD_REQUEST,
            Self::Domain(report) => match report.current_context() {
                TaskStandardError::InvalidReceipt | TaskStandardError::NotASkill => {
                    StatusCode::BAD_REQUEST
                }
                TaskStandardError::Storage => {
                    tracing::error!(error = ?report, "task standard storage failed");
                    StatusCode::INTERNAL_SERVER_ERROR
                }
            },
        };
        (
            status,
            Json(ErrorResponse {
                message: self.to_string().into(),
            }),
        )
            .into_response()
    }
}
