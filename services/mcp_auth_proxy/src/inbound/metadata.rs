//! Discovery uses configured transport aliases and the broker's stable identity.

use crate::domain::service::{InflightAuthStore, McpAuthProxyService, McpAuthProxyServiceImpl};
use axum::{
    Json,
    extract::{OriginalUri, State},
    http::{HeaderMap, header},
};

#[cfg(test)]
mod test;

pub(super) async fn authorization_server_metadata<I: InflightAuthStore + 'static>(
    State(auth_proxy): State<McpAuthProxyServiceImpl<I>>,
) -> Json<serde_json::Value> {
    Json(auth_proxy.authorization_server_metadata())
}

pub(super) async fn protected_resource_metadata<I: InflightAuthStore + 'static>(
    State(auth_proxy): State<McpAuthProxyServiceImpl<I>>,
    headers: HeaderMap,
    OriginalUri(uri): OriginalUri,
) -> Json<serde_json::Value> {
    let authority = headers
        .get(header::HOST)
        .and_then(|host| host.to_str().ok())
        .or_else(|| uri.authority().map(|authority| authority.as_str()));
    Json(auth_proxy.protected_resource_metadata_for_authority(authority))
}
