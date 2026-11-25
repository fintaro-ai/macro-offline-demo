//! Handler for batch project previews.

#[cfg(test)]
mod test;

use axum::{Json, extract::State};
use entity_access::{
    domain::ports::EntityAccessService, inbound::axum_extractors::optional_caller_auth,
};
use macro_authorization::{
    MacroAuthorizationService, OptionalMacroAuthorizationExtractor, UserOrInternalService,
};
use model::project::{
    request::GetBatchProjectPreviewRequest, response::GetBatchProjectPreviewResponse,
};

use super::ProjectRouterState;
use crate::domain::{models::ProjectError, ports::ProjectService};

/// Get previews for a batch of project IDs, with details only for those the
/// caller can view.
#[utoipa::path(
    tag = "project",
    post,
    path = "/projects/preview",
    operation_id = "get_batch_project_preview",
    responses(
        (status = 200, body = GetBatchProjectPreviewResponse),
        (status = 401, body = model::response::GenericErrorResponse),
        (status = 500, body = model::response::GenericErrorResponse),
    )
)]
#[tracing::instrument(
    skip(state, user, request),
    fields(actor = tracing::field::Empty),
    err
)]
pub async fn get_batch_preview_handler<T, Svc, Auth>(
    State(state): State<ProjectRouterState<T, Svc, Auth>>,
    user: OptionalMacroAuthorizationExtractor<Auth, UserOrInternalService>,
    Json(request): Json<GetBatchProjectPreviewRequest>,
) -> Result<Json<GetBatchProjectPreviewResponse>, ProjectError>
where
    T: ProjectService,
    Svc: EntityAccessService,
    Auth: MacroAuthorizationService,
{
    if let Some(actor) = user.acting_entity() {
        tracing::Span::current().record("actor", tracing::field::display(actor));
    }
    let previews = state
        .service
        .get_batch_preview(
            optional_caller_auth(user.authorization.as_ref()),
            state.access_service.as_ref(),
            request.project_ids,
        )
        .await?;
    Ok(Json(GetBatchProjectPreviewResponse { previews }))
}
