use super::*;

fn cookies(response: &Response) -> Vec<Cookie<'static>> {
    response
        .headers()
        .get_all(header::SET_COOKIE)
        .iter()
        .map(|header| {
            Cookie::parse(header.to_str().expect("valid header").to_owned()).expect("cookie")
        })
        .collect()
}

#[test]
fn callback_creates_a_new_epoch_and_clears_the_browser_logout_latch() {
    let mut first = StatusCode::OK.into_response();
    let mut second = StatusCode::OK.into_response();
    begin_browser_session(&mut first).expect("session cookies");
    begin_browser_session(&mut second).expect("session cookies");
    let first = cookies(&first);
    let second = cookies(&second);
    let epoch = first
        .iter()
        .find(|c| c.name() == "__Host-macro_session_epoch")
        .expect("epoch");
    let next_epoch = second
        .iter()
        .find(|c| c.name() == "__Host-macro_session_epoch")
        .expect("next epoch");
    assert!(!epoch.value().is_empty());
    assert_ne!(epoch.value(), next_epoch.value());
    assert_eq!(epoch.path(), Some("/"));
    assert_eq!(epoch.secure(), Some(true));
    assert_ne!(epoch.http_only(), Some(true));
    assert_eq!(epoch.domain(), None);
    assert_eq!(epoch.same_site(), Some(SameSite::Lax));
    assert!(
        first
            .iter()
            .any(|c| c.name() == "__Host-macro_session_ending"
                && c.max_age().is_some_and(|age| age.is_zero()))
    );
}

#[test]
fn clearing_auth_marks_the_session_ending_without_destroying_the_epoch() {
    let response = clear_auth(StatusCode::OK.into_response());
    let cookies = cookies(&response);
    for name in [ACCESS_COOKIE, REFRESH_COOKIE, TRANSACTION_COOKIE, "login"] {
        assert!(
            cookies
                .iter()
                .any(|c| c.name() == name && c.max_age().is_some_and(|age| age.is_zero()))
        );
    }
    let ending = cookies
        .iter()
        .find(|c| c.name() == "__Host-macro_session_ending")
        .expect("ending latch");
    assert_eq!(ending.value(), "1");
    assert_eq!(ending.secure(), Some(true));
    assert_eq!(ending.domain(), None);
    assert!(
        !cookies
            .iter()
            .any(|c| c.name() == "__Host-macro_session_epoch")
    );
}

#[test]
fn refresh_updates_credentials_without_changing_the_browser_epoch() {
    let mut response = StatusCode::OK.into_response();
    let tokens = UserTokensResponse {
        access_token: "synthetic-access".into(),
        refresh_token: "synthetic-refresh".into(),
    };
    auth_cookies(
        &mut response,
        &tokens,
        Utc::now() + chrono::Duration::days(1),
    )
    .expect("refresh cookies");
    let cookies = cookies(&response);
    assert!(
        !cookies
            .iter()
            .any(|c| c.name().starts_with("__Host-macro_session_"))
    );
    assert!(
        cookies
            .iter()
            .any(|c| c.name() == ACCESS_COOKIE && c.http_only() == Some(true))
    );
}

#[test]
fn limited_login_returns_retry_after_without_setting_transaction_cookies() {
    let response = admission_failure(AdmissionError::Limited {
        retry_after_seconds: 17,
    });
    assert_eq!(response.status(), StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(
        response
            .headers()
            .get(header::RETRY_AFTER)
            .expect("retry header"),
        "17"
    );
    assert_eq!(
        response
            .headers()
            .get(header::CACHE_CONTROL)
            .expect("cache header"),
        "no-store"
    );
    assert_eq!(
        response
            .headers()
            .get_all(header::SET_COOKIE)
            .iter()
            .count(),
        0
    );
}

#[test]
fn unavailable_budget_fails_closed_without_claiming_a_rate_reset() {
    let response = admission_failure(AdmissionError::Unavailable);
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert!(response.headers().get(header::RETRY_AFTER).is_none());
}

#[test]
fn concurrent_login_capacity_returns_service_unavailable_with_a_short_retry() {
    let response = admission_failure(AdmissionError::Busy);
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(
        response
            .headers()
            .get(header::RETRY_AFTER)
            .expect("retry header"),
        "1"
    );
    assert_eq!(
        response
            .headers()
            .get(header::CACHE_CONTROL)
            .expect("cache header"),
        "no-store"
    );
    assert_eq!(
        response
            .headers()
            .get_all(header::SET_COOKIE)
            .iter()
            .count(),
        0
    );
}

#[tokio::test]
async fn storage_capacity_and_failures_keep_generic_responses_and_never_set_cookies() {
    for (error, status, retry) in [
        (
            anyhow::Error::new(LoginTransactionError::Capacity {
                retry_after_seconds: 43,
            }),
            StatusCode::TOO_MANY_REQUESTS,
            Some("43"),
        ),
        (
            anyhow::anyhow!("synthetic database detail")
                .context(LoginTransactionError::Unavailable),
            StatusCode::INTERNAL_SERVER_ERROR,
            None,
        ),
        (
            anyhow::anyhow!("synthetic validation detail"),
            StatusCode::BAD_REQUEST,
            None,
        ),
    ] {
        let response = login_failure(error);
        assert_eq!(response.status(), status);
        assert_eq!(
            response
                .headers()
                .get(header::RETRY_AFTER)
                .map(|h| h.to_str().expect("retry header")),
            retry
        );
        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
        assert_eq!(response.headers()[header::REFERRER_POLICY], "no-referrer");
        assert!(response.headers().get(header::SET_COOKIE).is_none());
        let body = axum::body::to_bytes(response.into_body(), 1024)
            .await
            .expect("body");
        assert_eq!(&body[..], br#"{"error":"authentication failed"}"#);
    }
}

#[tokio::test]
async fn forged_forwarded_headers_cannot_bypass_the_shared_budget_or_reach_storage() {
    use std::future::IntoFuture;
    let (provider, oidc) = crate::oidc::test::provider().await;
    let config = crate::oidc::test::configuration();
    // No database server exists at this lazy pool: the 121st request must be
    // rejected before persistence even though it is otherwise a valid login.
    let store = PgStore::new(
        sqlx::postgres::PgPoolOptions::new()
            .connect_lazy("postgres://unused@127.0.0.1:1/unused")
            .expect("lazy pool"),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0")
        .await
        .expect("listener");
    let address = listener.local_addr().expect("address");
    let (stop, stopped) = tokio::sync::oneshot::channel::<()>();
    let server = axum::serve(listener, router(config, store, oidc)).with_graceful_shutdown(async {
        let _ = stopped.await;
    });
    let requests = async move {
        let client = openidconnect::reqwest::Client::new();
        // Invalid mobile starts consume admission without authorizing or writing
        // state; the test exercises the real route, parser, and budget together.
        for n in 1..=121 {
            let mobile = if n <= 120 { "?is_mobile=true" } else { "" };
            let response = client
                .get(format!("http://{address}/login/sso{mobile}"))
                .header("x-forwarded-for", format!("198.51.100.{n}"))
                .header("x-real-ip", format!("203.0.113.{n}"))
                .header("forwarded", format!("for=198.51.100.{n};proto=https"))
                .send()
                .await
                .expect("response");
            assert_eq!(
                response.status(),
                if n <= 120 {
                    StatusCode::BAD_REQUEST
                } else {
                    StatusCode::TOO_MANY_REQUESTS
                }
            );
            assert!(response.headers().get(header::SET_COOKIE).is_none());
            assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
            if n == 121 {
                let retry: u64 = response.headers()[header::RETRY_AFTER]
                    .to_str()
                    .expect("retry")
                    .parse()
                    .expect("seconds");
                assert!((1..=60).contains(&retry));
            }
            assert_eq!(
                response.text().await.expect("body"),
                r#"{"error":"authentication failed"}"#
            );
        }
        stop.send(()).expect("stop server");
    };
    let (result, ()) = tokio::join!(server.into_future(), requests);
    result.expect("server");
    // Only startup discovery/JWKS were requested; no authorization/token HTTP.
    assert_eq!(
        provider.received_requests().await.expect("requests").len(),
        2
    );
}

#[test]
fn temporary_refresh_failure_does_not_clear_or_issue_credentials() {
    let response = refresh_failure(crate::model::RefreshUnavailable.into());
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    assert!(!response.headers().contains_key(header::SET_COOKIE));
    assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
    let response = refresh_failure(anyhow::anyhow!("inactive identity"));
    assert_eq!(response.status(), StatusCode::UNAUTHORIZED);
    assert!(response.headers().contains_key(header::SET_COOKIE));
}
