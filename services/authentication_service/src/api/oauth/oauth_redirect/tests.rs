use axum::{extract::FromRequestParts, http::Request};
use cool_asserts::assert_matches;

use super::*;

#[tokio::test]
async fn it_should_deserialize_query_params() {
    let opaque_state = crate::api::login::sso::transaction::random_token();

    let mut url: Url = "https://test.com".parse().unwrap();
    url.query_pairs_mut()
        .append_pair("code", "test123")
        .append_pair("state", &opaque_state);

    let (mut parts, ()) = Request::builder()
        .uri(url.as_str())
        .body(())
        .unwrap()
        .into_parts();

    let extract::Query(data) = extract::Query::<OAuthCbParams>::from_request_parts(&mut parts, &())
        .await
        .unwrap();

    assert_eq!(data.code.as_deref(), Some("test123"));
    assert_eq!(data.state.as_deref(), Some(opaque_state.as_str()));
}

#[tokio::test]
async fn it_should_deserialize_error_redirect_without_code() {
    let mut url: Url = "https://test.com".parse().unwrap();
    url.query_pairs_mut()
        .append_pair("error", "invalid_request")
        .append_pair("error_reason", "invalid_origin")
        .append_pair(
            "error_description",
            "Invalid origin uri https://accounts.google.com",
        );

    let (mut parts, ()) = Request::builder()
        .uri(url.as_str())
        .body(())
        .unwrap()
        .into_parts();

    let extract::Query(data) = extract::Query::<OAuthCbParams>::from_request_parts(&mut parts, &())
        .await
        .unwrap();

    assert!(data.code.is_none());
    assert!(data.state.is_none());
    assert_eq!(data.error.as_deref(), Some("invalid_request"));
    assert_eq!(
        data.error_description.as_deref(),
        Some("Invalid origin uri https://accounts.google.com")
    );
}

#[test]
fn callback_requires_both_state_and_browser_cookie() {
    use crate::api::login::sso::transaction::{random_token, sso_cookie};

    let state = random_token();
    let browser = random_token();
    let cookies = Cookies::default();
    assert!(browser_transaction_key(Some(&state), &cookies).is_none());

    cookies.add(sso_cookie(browser.clone()));
    assert!(browser_transaction_key(None, &cookies).is_none());
    assert!(browser_transaction_key(Some("obsolete state"), &cookies).is_none());
    assert_eq!(
        browser_transaction_key(Some(&state), &cookies),
        cache_key(&state, &browser)
    );

    cookies.add(sso_cookie(random_token()));
    assert_ne!(
        browser_transaction_key(Some(&state), &cookies),
        cache_key(&state, &browser)
    );
}

#[derive(Debug, Default)]
struct DummyCb {
    called: usize,
    err: Option<InnerErr>,
}

impl DummyCb {
    async fn cb(&mut self, _code: &SessionCode) -> Result<(), InnerErr> {
        self.called += 1;

        match self.err.take() {
            Some(err) => Err(err),
            None => Ok(()),
        }
    }
}

#[tokio::test]
async fn no_state_is_default_url() {
    let mut dummy = DummyCb::default();
    let res = get_redirect_url(&OriginalUrlPolicy::default(), &None, async |x| {
        dummy.cb(x).await
    })
    .await;
    assert_eq!(dummy.called, 0);
    assert_eq!(res.unwrap(), default_redirect_url());
}

#[tokio::test]
async fn it_writes_session_code_to_db() {
    let policy =
        OriginalUrlPolicy::new(None, Some(r#"["https://workspace.example"]"#), None).unwrap();
    let mut dummy = DummyCb::default();
    let res = get_redirect_url(
        &policy,
        &Some(SsoState {
            original_url: Some("https://workspace.example".parse().unwrap()),
            is_mobile: true,
            referral_code: None,
            is_agent: false,
        }),
        async |x| dummy.cb(x).await,
    )
    .await
    .unwrap();
    assert_eq!(dummy.called, 1);
    assert_eq!(res.domain(), Some("workspace.example"));
    assert_eq!(res.scheme(), "https");
    let query = res.query_pairs();
    let p = query.collect::<Vec<_>>();
    assert!(
        p.iter()
            .find(|e| e.0 == "token" && !e.1.is_empty())
            .is_some()
    );
}

#[tokio::test]
async fn it_rejects_disallowed_original_url_without_side_effects() {
    for value in [
        "https://evil.example.com/phish",
        "https://macro.com/x",
        "macro://login",
    ] {
        let mut dummy = DummyCb::default();
        let res = get_redirect_url(
            &OriginalUrlPolicy::default(),
            &Some(SsoState {
                original_url: Some(value.parse().unwrap()),
                is_mobile: true,
                referral_code: None,
                is_agent: false,
            }),
            async |x| dummy.cb(x).await,
        )
        .await;
        assert_eq!(dummy.called, 0, "must not mint a session code for {value}");
        assert_matches!(res, Err(InnerErr::DisallowedOriginalUrl));
    }
}

#[tokio::test]
async fn it_allows_macro_scheme_original_url() {
    let policy = OriginalUrlPolicy::new(None, None, Some(r#"["macro"]"#)).unwrap();
    let mut dummy = DummyCb::default();
    let res = get_redirect_url(
        &policy,
        &Some(SsoState {
            original_url: Some("macro://login".parse().unwrap()),
            is_mobile: true,
            referral_code: None,
            is_agent: false,
        }),
        async |x| dummy.cb(x).await,
    )
    .await
    .unwrap();
    assert_eq!(dummy.called, 1);
    assert_eq!(res.scheme(), "macro");
    assert_eq!(res.host_str(), Some("login"));
    assert!(
        res.query_pairs()
            .any(|(key, value)| key == "token" && !value.is_empty())
    );
}

#[tokio::test]
async fn it_rejects_an_unconfigured_default_for_session_code_handoff() {
    let mut dummy = DummyCb::default();
    let res = get_redirect_url(
        &OriginalUrlPolicy::default(),
        &Some(SsoState {
            original_url: None,
            is_mobile: true,
            referral_code: None,
            is_agent: false,
        }),
        async |x| dummy.cb(x).await,
    )
    .await;
    assert_eq!(dummy.called, 0);
    assert_matches!(res, Err(InnerErr::DisallowedOriginalUrl));
}

#[tokio::test]
async fn web_sso_preserves_destination_without_minting_a_session_code() {
    let policy = OriginalUrlPolicy::new(None, Some(r#"["https://macro.com"]"#), None).unwrap();
    let mut dummy = DummyCb::default();
    let state = sso_state(Some("https://macro.com/app/login?redirect=%2Fapp%2Fhome"));
    let destination = get_redirect_url(&policy, &Some(state), async |x| dummy.cb(x).await)
        .await
        .unwrap();

    assert_eq!(dummy.called, 0);
    assert_eq!(
        destination.as_str(),
        "https://macro.com/app/login?redirect=%2Fapp%2Fhome"
    );
}

#[tokio::test]
async fn native_sso_returns_a_session_code_to_the_app() {
    let policy = OriginalUrlPolicy::new(None, None, Some(r#"["macro"]"#)).unwrap();
    let mut dummy = DummyCb::default();
    let state = SsoState {
        is_mobile: true,
        ..sso_state(Some("macro://login?redirect=%2Fapp%2Fhome"))
    };
    let destination = get_redirect_url(&policy, &Some(state), async |x| dummy.cb(x).await)
        .await
        .unwrap();

    assert_eq!(dummy.called, 1);
    assert_eq!(destination.scheme(), "macro");
    assert_eq!(destination.host_str(), Some("login"));
    let mut query = destination.query_pairs();
    assert!(query.any(|(name, value)| name == "token" && !value.is_empty()));
    assert!(
        destination
            .query_pairs()
            .any(|(name, value)| name == "redirect" && value == "/app/home")
    );
}

#[tokio::test]
async fn update_url_replaces_existing_token_and_preserves_other_params() {
    let url: Url = "https://example.com?token=old_token&other=param"
        .parse()
        .unwrap();
    let code = SessionCode("new_code".to_string());
    let mut dummy = DummyCb::default();

    let result = update_url_with_session_code(url, Some(&code), async |x| dummy.cb(x).await)
        .await
        .unwrap();

    let pairs: Vec<(String, String)> = result
        .query_pairs()
        .map(|(k, v)| (k.into_owned(), v.into_owned()))
        .collect();

    let token_pairs: Vec<_> = pairs.iter().filter(|(k, _)| k == "token").collect();
    assert_eq!(token_pairs.len(), 1, "should have exactly one token param");
    assert_eq!(token_pairs[0].1, "new_code");
    assert!(pairs.iter().any(|(k, v)| k == "other" && v == "param"));
    assert_eq!(dummy.called, 1);
}

#[test]
fn html_redirect_works() {
    let res = html_redirect_inner(&"https://example.com".parse().unwrap()).into_string();
    dbg!(&res);
    assert!(res.contains(r#"<meta http-equiv="refresh" content="0;url=https://example.com/">"#));
}

#[tokio::test(flavor = "current_thread")]
async fn redirect_telemetry_carries_no_session_code() {
    let policy =
        OriginalUrlPolicy::new(None, Some(r#"["https://workspace.example"]"#), None).unwrap();
    let state = Some(SsoState {
        // A code left over from an earlier attempt rides in on the state.
        original_url: Some(
            "https://workspace.example/app/login?token=stale-code"
                .parse()
                .unwrap(),
        ),
        is_mobile: true,
        referral_code: None,
        is_agent: false,
    });
    let (traces, _guard) = crate::api::trace_capture::capture_traces();
    let mut dummy = DummyCb::default();
    get_redirect_url(&policy, &state, async |x| dummy.cb(x).await)
        .await
        .unwrap();
    traces.rearm();
    let url = get_redirect_url(&policy, &state, async |x| dummy.cb(x).await)
        .await
        .unwrap();
    let code = url
        .query_pairs()
        .find(|(k, _)| k == "token")
        .map(|(_, v)| v.into_owned())
        .unwrap();

    let text = traces.text();
    assert!(
        text.contains("get_redirect_url"),
        "spans were captured: {text}"
    );
    assert!(
        !text.contains(&code),
        "session code reached telemetry: {text}"
    );
    assert!(
        !text.contains("stale-code"),
        "stale code reached telemetry: {text}"
    );
}

fn sso_state(original_url: Option<&str>) -> SsoState {
    SsoState {
        original_url: original_url.map(|url| url.parse().unwrap()),
        is_mobile: false,
        referral_code: None,
        is_agent: false,
    }
}

#[test]
fn sign_in_failure_returns_to_the_starting_page_with_the_reason() {
    let policy =
        OriginalUrlPolicy::new(None, Some(r#"["https://workspace.example"]"#), None).unwrap();
    let state = sso_state(Some(
        "https://workspace.example/app/signup?referral_code=abc",
    ));
    let url =
        sign_in_failure_url(&policy, Some(&state), ConsentFailure::AdminConsentRequired).unwrap();
    assert_eq!(
        url.as_str(),
        "https://workspace.example/app/signup?referral_code=abc&sso_error=admin_consent_required"
    );
}

#[test]
fn sign_in_failure_replaces_an_earlier_reason() {
    let policy =
        OriginalUrlPolicy::new(None, Some(r#"["https://workspace.example"]"#), None).unwrap();
    let state = sso_state(Some(
        "https://workspace.example/app/signup?sso_error=failed",
    ));
    let url = sign_in_failure_url(&policy, Some(&state), ConsentFailure::Cancelled).unwrap();
    assert_eq!(
        url.as_str(),
        "https://workspace.example/app/signup?sso_error=cancelled"
    );
}

#[test]
fn sign_in_failure_needs_an_allowed_page_to_return_to() {
    assert!(
        sign_in_failure_url(&OriginalUrlPolicy::default(), None, ConsentFailure::Failed).is_none()
    );
    assert!(
        sign_in_failure_url(
            &OriginalUrlPolicy::default(),
            Some(&sso_state(None)),
            ConsentFailure::Failed
        )
        .is_none()
    );
    let forged = sso_state(Some("https://evil.example.com/phish"));
    assert!(
        sign_in_failure_url(
            &OriginalUrlPolicy::default(),
            Some(&forged),
            ConsentFailure::Failed
        )
        .is_none()
    );
}
