use super::*;
use axum::{
    Router,
    body::Body,
    http::{StatusCode, header::AUTHORIZATION},
    routing::get,
};
use tower::ServiceExt;

fn route(template: &str) -> RouteTemplate {
    RouteTemplate::new(template).unwrap()
}

#[test]
fn api_event_carries_only_closed_values() {
    let events = events(
        route("/documents/{document_id}"),
        UsageMethod::Get,
        404,
        120,
        UsageClient::Web,
        true,
    );
    assert_eq!(events.len(), 2);
    assert_eq!(events[0].name, "api");
    assert_eq!(
        events[0].details,
        vec![
            UsageDetail::RouteGroup(UsageRouteGroup::Documents),
            UsageDetail::Route(route("/documents/{document_id}")),
            UsageDetail::Method(UsageMethod::Get),
            UsageDetail::Status(UsageStatusClass::ClientError),
            UsageDetail::Duration(UsageDuration::Under500Ms),
            UsageDetail::Error(UsageErrorCode::NotFound),
        ]
    );
    assert_eq!(events[1].name, "aktiv");
    assert!(events[1].details.is_empty());
}

#[test]
fn success_has_no_error_code() {
    let events = events(
        route("/search"),
        UsageMethod::Post,
        200,
        2500,
        UsageClient::Api,
        true,
    );
    assert!(
        !events[0]
            .details
            .iter()
            .any(|d| matches!(d, UsageDetail::Error(_)))
    );
    assert!(
        events[0]
            .details
            .contains(&UsageDetail::Duration(UsageDuration::Over2S))
    );
}

#[test]
fn redirects_are_not_counted() {
    assert!(
        events(
            route("/login"),
            UsageMethod::Get,
            302,
            5,
            UsageClient::Web,
            true
        )
        .is_empty()
    );
}

#[test]
fn concrete_urls_are_not_templates() {
    assert!(RouteTemplate::new("/documents/12345").is_none());
    assert!(RouteTemplate::new("/documents/0b1f6c1e-1111-4222-8333-444455556666").is_none());
}

#[test]
fn client_comes_from_user_agent_class() {
    assert_eq!(
        client_of(Some("Mozilla/5.0 (X11; Linux)")),
        UsageClient::Web
    );
    assert_eq!(
        client_of(Some("Mozilla/5.0 (iPhone) Mobile/15E148")),
        UsageClient::Mobile
    );
    assert_eq!(client_of(Some("curl/8")), UsageClient::Api);
    assert_eq!(client_of(None), UsageClient::Api);
}

#[test]
fn no_verified_token_means_no_user() {
    let jwt = JwtValidationArgs::new_testing();
    let mut parts = axum::http::Request::builder()
        .body(())
        .unwrap()
        .into_parts()
        .0;
    assert_eq!(verified_user(&mut parts, &jwt), None);
    let mut parts = axum::http::Request::builder()
        .header(AUTHORIZATION, "Bearer not-a-jwt")
        .body(())
        .unwrap()
        .into_parts()
        .0;
    assert_eq!(verified_user(&mut parts, &jwt), None);
}

#[tokio::test]
async fn passes_the_response_through_when_umami_is_off() {
    let state = UsageState {
        analytics: Arc::new(AnalyticsClient::noop()),
        jwt: JwtValidationArgs::new_testing(),
        report_active: true,
    };
    let app = Router::new()
        .route("/ping", get(|| async { StatusCode::IM_A_TEAPOT }))
        .layer(axum::middleware::from_fn_with_state(state, track_api_usage));
    let response = app
        .oneshot(Request::builder().uri("/ping").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(response.status(), StatusCode::IM_A_TEAPOT);
}

#[test]
fn active_is_left_out_when_the_service_does_not_report_it() {
    let events = events(
        route("/ping"),
        UsageMethod::Get,
        200,
        5,
        UsageClient::Web,
        false,
    );
    assert_eq!(events.len(), 1);
    assert_eq!(events[0].name, "api");
}
