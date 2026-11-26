//! Counts every authenticated API call as the Umami event `api`, and the
//! first call of a user each day as `aktiv`.
//!
//! The event carries the route template (`MatchedPath`, never the URL),
//! route group, method, status class, error code, duration bucket and
//! client. Nothing from the request or response body, query, headers other
//! than the user agent class, or path parameters is read. Calls without a
//! verified Macro token are not counted. The send runs detached, after the
//! response is ready, and its failure never reaches the caller.

use std::{sync::Arc, time::Instant};

use analytics_client::{
    AnalyticsClient, RouteTemplate, UsageClient, UsageDetail, UsageDuration, UsageErrorCode,
    UsageEvent, UsageMethod, UsageRouteGroup, UsageStatusClass,
};
use axum::{
    extract::{MatchedPath, Request, State},
    http::header::USER_AGENT,
    middleware::Next,
    response::Response,
};
use macro_auth::{
    credential::{CredentialKind, request_credential},
    middleware::decode_jwt::{JwtToken, JwtValidationArgs, handler},
};

/// What the middleware needs: the client and the verifier of the service.
#[derive(Clone)]
pub struct UsageState {
    /// Sends the events; does nothing when Umami is off.
    pub analytics: Arc<AnalyticsClient>,
    /// The service's own token verifier.
    pub jwt: JwtValidationArgs,
    /// Whether this service also sends the daily `aktiv`. Set it on one
    /// service only: the throttle lives in each process, so two services
    /// that both send it would count the same user twice a day.
    pub report_active: bool,
}

/// Axum middleware: `from_fn_with_state(UsageState, track_api_usage)`.
///
/// Place it inside the router (a `Router::layer` on the routes), so that
/// `MatchedPath` is set. A request without one is not counted.
pub async fn track_api_usage(
    State(state): State<UsageState>,
    request: Request,
    next: Next,
) -> Response {
    if !state.analytics.umami_enabled() {
        return next.run(request).await;
    }
    let (mut parts, body) = request.into_parts();
    let user = verified_user(&mut parts, &state.jwt);
    let route = parts
        .extensions
        .get::<MatchedPath>()
        .and_then(|path| RouteTemplate::new(path.as_str()));
    let method = UsageMethod::from_http(parts.method.as_str());
    let client = client_of(
        parts
            .headers
            .get(USER_AGENT)
            .and_then(|value| value.to_str().ok()),
    );
    let request = Request::from_parts(parts, body);

    let started = Instant::now();
    let response = next.run(request).await;

    if let (Some(user), Some(route), Some(method)) = (user, route, method) {
        let events = events(
            route,
            method,
            response.status().as_u16(),
            started.elapsed().as_millis(),
            client,
            state.report_active,
        );
        let analytics = state.analytics.clone();
        tokio::spawn(async move {
            for event in events {
                let _ = analytics.track_umami(&event.borrowed(&user)).await;
            }
        });
    }
    response
}

/// The events of one call, without the user (added when sending).
struct PendingEvent {
    name: &'static str,
    client: UsageClient,
    details: Vec<UsageDetail>,
}

impl PendingEvent {
    fn borrowed<'a>(&self, user: &'a str) -> UsageEvent<'a> {
        let mut event = UsageEvent::new(self.name, Some(user)).client(self.client);
        for detail in &self.details {
            event = event.detail(detail.clone());
        }
        event
    }
}

fn events(
    route: RouteTemplate,
    method: UsageMethod,
    status: u16,
    millis: u128,
    client: UsageClient,
    report_active: bool,
) -> Vec<PendingEvent> {
    let Some(class) = UsageStatusClass::from_status(status) else {
        return Vec::new();
    };
    let mut api = vec![
        UsageDetail::RouteGroup(UsageRouteGroup::from_template(&route)),
        UsageDetail::Route(route),
        UsageDetail::Method(method),
        UsageDetail::Status(class),
        UsageDetail::Duration(UsageDuration::from_millis(millis)),
    ];
    if let Some(code) = UsageErrorCode::from_status(status) {
        api.push(UsageDetail::Error(code));
    }
    let mut events = vec![PendingEvent {
        name: "api",
        client,
        details: api,
    }];
    if report_active {
        events.push(PendingEvent {
            name: "aktiv",
            client,
            details: Vec::new(),
        });
    }
    events
}

/// The user of a request whose Macro token verifies: the one it
/// authenticates with. Anything else (no token, a bot or key credential, a
/// token that does not verify) is not counted.
fn verified_user(
    parts: &mut axum::http::request::Parts,
    jwt: &JwtValidationArgs,
) -> Option<String> {
    let credential = request_credential(parts).ok()?;
    let CredentialKind::UserToken { token, .. } = credential.kind else {
        return None;
    };
    match handler(jwt, &token).ok()? {
        JwtToken::MacroApiToken(token) => Some(token.macro_user_id),
        JwtToken::MacroAccessToken(token) => Some(token.macro_user_id),
    }
}

/// The kind of app, from the user agent class only. The desktop apps run in
/// a web view and cannot be told apart from the web app here.
fn client_of(user_agent: Option<&str>) -> UsageClient {
    match user_agent {
        Some(agent) if agent.contains("Mobile") => UsageClient::Mobile,
        Some(agent) if agent.starts_with("Mozilla/") => UsageClient::Web,
        _ => UsageClient::Api,
    }
}

#[cfg(test)]
mod test;
