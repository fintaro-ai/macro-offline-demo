pub(in crate::api) mod edit_thread;
pub(in crate::api) mod get_thread_access_level;
pub(in crate::api) mod get_thread_channel_shares;

#[cfg(test)]
mod test;

use crate::api::context::ApiContext;
use axum::Router;
use axum::routing::{MethodRouter, get, patch};
use macro_authorization::{
    MacroAuthorizationExtractor, MacroAuthorizationService, MacroAuthorizationState, UserOrInternal,
};
use sqlx::PgPool;

pub fn router(state: ApiContext) -> Router<ApiContext> {
    Router::new()
        .route(
            "/{thread_id}",
            with_ensured_thread(
                patch(edit_thread::edit_thread_handler),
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
/// Creating writes, so it runs only for the route's method and an authenticated caller.
/// The handler checks access to the thread.
pub(in crate::api) fn with_ensured_thread<S, Auth>(
    route: MethodRouter<S>,
    db: PgPool,
    authorization: MacroAuthorizationState<Auth>,
) -> MethodRouter<S>
where
    S: Clone + Send + Sync + 'static,
    Auth: MacroAuthorizationService,
{
    route
        .route_layer(axum::middleware::from_fn_with_state(
            db,
            macro_middleware::cloud_storage::thread::ensure_thread_exists::handler,
        ))
        .route_layer(axum::middleware::from_extractor_with_state::<
            MacroAuthorizationExtractor<Auth, UserOrInternal>,
            _,
        >(authorization))
}
