use super::*;
use wiremock::{
    Mock, MockServer, ResponseTemplate,
    matchers::{body_json, header, method, path},
};

fn machine_key() -> MachineKey {
    use rsa::pkcs1::EncodeRsaPrivateKey;
    static KEY: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    let key = KEY.get_or_init(|| {
        rsa::RsaPrivateKey::new(&mut rsa::rand_core::OsRng, 2048)
            .expect("test RSA key")
            .to_pkcs1_pem(rsa::pkcs1::LineEnding::LF)
            .expect("PEM")
            .to_string()
    });
    MachineKey {
        user_id: "test-reader".into(),
        key_id: "test-key".into(),
        key: key.clone().into(),
        expiration_date: Utc::now() + chrono::Duration::hours(1),
        issuer: ISSUER.into(),
        org_id: "test-org".into(),
        project_id: "test-project".into(),
        role: "PROJECT_OWNER_VIEWER".into(),
    }
}
fn identity() -> SessionSubject {
    SessionSubject {
        issuer: ISSUER.into(),
        subject: "opaque-subject".into(),
    }
}
fn active_user() -> Value {
    json!({"user":{"id":"opaque-subject","state":"USER_STATE_ACTIVE","details":{"resourceOwner":"test-org"}}})
}
fn active_grant() -> Value {
    json!({"details":{"totalResult":"1"},"result":[{"userId":"opaque-subject","projectId":"test-project","orgId":"test-org","state":"USER_GRANT_STATE_ACTIVE","roleKeys":["macro-user"]}]})
}
async fn reader(server: &MockServer) -> Reader {
    let reader = Reader::new(
        &crate::oidc::test::configuration(),
        machine_key(),
        server.uri().parse().expect("test URL"),
    )
    .expect("reader");
    Mock::given(method("POST"))
        .and(path("/oauth/v2/token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(
            json!({"access_token":"test-api-token","token_type":"Bearer","expires_in":120}),
        ))
        .expect(1)
        .mount(server)
        .await;
    Mock::given(method("GET"))
        .and(path("/management/v1/projects/test-project"))
        .and(header("x-zitadel-orgid", "test-org"))
        .and(header("Authorization", "Bearer test-api-token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "project":{"id":"test-project","state":"PROJECT_STATE_ACTIVE","details":{"resourceOwner":"test-org"}}
        })))
        .with_priority(10)
        .mount(server)
        .await;
    reader
}
async fn serve_user(server: &MockServer, status: u16, body: Value) {
    Mock::given(method("GET"))
        .and(path("/management/v1/users/opaque-subject"))
        .and(header("x-zitadel-orgid", "test-org"))
        .and(header("Authorization", "Bearer test-api-token"))
        .respond_with(ResponseTemplate::new(status).set_body_json(body))
        .mount(server)
        .await;
}
async fn serve_grants(server: &MockServer, status: u16, body: Value) {
    Mock::given(method("POST")).and(path("/management/v1/users/grants/_search"))
        .and(header("x-zitadel-orgid", "test-org")).and(header("Authorization", "Bearer test-api-token"))
        .and(body_json(json!({"query":{"limit":"100"},"queries":[{"userIdQuery":{"userId":"opaque-subject"}},{"projectIdQuery":{"projectId":"test-project"}}]})))
        .respond_with(ResponseTemplate::new(status).set_body_json(body)).mount(server).await;
}

#[tokio::test]
async fn live_user_and_exact_project_role_are_required_and_reader_token_is_reused() {
    let server = MockServer::start().await;
    let reader = reader(&server).await;
    serve_user(&server, 200, active_user()).await;
    serve_grants(&server, 200, active_grant()).await;
    assert_eq!(
        reader.check(&identity()).await.expect("active"),
        LifecycleStatus::Active
    );
    assert_eq!(
        reader.check(&identity()).await.expect("active again"),
        LifecycleStatus::Active
    );
    let requests = server.received_requests().await.expect("requests");
    let token_request = requests
        .iter()
        .find(|r| r.url.path() == "/oauth/v2/token")
        .expect("token request");
    let form: std::collections::HashMap<_, _> = url::form_urlencoded::parse(&token_request.body)
        .into_owned()
        .collect();
    assert_eq!(
        form["scope"],
        "openid urn:zitadel:iam:org:project:id:zitadel:aud"
    );
    let assertion = &form["assertion"];
    let header = jsonwebtoken::decode_header(assertion).expect("header");
    assert_eq!(header.alg, jsonwebtoken::Algorithm::RS256);
    assert_eq!(header.kid.as_deref(), Some("test-key"));
    use rsa::pkcs1::DecodeRsaPrivateKey;
    use rsa::pkcs8::EncodePublicKey;
    let key = rsa::RsaPrivateKey::from_pkcs1_pem(machine_key().key.expose()).expect("private key");
    let public = key
        .to_public_key()
        .to_public_key_pem(rsa::pkcs8::LineEnding::LF)
        .expect("public key");
    let mut validation = jsonwebtoken::Validation::new(jsonwebtoken::Algorithm::RS256);
    validation.set_audience(&[ISSUER]);
    validation.set_issuer(&["test-reader"]);
    let claims = jsonwebtoken::decode::<Value>(
        assertion,
        &jsonwebtoken::DecodingKey::from_rsa_pem(public.as_bytes()).expect("public key"),
        &validation,
    )
    .expect("signed assertion")
    .claims;
    assert_eq!(claims["sub"], "test-reader");
    assert_eq!(
        claims["exp"].as_i64().expect("exp") - claims["iat"].as_i64().expect("iat"),
        90
    );
}

#[tokio::test]
async fn explicit_user_and_grant_denials_are_distinct_from_provider_or_schema_failure() {
    for scenario in [
        "inactive",
        "locked",
        "deleted",
        "missing",
        "missing-role",
        "inactive-grant",
        "no-grant",
        "403",
        "429",
        "503",
        "bad-user",
        "wrong-user",
        "wrong-org",
        "unknown-state",
        "wrong-project",
        "wrong-grant-org",
        "truncated",
        "unknown-grant-state",
    ] {
        let server = MockServer::start().await;
        let reader = reader(&server).await;
        let mut user = active_user();
        let mut grants = active_grant();
        let mut status = 200;
        match scenario {
            "inactive" => user["user"]["state"] = json!("USER_STATE_INACTIVE"),
            "locked" => user["user"]["state"] = json!("USER_STATE_LOCKED"),
            "deleted" => user["user"]["state"] = json!("USER_STATE_DELETED"),
            "missing" => {
                status = 404;
                user = json!({"code":5});
            }
            "missing-role" => grants["result"][0]["roleKeys"] = json!(["another-role"]),
            "inactive-grant" => grants["result"][0]["state"] = json!("USER_GRANT_STATE_INACTIVE"),
            "no-grant" => grants = json!({"details":{"totalResult":"0"}}),
            "403" => status = 403,
            "429" => status = 429,
            "503" => status = 503,
            "bad-user" => user = json!({}),
            "wrong-user" => user["user"]["id"] = json!("other-subject"),
            "wrong-org" => user["user"]["details"]["resourceOwner"] = json!("other-org"),
            "unknown-state" => user["user"]["state"] = json!("USER_STATE_UNSPECIFIED"),
            "wrong-project" => grants["result"][0]["projectId"] = json!("other-project"),
            "wrong-grant-org" => grants["result"][0]["orgId"] = json!("other-org"),
            "truncated" => grants["details"]["totalResult"] = json!("101"),
            "unknown-grant-state" => {
                grants["result"][0]["state"] = json!("USER_GRANT_STATE_UNSPECIFIED")
            }
            _ => unreachable!(),
        }
        serve_user(&server, status, user).await;
        serve_grants(&server, 200, grants).await;
        let result = reader.check(&identity()).await;
        if matches!(
            scenario,
            "inactive"
                | "locked"
                | "deleted"
                | "missing"
                | "missing-role"
                | "inactive-grant"
                | "no-grant"
        ) {
            assert_eq!(
                result.expect(scenario),
                LifecycleStatus::Denied,
                "{scenario}"
            );
        } else {
            assert!(result.is_err(), "{scenario} must be transient");
        }
    }
}

#[test]
fn invalid_or_expired_reader_scope_is_rejected_before_runtime() {
    for scenario in ["issuer", "org", "project", "role", "expired", "bad-key"] {
        let mut key = machine_key();
        match scenario {
            "issuer" => key.issuer = "https://other.invalid".into(),
            "org" => key.org_id = "other-org".into(),
            "project" => key.project_id = "other-project".into(),
            "role" => key.role = "PROJECT_OWNER".into(),
            "expired" => key.expiration_date = Utc::now() - chrono::Duration::seconds(1),
            "bad-key" => key.key = "invalid".into(),
            _ => unreachable!(),
        }
        assert!(
            Reader::new(
                &crate::oidc::test::configuration(),
                key,
                ISSUER.parse().expect("URL")
            )
            .is_err(),
            "{scenario}"
        );
    }
}

#[tokio::test]
async fn issuer_mismatch_and_oversize_response_cannot_authorize() {
    let server = MockServer::start().await;
    let reader = reader(&server).await;
    let mut wrong = identity();
    wrong.issuer = "https://other.invalid".into();
    assert!(reader.check(&wrong).await.is_err());
    Mock::given(method("GET"))
        .and(path("/management/v1/users/opaque-subject"))
        .respond_with(ResponseTemplate::new(200).set_body_bytes(vec![b'x'; 65537]))
        .mount(&server)
        .await;
    assert!(reader.check(&identity()).await.is_err());
}

#[tokio::test]
async fn redirects_never_forward_reader_credentials() {
    let source = MockServer::start().await;
    let destination = MockServer::start().await;
    let reader = reader(&source).await;
    Mock::given(method("GET"))
        .and(path("/management/v1/users/opaque-subject"))
        .respond_with(
            ResponseTemplate::new(302)
                .insert_header("Location", format!("{}/capture", destination.uri())),
        )
        .mount(&source)
        .await;
    assert!(reader.check(&identity()).await.is_err());
    assert!(
        destination
            .received_requests()
            .await
            .expect("destination requests")
            .is_empty()
    );
}

#[tokio::test]
async fn invalid_token_response_is_temporary_and_not_cached() {
    for body in [
        json!({"access_token":"test","token_type":"Bearer","expires_in":0}),
        json!({"access_token":"test","token_type":"Bearer","expires_in":"120"}),
        json!({"access_token":"test","token_type":"Basic","expires_in":120}),
        json!({"access_token":"","token_type":"Bearer","expires_in":120}),
    ] {
        let server = MockServer::start().await;
        let reader = Reader::new(
            &crate::oidc::test::configuration(),
            machine_key(),
            server.uri().parse().expect("URL"),
        )
        .expect("reader");
        Mock::given(method("POST"))
            .and(path("/oauth/v2/token"))
            .respond_with(ResponseTemplate::new(200).set_body_json(body))
            .expect(2)
            .mount(&server)
            .await;
        assert!(reader.check(&identity()).await.is_err());
        assert!(reader.check(&identity()).await.is_err());
        assert!(reader.token.lock().await.is_none());
    }
}

#[tokio::test]
async fn unauthorized_reader_token_is_reacquired_without_denial() {
    let server = MockServer::start().await;
    let reader = reader(&server).await;
    serve_user(&server, 401, json!({"code":16})).await;
    assert!(reader.check(&identity()).await.is_err());
    assert!(reader.token.lock().await.is_none());
    server.reset().await;
    Mock::given(method("POST"))
        .and(path("/oauth/v2/token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(
            json!({"access_token":"test-api-token","token_type":"Bearer","expires_in":120}),
        ))
        .expect(1)
        .mount(&server)
        .await;
    serve_user(&server, 200, active_user()).await;
    serve_grants(&server, 200, active_grant()).await;
    Mock::given(method("GET"))
        .and(path("/management/v1/projects/test-project"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "project":{"id":"test-project","state":"PROJECT_STATE_ACTIVE","details":{"resourceOwner":"test-org"}}
        })))
        .mount(&server)
        .await;
    assert_eq!(
        reader.check(&identity()).await.expect("recovered"),
        LifecycleStatus::Active
    );
}

#[tokio::test]
async fn key_expiry_is_rechecked_even_for_a_cached_token() {
    let server = MockServer::start().await;
    let mut reader = Reader::new(
        &crate::oidc::test::configuration(),
        machine_key(),
        server.uri().parse().expect("URL"),
    )
    .expect("reader");
    Arc::get_mut(&mut reader.key)
        .expect("exclusive key")
        .expiration_date = Utc::now() - chrono::Duration::seconds(1);
    *reader.token.lock().await = Some(CachedToken {
        value: "cached-token".into(),
        expires_at: Utc::now().timestamp() + 60,
    });
    assert!(reader.check(&identity()).await.is_err());
    assert!(
        server
            .received_requests()
            .await
            .expect("requests")
            .is_empty()
    );
}

#[tokio::test]
async fn ambiguous_grant_responses_do_not_revoke() {
    for grants in [
        json!({}),
        json!({"details":{"totalResult":"1"}}),
        json!({"details":{"totalResult":"0"},"result":null}),
        json!({"details":{"totalResult":"100"},"result":[]}),
        json!({"details":{"totalResult":1},"result":[]}),
    ] {
        let server = MockServer::start().await;
        let reader = reader(&server).await;
        serve_user(&server, 200, active_user()).await;
        serve_grants(&server, 200, grants).await;
        assert!(reader.check(&identity()).await.is_err());
    }
}

#[tokio::test]
async fn malformed_role_elements_are_temporary_not_revocation() {
    let server = MockServer::start().await;
    let reader = reader(&server).await;
    serve_user(&server, 200, active_user()).await;
    let mut malformed = active_grant();
    malformed["result"][0]["roleKeys"] = json!([null]);
    serve_grants(&server, 200, malformed).await;
    assert!(
        reader.check(&identity()).await.is_err(),
        "malformed role elements must not cause definitive identity revocation"
    );
}

#[tokio::test]
async fn an_active_first_grant_cannot_hide_a_malformed_later_grant() {
    for malformed_roles in [true, false] {
        let server = MockServer::start().await;
        let reader = reader(&server).await;
        serve_user(&server, 200, active_user()).await;
        let mut grants = active_grant();
        let mut later = grants["result"][0].clone();
        if malformed_roles {
            later["roleKeys"] = json!(["macro-user", null]);
        } else {
            later["projectId"] = json!("other-project");
        }
        grants["details"]["totalResult"] = json!("2");
        grants["result"]
            .as_array_mut()
            .expect("grant rows")
            .push(later);
        serve_grants(&server, 200, grants).await;
        assert!(reader.check(&identity()).await.is_err());
    }
}

#[tokio::test]
async fn project_inactivity_revokes_but_unavailable_or_ambiguous_project_does_not() {
    for scenario in [
        "inactive",
        "missing",
        "403",
        "401",
        "429",
        "503",
        "other-404",
        "bad-body",
        "wrong-project",
        "wrong-org",
        "unknown-state",
        "missing-state",
        "oversize",
    ] {
        let server = MockServer::start().await;
        let reader = reader(&server).await;
        serve_user(&server, 200, active_user()).await;
        serve_grants(&server, 200, active_grant()).await;
        let mut body = json!({"project":{"id":"test-project","state":"PROJECT_STATE_ACTIVE","details":{"resourceOwner":"test-org"}}});
        let mut status = 200;
        match scenario {
            "inactive" => body["project"]["state"] = json!("PROJECT_STATE_INACTIVE"),
            "missing" => {
                status = 404;
                body = json!({"code":5});
            }
            "403" => status = 403,
            "401" => status = 401,
            "429" => status = 429,
            "503" => status = 503,
            "other-404" => {
                status = 404;
                body = json!({"code":7});
            }
            "bad-body" => body = json!({}),
            "wrong-project" => body["project"]["id"] = json!("other-project"),
            "wrong-org" => body["project"]["details"]["resourceOwner"] = json!("other-org"),
            "unknown-state" => body["project"]["state"] = json!("PROJECT_STATE_UNSPECIFIED"),
            "missing-state" => {
                body["project"]
                    .as_object_mut()
                    .expect("project")
                    .remove("state");
            }
            "oversize" => {}
            _ => unreachable!(),
        }
        let response = if scenario == "oversize" {
            ResponseTemplate::new(200).set_body_bytes(vec![b'x'; 65537])
        } else {
            ResponseTemplate::new(status).set_body_json(body)
        };
        Mock::given(method("GET"))
            .and(path("/management/v1/projects/test-project"))
            .respond_with(response)
            .mount(&server)
            .await;
        let result = reader.check(&identity()).await;
        if matches!(scenario, "inactive" | "missing") {
            assert_eq!(
                result.expect(scenario),
                LifecycleStatus::Denied,
                "{scenario}"
            );
        } else {
            assert!(result.is_err(), "{scenario} must be temporary");
        }
        if scenario == "401" {
            assert!(reader.token.lock().await.is_none());
        }
    }
}

#[tokio::test]
async fn project_redirect_cannot_forward_reader_credentials() {
    let server = MockServer::start().await;
    let destination = MockServer::start().await;
    let reader = reader(&server).await;
    serve_user(&server, 200, active_user()).await;
    serve_grants(&server, 200, active_grant()).await;
    Mock::given(method("GET"))
        .and(path("/management/v1/projects/test-project"))
        .respond_with(
            ResponseTemplate::new(302)
                .insert_header("Location", format!("{}/capture", destination.uri())),
        )
        .mount(&server)
        .await;
    assert!(reader.check(&identity()).await.is_err());
    assert!(
        destination
            .received_requests()
            .await
            .expect("requests")
            .is_empty()
    );
}

#[tokio::test]
async fn project_state_changes_are_observed_while_the_reader_token_is_cached() {
    let server = MockServer::start().await;
    let reader = reader(&server).await;
    serve_user(&server, 200, active_user()).await;
    serve_grants(&server, 200, active_grant()).await;
    let calls = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let responses = calls.clone();
    Mock::given(method("GET"))
        .and(path("/management/v1/projects/test-project"))
        .respond_with(move |_: &wiremock::Request| {
            let index = responses.fetch_add(1, std::sync::atomic::Ordering::SeqCst);
            if index == 3 {
                return ResponseTemplate::new(404).set_body_json(json!({"code":5}));
            }
            let state = if index == 1 {
                "PROJECT_STATE_INACTIVE"
            } else {
                "PROJECT_STATE_ACTIVE"
            };
            ResponseTemplate::new(200).set_body_json(json!({
                "project":{"id":"test-project","state":state,"details":{"resourceOwner":"test-org"}}
            }))
        })
        .expect(5)
        .mount(&server)
        .await;
    for expected in [
        LifecycleStatus::Active,
        LifecycleStatus::Denied,
        LifecycleStatus::Active,
        LifecycleStatus::Denied,
        LifecycleStatus::Active,
    ] {
        assert_eq!(
            reader.check(&identity()).await.expect("project read"),
            expected
        );
    }
    assert_eq!(calls.load(std::sync::atomic::Ordering::SeqCst), 5);
}
