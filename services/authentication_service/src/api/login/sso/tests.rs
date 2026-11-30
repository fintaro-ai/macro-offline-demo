use axum::{
    body::Body,
    extract::{FromRequest, Request},
};
use cool_asserts::assert_matches;

use super::*;

#[test]
fn sso_starts_on_the_configured_callback_origin() {
    const QUERY: &str = "idp_name=google&is_mobile=true&original_url=macro%3A%2F%2Flogin%3Fredirect%3D%252Fapp&is_agent=true&referral_code=example";

    for (callback, start) in [
        (
            "https://auth.example.test/oauth/redirect",
            "https://auth.example.test/login/sso/start",
        ),
        (
            "https://gateway.example.test/auth/oauth/redirect",
            "https://gateway.example.test/auth/login/sso/start",
        ),
        (
            "https://localhost:8090/auth/oauth/redirect",
            "https://localhost:8090/auth/login/sso/start",
        ),
    ] {
        let response = redirect_to_callback_origin(callback, Some(QUERY)).unwrap();
        assert_eq!(response.status(), StatusCode::TEMPORARY_REDIRECT);
        assert_eq!(
            response.headers()[header::LOCATION],
            format!("{start}?{QUERY}")
        );
        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
        assert!(!response.headers().contains_key(header::SET_COOKIE));
    }
}

#[test]
fn microsoft_sign_in_asks_for_the_account_picker() {
    assert_eq!(sign_in_prompt("microsoft"), Some("select_account"));
    assert_eq!(sign_in_prompt("google"), None);
    assert_eq!(sign_in_prompt("google_gmail"), None);
    assert_eq!(sign_in_prompt("github"), None);
}

#[test]
fn redacted_url_strips_credentials_query_and_fragment_but_keeps_path() {
    let url =
        Url::parse("https://alice:secret@evil.example.com/app/login?token=abc123#access_token=xyz")
            .expect("test URL should parse");
    let redacted = redact_original_url_for_logging(&url);
    assert_eq!(redacted.as_str(), "https://evil.example.com/app/login");
}

#[test]
fn redacted_url_handles_cannot_be_a_base_urls() {
    let url = Url::parse("mailto:alice@example.com?subject=hi").expect("test URL should parse");
    let redacted = redact_original_url_for_logging(&url);
    assert_eq!(redacted.as_str(), "mailto:alice@example.com");
}

#[tokio::test]
async fn it_works_with_no_params() {
    let request = Request::builder()
        .uri("https://example.com")
        .body(Body::from(()))
        .unwrap();

    let extracted = Query::<LoginQueryParams>::from_request(request, &())
        .await
        .expect("it should extract");

    assert_matches!(
        extracted,
        Query(LoginQueryParams {
            idp_name: None,
            idp_id: None,
            login_hint: None,
            original_url: None,
            is_mobile: false,
            referral_code: None,
            is_agent: false,
            fbp: None,
            fbc: None,
        })
    );
}

#[tokio::test]
async fn it_works_with_mobile() {
    let request = Request::builder()
        .uri("https://example.com?is_mobile=true")
        .body(Body::from(()))
        .unwrap();

    let extracted = Query::<LoginQueryParams>::from_request(request, &())
        .await
        .expect("it should extract");

    assert_matches!(
        extracted,
        Query(LoginQueryParams {
            idp_name: None,
            idp_id: None,
            login_hint: None,
            original_url: None,
            is_mobile: true,
            referral_code: None,
            is_agent: false,
            fbp: None,
            fbc: None,
        })
    );
}

#[tokio::test]
async fn it_works_with_mobile_false() {
    let request = Request::builder()
        .uri("https://example.com?is_mobile=false")
        .body(Body::from(()))
        .unwrap();

    let extracted = Query::<LoginQueryParams>::from_request(request, &())
        .await
        .expect("it should extract");

    assert_matches!(
        extracted,
        Query(LoginQueryParams {
            idp_name: None,
            idp_id: None,
            login_hint: None,
            original_url: None,
            is_mobile: false,

            referral_code: None,
            is_agent: false,
            fbp: None,
            fbc: None,
        })
    );
}

#[tokio::test]
async fn it_fails_with_mobile_garbage() {
    let request = Request::builder()
        .uri("https://example.com?is_mobile=garbage")
        .body(Body::from(()))
        .unwrap();
    let _rejection = Query::<LoginQueryParams>::from_request(request, &())
        .await
        .unwrap_err();
}

#[tokio::test]
async fn it_works_with_everything() {
    let request = Request::builder().uri("https://example.com?is_mobile=true&idp_name=testing&referral_code=code&idp_id=something&login_hint=myhint&original_url=https%3A%2F%2Fexample.com").body(Body::from(())).unwrap();

    let extracted = Query::<LoginQueryParams>::from_request(request, &())
        .await
        .expect("it should extract");

    assert_matches!(extracted, Query(LoginQueryParams {
       idp_name: Some(idp_name),
       idp_id: Some(idp_id),
       login_hint: Some(login_hint),
       original_url: Some(original_url),
       is_mobile: true,
        referral_code: Some(code),
       is_agent: false, fbp: None, fbc: None
    }) => {
        assert_eq!(idp_name, "testing");
        assert_eq!(idp_id, "something");
        assert_eq!(login_hint, "myhint");
        assert_eq!(original_url.0.as_str(), "https://example.com/");
        assert_eq!(code, "code");
    });
}

#[tokio::test]
async fn it_works_with_macro_scheme() {
    let request = Request::builder().uri("https://example.com/login/sso?original_url=macro%3A%2F%2Flogin&idp_name=google&is_mobile=true").body(Body::from(())).unwrap();

    let extracted = Query::<LoginQueryParams>::from_request(request, &())
        .await
        .expect("it should extract");

    assert_matches!(extracted, Query(LoginQueryParams {
       idp_name: Some(idp_name),
       idp_id: None,
       login_hint: None,
       original_url: Some(original_url),
       is_mobile: true,
       referral_code: _,
       is_agent: false, fbp: None, fbc: None
    }) => {
        assert_eq!(idp_name, "google");
        assert_eq!(original_url.0.as_str(), "macro://login");
    });
}

#[tokio::test]
async fn it_works_with_double_encoded_scheme() {
    let request = Request::builder().uri("https://example.com/login/sso?original_url=https%253A%252F%252Fexample.com&idp_name=google&is_mobile=true").body(Body::from(())).unwrap();

    let extracted = Query::<LoginQueryParams>::from_request(request, &())
        .await
        .expect("it should extract");

    assert_matches!(extracted, Query(LoginQueryParams {
       idp_name: Some(idp_name),
       idp_id: None,
       login_hint: None,
       original_url: Some(original_url),
       is_mobile: true,
       referral_code: _,
       is_agent: false, fbp: None, fbc: None
    }) => {
        assert_eq!(idp_name, "google");
        assert_eq!(original_url.0.as_str(), "https://example.com/");
    });
}

#[test]
fn it_should_read_the_agent_signup_flag() {
    let query: Query<LoginQueryParams> = Query::try_from_uri(
        &"http://test/login/sso?idp_name=Google&is_agent=true"
            .parse()
            .unwrap(),
    )
    .unwrap();

    assert!(query.is_agent);
}

#[test]
fn it_reads_meta_click_ids() {
    let query: Query<LoginQueryParams> = Query::try_from_uri(
        &"http://test/login/sso?idp_name=Google&fbp=fb.1.2.3&fbc=fb.1.4.Ab"
            .parse()
            .unwrap(),
    )
    .unwrap();

    assert_eq!(query.fbp.as_deref(), Some("fb.1.2.3"));
    assert_eq!(query.fbc.as_deref(), Some("fb.1.4.Ab"));
}
