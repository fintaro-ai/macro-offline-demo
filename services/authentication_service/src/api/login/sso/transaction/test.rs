use super::*;

#[test]
fn browser_binding_cookie_is_host_only_and_survives_an_oidc_redirect() {
    let cookie = sso_cookie(random_token());

    assert!(cookie.name().starts_with("__Host-"));
    assert_eq!(cookie.domain(), None);
    assert_eq!(cookie.path(), Some("/"));
    assert_eq!(cookie.secure(), Some(true));
    assert_eq!(cookie.http_only(), Some(true));
    assert_eq!(cookie.same_site(), Some(SameSite::Lax));
    assert_eq!(cookie.max_age(), Some(time::Duration::minutes(10)));
}

#[test]
fn pkce_matches_rfc_7636_vector() {
    let transaction = SsoTransaction {
        state: SsoState::default(),
        verifier: "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk".into(),
        nonce: random_token(),
    };
    assert_eq!(
        transaction.challenge(),
        "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"
    );
}

#[test]
fn state_is_bound_to_the_initiating_browser() {
    let state = random_token();
    let browser = random_token();
    assert!(cache_key(&state, &browser).is_some());
    assert_ne!(
        cache_key(&state, &browser),
        cache_key(&state, &random_token())
    );
    assert_ne!(
        cache_key(&state, &browser),
        cache_key(&random_token(), &browser)
    );
    assert!(cache_key("", &browser).is_none());
    assert!(cache_key(&state, "").is_none());
    assert!(cache_key("{\"is_mobile\":true}", &browser).is_none());
    assert!(cache_key(&"x".repeat(10000), &browser).is_none());
}
