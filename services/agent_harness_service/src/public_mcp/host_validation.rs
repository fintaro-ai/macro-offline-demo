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
            let mut host_headers = request.headers().get_all(HOST).iter();
            let host_header = host_headers.next();
            // A single Host must agree with HTTP/2 :authority (or an absolute
            // HTTP/1 request target), so rmcp's Host precedence cannot hide a
            // different destination. Reject duplicate headers, even identical.
            let headers_allowed = host_headers.next().is_none()
                && host_header.is_none_or(|host| {
                    host.to_str().is_ok_and(|value| {
                        crate::config::mcp_hosts::has_allowed_port(value, &hosts)
                    })
                });
            let uri_allowed = request.uri().authority().is_none_or(|authority| {
                crate::config::mcp_hosts::has_allowed_port(authority.as_str(), &hosts)
            });
            let authorities_match = match (host_header, request.uri().authority()) {
                (Some(header), Some(uri)) => header
                    .to_str()
                    .ok()
                    .and_then(|value| value.parse::<axum::http::uri::Authority>().ok())
                    .is_some_and(|host| {
                        host.host().eq_ignore_ascii_case(uri.host())
                            && host.port_u16().unwrap_or(443) == uri.port_u16().unwrap_or(443)
                    }),
                _ => true,
            };
            if !headers_allowed || !uri_allowed || !authorities_match {
                return (
                    StatusCode::FORBIDDEN,
                    "Forbidden: Host authority is not allowed",
                )
                    .into_response();
            }
            next.run(request).await
        }
    }))
}
