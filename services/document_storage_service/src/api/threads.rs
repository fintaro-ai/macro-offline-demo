pub(in crate::api) mod edit_thread;
pub(in crate::api) mod get_thread_access_level;
pub(in crate::api) mod get_thread_channel_shares;

#[cfg(test)]
mod test;

use crate::api::context::{ApiContext, AuthorizationService, EntityAccessService};
use axum::Router;
use axum::extract::{FromRequestParts, Request, State};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use axum::routing::{MethodRouter, get, patch};
use entity_access::inbound::axum_extractors::ThreadAccessLevelExtractor;
use macro_authorization::{
    MacroAuthorizationExtractor, MacroAuthorizationService, MacroAuthorizationState, UserOrInternal,
};
use models_permissions::share_permission::access_level::{OwnerAccessLevel, ViewAccessLevel};
use sqlx::PgPool;
use std::sync::Arc;

pub(in crate::api) type EditThreadAccess =
    ThreadAccessLevelExtractor<OwnerAccessLevel, EntityAccessService, AuthorizationService>;
pub(in crate::api) type ViewThreadAccess =
    ThreadAccessLevelExtractor<ViewAccessLevel, EntityAccessService, AuthorizationService>;

pub fn router(state: ApiContext) -> Router<ApiContext> {
    Router::new()
        .route(
            "/{thread_id}",
            with_ensured_thread::<EditThreadAccess, _, _>(
                patch(edit_thread::edit_thread_handler),
                state.clone(),
                state.db.clone(),
                state.authorization_state.clone(),
            ),
        )
        .route(
            "/{thread_id}/channel-shares",
            get(get_thread_channel_shares::handler),
        )
}

/// Loads a thread's permission for `route`, creating it on first use.
///
/// Creating writes, so it runs only for the route's method and an authenticated
/// caller who passes `Access`, which is the access the route needs to the thread.
pub(in crate::api) fn with_ensured_thread<Access, S, Auth>(
    route: MethodRouter<S>,
    state: S,
    db: PgPool,
    authorization: MacroAuthorizationState<Auth>,
) -> MethodRouter<S>
where
    Access: FromRequestParts<S> + Send + Sync + 'static,
    S: Clone + Send + Sync + 'static,
    Auth: MacroAuthorizationService,
{
    route
        .route_layer(axum::middleware::from_fn_with_state(
            db,
            macro_middleware::cloud_storage::thread::ensure_thread_exists::handler,
        ))
        .route_layer(axum::middleware::from_fn_with_state(
            state,
            authorize_thread::<Access, S>,
        ))
        .route_layer(axum::middleware::from_extractor_with_state::<
            MacroAuthorizationExtractor<Auth, UserOrInternal>,
            _,
        >(authorization))
}

async fn authorize_thread<Access, S>(
    State(state): State<S>,
    request: Request,
    next: Next,
) -> Response
where
    Access: FromRequestParts<S> + Send + Sync + 'static,
    S: Send + Sync,
{
    let (mut parts, body) = request.into_parts();
    let access = match Access::from_request_parts(&mut parts, &state).await {
        Ok(access) => access,
        Err(error) => return error.into_response(),
    };
    parts.extensions.insert(Arc::new(access));
    next.run(Request::from_parts(parts, body)).await
}
