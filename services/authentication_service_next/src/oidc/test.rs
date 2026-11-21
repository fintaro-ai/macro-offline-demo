use super::*;
use chrono::Utc;
use openidconnect::{
    JsonWebKeyId, JsonWebKeySet, PrivateSigningKey, core::CoreRsaPrivateSigningKey,
};
use serde_json::json;
use wiremock::{
    Mock, MockServer, ResponseTemplate,
    matchers::{body_string_contains, method, path},
};

// Generate an ephemeral fixture key in memory; no private key is committed.
fn test_key() -> &'static str {
    use rsa::pkcs1::EncodeRsaPrivateKey;
    static KEY: std::sync::OnceLock<String> = std::sync::OnceLock::new();
    KEY.get_or_init(|| {
        rsa::RsaPrivateKey::new(&mut rsa::rand_core::OsRng, 2048)
            .expect("fixture RSA key")
            .to_pkcs1_pem(rsa::pkcs1::LineEnding::LF)
            .expect("fixture PEM")
            .to_string()
    })
}

pub(crate) fn configuration() -> Config {
    Config {
        client_id: "test-client".into(),
        client_secret: None,
        project_id: "test-project".into(),
        project_audiences: vec![
            "test-client".into(),
            "test-project".into(),
            "test-broker-client".into(),
            "test-mcp-client".into(),
        ],
        organization_id: "test-org".into(),
        callback_url: "https://macro-test.servas.ai/auth/oauth/redirect"
            .parse()
            .expect("test URL"),
        frontend_url: "https://macro-test.servas.ai".parse().expect("test URL"),
        post_logout_url: "https://macro-test.servas.ai/app/login"
            .parse()
            .expect("test URL"),
        signing_key: "test-signing-key-at-least-32-bytes-long".into(),
        tenant_id: "11111111-1111-4111-8111-111111111111".into(),
        database_url: "postgres://unused".into(),
        bind_address: "127.0.0.1:0".into(),
    }
}

pub(crate) async fn provider() -> (MockServer, Oidc) {
    let server = MockServer::start().await;
    let key =
        CoreRsaPrivateSigningKey::from_pem(test_key(), Some(JsonWebKeyId::new("test-key".into())))
            .expect("test key");
    let jwks = JsonWebKeySet::new(vec![key.as_verification_key()]);
    Mock::given(method("GET")).and(path("/.well-known/openid-configuration"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "issuer": server.uri(), "authorization_endpoint": format!("{}/authorize", server.uri()),
            "token_endpoint": format!("{}/token", server.uri()), "jwks_uri": format!("{}/jwks", server.uri()),
            "response_types_supported": ["code"], "subject_types_supported": ["public"],
            "id_token_signing_alg_values_supported": ["RS256"]
        }))).mount(&server).await;
    Mock::given(method("GET"))
        .and(path("/jwks"))
        .respond_with(ResponseTemplate::new(200).set_body_json(jwks))
        .mount(&server)
        .await;
    let http = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .expect("HTTP client");
    let metadata =
        CoreProviderMetadata::discover_async(IssuerUrl::new(server.uri()).expect("issuer"), &http)
            .await
            .expect("discovery");
    let config = configuration();
    let client =
        CoreClient::from_provider_metadata(metadata, ClientId::new(config.client_id.clone()), None)
            .set_redirect_uri(RedirectUrl::new(config.callback_url.to_string()).expect("callback"));
    let oidc = Oidc {
        client,
        http,
        config,
        end_session: format!("{}/logout", server.uri()).parse().expect("logout"),
    };
    (server, oidc)
}

fn claims(issuer: &str) -> Value {
    json!({
        "iss": issuer, "sub": "test-subject", "aud": "test-client", "azp": "test-client",
        "iat": Utc::now().timestamp(), "exp": Utc::now().timestamp() + 120,
        "nonce": "expected-nonce", "email": "test@example.invalid", "email_verified": true,
        "urn:zitadel:iam:org:project:roles": {"macro-user": {"test-org": "test.invalid"}},
        "urn:zitadel:iam:org:project:test-project:roles": {"macro-user": {"test-org": "test.invalid"}}
    })
}

async fn serve_token(server: &MockServer, claims: &Value) {
    let key = jsonwebtoken::EncodingKey::from_rsa_pem(test_key().as_bytes()).expect("test RSA key");
    let mut header = jsonwebtoken::Header::new(jsonwebtoken::Algorithm::RS256);
    header.kid = Some("test-key".into());
    let mut token = jsonwebtoken::encode(&header, claims, &key).expect("test ID token");
    if claims.get("tamper_signature").is_some() {
        let index = token.rfind('.').expect("signature delimiter") + 1;
        let replacement = if token.as_bytes()[index] == b'A' {
            "B"
        } else {
            "A"
        };
        token.replace_range(index..index + 1, replacement);
    }
    Mock::given(method("POST")).and(path("/token"))
        .and(body_string_contains("code_verifier=test-verifier"))
        .respond_with(ResponseTemplate::new(200).set_body_json(json!({
            "access_token":"test-access-token", "token_type":"Bearer", "id_token":token, "expires_in":120
        }))).mount(server).await;
}

#[tokio::test]
async fn verifies_discovered_jwks_code_exchange_and_exact_project_role() {
    let (server, oidc) = provider().await;
    serve_token(&server, &claims(&server.uri())).await;
    let identity = oidc
        .exchange(
            "test-code".into(),
            "test-verifier".into(),
            "expected-nonce".into(),
        )
        .await
        .expect("verified login");
    assert_eq!(identity.subject, "test-subject");
    assert_eq!(identity.project_id, "test-project");
    let authorization = oidc.authorize();
    let pairs = authorization.url.query_pairs().collect::<BTreeMap<_, _>>();
    assert_eq!(
        pairs.get("code_challenge_method").map(|v| v.as_ref()),
        Some("S256")
    );
    assert_eq!(pairs.get("response_type").map(|v| v.as_ref()), Some("code"));
    assert!(authorization.state.len() >= 32);
    assert!(authorization.nonce.len() >= 32);
}

#[tokio::test]
async fn rejects_wrong_signature_claims_and_other_project_roles() {
    for change in [
        "issuer",
        "audience",
        "azp",
        "nonce",
        "expired",
        "subject",
        "organization",
        "project",
        "email_verified",
        "signature",
        "missing-role",
    ] {
        let (server, oidc) = provider().await;
        let mut claims = claims(&server.uri());
        match change {
            "issuer" => claims["iss"] = json!("https://wrong.invalid"),
            "audience" => claims["aud"] = json!("another-client"),
            "azp" => claims["azp"] = json!("another-client"),
            "nonce" => claims["nonce"] = json!("wrong-nonce"),
            "expired" => claims["exp"] = json!(Utc::now().timestamp() - 60),
            "subject" => claims["sub"] = json!(""),
            "organization" => {
                claims["urn:zitadel:iam:org:project:test-project:roles"] =
                    json!({"macro-user":{"other-org":"test.invalid"}})
            }
            "project" => {
                claims
                    .as_object_mut()
                    .expect("claims object")
                    .remove("urn:zitadel:iam:org:project:test-project:roles");
                claims["urn:zitadel:iam:org:project:other-project:roles"] =
                    json!({"macro-user":{"test-org":"test.invalid"}});
            }
            "email_verified" => claims["email_verified"] = json!(false),
            "signature" => claims["tamper_signature"] = json!(true),
            "missing-role" => {
                claims["urn:zitadel:iam:org:project:roles"] =
                    json!({"other-role":{"test-org":"test.invalid"}})
            }
            _ => panic!("unknown test case"),
        }
        serve_token(&server, &claims).await;
        assert!(
            oidc.exchange(
                "test-code".into(),
                "test-verifier".into(),
                "expected-nonce".into()
            )
            .await
            .is_err(),
            "must reject {change}"
        );
    }
}

#[tokio::test]
async fn rejects_hmac_provider_id_tokens_even_with_matching_claims() {
    let (server, oidc) = provider().await;
    let token = jsonwebtoken::encode(
        &jsonwebtoken::Header::new(jsonwebtoken::Algorithm::HS256),
        &claims(&server.uri()),
        &jsonwebtoken::EncodingKey::from_secret(b"test-secret"),
    )
    .expect("test token");
    Mock::given(method("POST"))
        .and(path("/token"))
        .respond_with(ResponseTemplate::new(200).set_body_json(
            json!({"access_token":"test-access-token","token_type":"Bearer","id_token":token}),
        ))
        .mount(&server)
        .await;
    assert!(
        oidc.exchange(
            "test-code".into(),
            "test-verifier".into(),
            "expected-nonce".into()
        )
        .await
        .is_err()
    );
}

#[tokio::test]
async fn confidential_client_authenticates_token_request_without_disabling_pkce() {
    let (server, mut oidc) = provider().await;
    oidc.client = oidc
        .client
        .set_client_secret(ClientSecret::new("test-secret".into()));
    serve_token(&server, &claims(&server.uri())).await;
    oidc.exchange(
        "test-code".into(),
        "test-verifier".into(),
        "expected-nonce".into(),
    )
    .await
    .expect("confidential exchange");
    let requests = server.received_requests().await.expect("requests");
    let token = requests
        .iter()
        .find(|request| request.url.path() == "/token")
        .expect("token request");
    assert_eq!(
        token.headers.get("authorization").expect("basic auth"),
        "Basic dGVzdC1jbGllbnQ6dGVzdC1zZWNyZXQ="
    );
}

#[tokio::test]
async fn accepts_only_configured_project_audiences_with_the_current_authorized_party() {
    for (case, expected) in [
        ("client-and-project", true),
        ("registered-project-clients", true),
        ("registered-other-authorized-party", false),
        ("unrelated-audience", false),
        ("missing-client", false),
        ("missing-authorized-party", false),
        ("wrong-authorized-party", false),
    ] {
        let (server, oidc) = provider().await;
        let mut token_claims = claims(&server.uri());
        token_claims["aud"] = json!(["test-client", "test-project"]);
        match case {
            "client-and-project" => {}
            "registered-project-clients" => {
                token_claims["aud"] = json!([
                    "test-client",
                    "test-project",
                    "test-broker-client",
                    "test-mcp-client"
                ]);
            }
            "registered-other-authorized-party" => {
                token_claims["aud"] = json!(["test-client", "test-project", "test-broker-client"]);
                token_claims["azp"] = json!("test-broker-client");
            }
            "unrelated-audience" => {
                token_claims["aud"] = json!(["test-client", "test-project", "unrelated"])
            }
            "missing-client" => token_claims["aud"] = json!(["test-project"]),
            "missing-authorized-party" => {
                token_claims
                    .as_object_mut()
                    .expect("claims object")
                    .remove("azp");
            }
            "wrong-authorized-party" => token_claims["azp"] = json!("different-client"),
            _ => unreachable!(),
        }
        serve_token(&server, &token_claims).await;
        let result = oidc
            .exchange(
                "test-code".into(),
                "test-verifier".into(),
                "expected-nonce".into(),
            )
            .await;
        assert_eq!(result.is_ok(), expected, "audience policy for {case}");
    }
}
