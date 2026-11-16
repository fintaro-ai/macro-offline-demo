use axum::{
    extract::Request,
    http::{StatusCode, header::HOST},
    middleware::{Next, from_fn},
    response::IntoResponse,
};
use std::sync::Arc;

#[cfg(test)]
mod test;

/// Preserve exact alias ports before rmcp applies its host allowlist.
pub(super) fn layer(router: axum::Router, hosts: Vec<String>) -> axum::Router {
    if hosts.is_empty() {
        return router;
    }
    let hosts = Arc::new(hosts);
    router.layer(from_fn(move |request: Request, next: Next| {
        let hosts = hosts.clone();
        async move {
            let headers_allowed = request.headers().get_all(HOST).iter().all(|host| {
                host.to_str()
                    .is_ok_and(|value| crate::config::mcp_hosts::has_allowed_port(value, &hosts))
            });
            let uri_allowed = request.uri().authority().is_none_or(|authority| {
                crate::config::mcp_hosts::has_allowed_port(authority.as_str(), &hosts)
            });
            if !headers_allowed || !uri_allowed {
                return (StatusCode::FORBIDDEN, "Forbidden: Host port is not allowed")
                    .into_response();
            }
            next.run(request).await
        }
    }))
}
