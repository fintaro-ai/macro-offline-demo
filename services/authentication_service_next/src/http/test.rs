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
